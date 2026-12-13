import type { Prisma } from '@prisma/client';
import { type CurrentUser, normalisasiProvinsi, varianProvinsi } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { getRincianInvoice, namaBerkasLink } from './invoice-rincian.service';
import { predikatKabkotaDetail } from './analysis.provinsi.service';
import { applyRowScope, buildRelationScopePredicate } from './scope.service';

/**
 * Service statistik analitik dashboard.
 *
 * Menyediakan agregasi yang lebih kaya dari `/api/dashboard/stats`: sebaran
 * per provinsi/status/jenjang/negara, tren bulanan, serta ringkasan
 * finansial. Semua angka **dibatasi row-scope** user di service layer —
 * filter dari UI hanya mempersempit, tak pernah memperluas.
 */

/** Parameter filter analytics dashboard. */
export interface DashboardAnalyticsParams {
  /** Filter provinsi (harus berada di dalam row-scope user). */
  provinsi?: string;
  /** Filter status siswa (Aktif / Wisuda / Tidak Aktif). */
  statusSiswa?: string;
  /** Filter status beasiswa (Aktif / Arsip). */
  statusBeasiswa?: string;
  /** Filter jenjang pendidikan (mis. S1). */
  jenjang?: string;
  /** Filter negara studi (mis. Australia). */
  negara?: string;
  /** Filter kabupaten/kota (label kanonik dari UI). */
  kabkota?: string;
  /** Filter kampus (nama universitas). */
  kampus?: string;
  /** Filter jurusan. */
  jurusan?: string;
  /** Filter gender ("Pria"/"Wanita") — dibaca dari relasi `siswa`. */
  gender?: string;
  /** Filter program beasiswa. */
  program?: string;
}

/** Hasil agregasi analytics dashboard. */
export interface DashboardAnalytics {
  /** Total siswa dalam scope + filter. */
  totalSiswa: number;
  /** Total beasiswa dalam scope + filter. */
  totalBeasiswa: number;
  /** Total universitas (tanpa scope — tabel tak punya kolom wilayah). */
  totalUniversitas: number;
  /** Rata-rata IPK (2 desimal) atau null bila tak ada data. */
  rerataIpk: number | null;
  /** Total biaya pendidikan tercatat. */
  totalBiaya: number;
  /** Total realisasi biaya pendidikan. */
  totalRealisasi: number;
  /** Asal angka biaya: kolom `beasiswa` atau pembacaan invoice. */
  sumberBiaya: 'kolom' | 'invoice';
  /** Mata uang angka biaya (default USD — seluruh invoice PSSP dalam USD). */
  mataUangBiaya: string;
  /** Jumlah invoice unik yang menyumbang angka biaya. */
  jumlahInvoice: number;
  /** Jumlah invoice yang nominalnya terbaca dari berkas PDF. */
  invoiceTerbaca: number;
  /** Jumlah invoice yang sudah dibayar (status lunas / tanggal bayar terisi). */
  invoiceLunas: number;
  /** Sebaran siswa per provinsi — untuk globe & bar chart. */
  perProvinsi: { provinsi: string; total: number }[];
  /** Sebaran beasiswa per status siswa. */
  perStatusSiswa: { status_siswa: string; total: number }[];
  /** Sebaran beasiswa per status beasiswa. */
  perStatusBeasiswa: { status_beasiswa: string; total: number }[];
  /** Sebaran beasiswa per jenjang pendidikan. */
  perJenjang: { jenjang: string; total: number }[];
  /** Sebaran beasiswa per negara. */
  perNegara: { negara: string; total: number }[];
  /** Tren bulanan: jumlah beasiswa per bulan (12 bulan terakhir). */
  trenBulanan: { bulan: string; total: number }[];
  /** Analisis kelanjutan studi antar jenjang (S1 → S2, dst.). */
  kelanjutanJenjang: KelanjutanJenjang;
}

/** Tingkat jenjang baku untuk analisis kelanjutan studi. */
export interface TingkatJenjang {
  /** Urutan tingkat (D3=1 … S3=6). */
  kode: number;
  /** Label baku yang tampil di UI. */
  label: string;
}

/** Satu pasangan jenjang yang dilalui satu mahasiswa. */
export interface KelanjutanTransisi {
  /** Jenjang awal (mis. "S1"). */
  dari: string;
  /** Jenjang lanjutan (mis. "S2"). */
  ke: string;
  /** Jumlah mahasiswa yang melewati pasangan ini. */
  total: number;
}

/** Rekap per jenjang untuk analisis kelanjutan. */
export interface KelanjutanPerJenjang {
  /** Label jenjang baku. */
  jenjang: string;
  /** Jumlah mahasiswa yang pernah menempuh jenjang ini. */
  total: number;
  /** Dari jumlah itu, yang melanjutkan ke jenjang lebih tinggi. */
  lanjut: number;
}

/** Analisis kelanjutan studi lintas jenjang. */
export interface KelanjutanJenjang {
  /** Jumlah mahasiswa unik pada irisan filter. */
  totalMahasiswa: number;
  /** Mahasiswa yang menempuh lebih dari satu jenjang. */
  totalLanjut: number;
  /** totalLanjut / totalMahasiswa × 100 (dibulatkan 1 desimal). */
  persenLanjut: number;
  /** Pasangan jenjang terurut dari yang terbanyak. */
  transisi: KelanjutanTransisi[];
  /** Rekap per jenjang terurut dari tingkat terendah. */
  perJenjang: KelanjutanPerJenjang[];
}

/**
 * Pemetaan nilai `jenjang_pendidikan` mentah ke tingkat baku.
 *
 * Data hasil migrasi memakai beberapa ejaan untuk tingkat yang sama
 * ("Associate Degree" = D3, "Lisensi" = Profesi, "S2/PPDS" = S2). Tanpa
 * normalisasi, mahasiswa yang melanjutkan dari "S2/PPDS" tidak terhitung
 * sebagai lanjutan S2.
 */
const TINGKAT_JENJANG: { kode: number; label: string; cocok: string[] }[] = [
  { kode: 1, label: 'D3', cocok: ['d3', 'associate degree'] },
  { kode: 2, label: 'D4', cocok: ['d4', 'd4 profesi ners'] },
  { kode: 3, label: 'S1', cocok: ['s1', 's1 + profesi apoteker'] },
  { kode: 4, label: 'Profesi', cocok: ['profesi', 'lisensi'] },
  { kode: 5, label: 'S2', cocok: ['s2', 's2/ppds'] },
  { kode: 6, label: 'S3', cocok: ['s3'] },
];

/** Label baku untuk satu kode tingkat. */
export function labelTingkat(kode: number): string {
  return TINGKAT_JENJANG.find((item) => item.kode === kode)?.label ?? String(kode);
}

/**
 * Normalisasi nilai jenjang mentah menjadi tingkat baku.
 *
 * @param nilai Nilai `jenjang_pendidikan` apa adanya.
 */
export function tingkatJenjang(nilai: string | null | undefined): TingkatJenjang | null {
  const teks = (nilai ?? '').trim().toLowerCase();
  if (!teks) return null;

  const cocok = TINGKAT_JENJANG.find((item) => item.cocok.includes(teks));
  return cocok ? { kode: cocok.kode, label: cocok.label } : null;
}

/** Nilai mentah yang termasuk satu tingkat baku (untuk filter SQL). */
function nilaiMentahTingkat(label: string): string[] {
  return TINGKAT_JENJANG.find((item) => item.label === label)?.cocok ?? [];
}

/**
 * Susun analisis kelanjutan jenjang dari baris beasiswa pada irisan filter.
 *
 * Satu mahasiswa dihitung sekali per pasangan jenjang, dan "lanjut" berarti
 * menempuh jenjang yang lebih tinggi — bukan sekadar punya dua baris beasiswa.
 * Mahasiswa dengan dua program pada jenjang yang sama (mis. dua universitas
 * S1) tidak dihitung sebagai lanjut.
 *
 * @param baris Baris beasiswa (siswa_id + jenjang_pendidikan) pada irisan.
 */
export function susunKelanjutanJenjang(
  baris: { siswa_id: bigint | number; jenjang_pendidikan: string | null }[],
): KelanjutanJenjang {
  const perSiswa = new Map<string, Set<number>>();
  const semuaSiswa = new Set<string>();

  for (const row of baris) {
    const kunci = String(row.siswa_id);
    semuaSiswa.add(kunci);
    const tingkat = tingkatJenjang(row.jenjang_pendidikan);
    if (!tingkat) continue;

    const kumpulan = perSiswa.get(kunci) ?? new Set<number>();
    kumpulan.add(tingkat.kode);
    perSiswa.set(kunci, kumpulan);
  }

  let totalLanjut = 0;
  const transisi = new Map<string, number>();
  const perJenjang = new Map<number, KelanjutanPerJenjang>();

  for (const kumpulan of perSiswa.values()) {
    const kode = [...kumpulan].sort((a, b) => a - b);
    const tertinggi = kode[kode.length - 1];

    for (const tingkat of kode) {
      const entri = perJenjang.get(tingkat) ?? {
        jenjang: labelTingkat(tingkat),
        total: 0,
        lanjut: 0,
      };
      entri.total += 1;
      if (tingkat < tertinggi) entri.lanjut += 1;
      perJenjang.set(tingkat, entri);
    }

    if (kode.length <= 1) continue;
    totalLanjut += 1;

    for (let i = 0; i < kode.length; i += 1) {
      for (let j = i + 1; j < kode.length; j += 1) {
        const kunci = `${labelTingkat(kode[i])}→${labelTingkat(kode[j])}`;
        transisi.set(kunci, (transisi.get(kunci) ?? 0) + 1);
      }
    }
  }

  const totalMahasiswa = semuaSiswa.size;

  return {
    totalMahasiswa,
    totalLanjut,
    persenLanjut:
      totalMahasiswa > 0 ? Math.round((totalLanjut / totalMahasiswa) * 1000) / 10 : 0,
    transisi: [...transisi.entries()]
      .map(([kunci, total]) => {
        const [dari, ke] = kunci.split('→');
        return { dari, ke, total };
      })
      .sort(
        (a, b) =>
          b.total - a.total ||
          a.dari.localeCompare(b.dari) ||
          a.ke.localeCompare(b.ke),
      ),
    perJenjang: [...perJenjang.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, entri]) => entri),
  };
}

/** Nilai kosong untuk agregat numerik — Prisma Decimal null → 0. */
function keNumber(nilai: unknown): number {
  if (nilai === null || nilai === undefined) return 0;
  const angka = typeof nilai === 'number' ? nilai : Number(nilai);
  return Number.isFinite(angka) ? angka : 0;
}

/**
 * Predikat filter provinsi yang toleran terhadap awalan "Provinsi ".
 *
 * Kolom `siswa.provinsi` hasil migrasi memakai awalan ("Provinsi Papua"),
 * sedangkan label peta/geojson memakai nama polos ("Papua"). Tanpa toleransi
 * ini, klik satu provinsi pada peta menghasilkan 0 baris — tabel rincian
 * tampak kosong padahal datanya ada.
 *
 * @param nama Nama provinsi dari filter (dengan atau tanpa awalan).
 */
function filterNamaProvinsi(nama: string): Prisma.SiswaWhereInput {
  const varian = varianProvinsi(nama);
  if (varian.length === 0) return { id: { in: [] } };
  return {
    OR: varian.map((v) => ({ provinsi: { equals: v, mode: 'insensitive' } })),
  } as Prisma.SiswaWhereInput;
}

/**
 * Bangun filter `beasiswa` untuk analytics & detail.
 *
 * Dipakai bersama oleh agregasi dan drill-down supaya angka pada grafik
 * selalu sama dengan jumlah baris yang muncul saat baris itu diklik.
 *
 * @param params Filter aktif dari UI.
 * @param user User login (dasar row-scope).
 */
export function buildBeasiswaAnalyticsFilter(
  params: DashboardAnalyticsParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.BeasiswaWhereInput {
  // Scope untuk tabel `beasiswa` (berbasis relasi `siswa`).
  const beasiswaScope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  // Filter dari UI. Berlaku SEBAGAI AND dengan row-scope — filter tak pernah
  // memperluas akses, hanya mempersempit.
  //
  // PENTING: filter `provinsi` diterapkan pada RELASI `siswa`, sama seperti
  // row-scope. Kolom `beasiswa.provinsi` diisi dari input klien dan bisa
  // stale/kosong (mis. setelah siswa dipindah wilayah), sehingga memakainya
  // membuat totalSiswa ≠ totalBeasiswa untuk filter yang sama, dan baris
  // milik wilayah user bisa hilang saat filter memakai nama wilayah aslinya.
  return {
    AND: [
      { deleted_at: null },
      beasiswaScope,
      ...(params.provinsi ? [{ siswa: filterNamaProvinsi(params.provinsi) }] : []),
      ...(params.statusSiswa ? [{ status_siswa: { equals: params.statusSiswa } }] : []),
      ...(params.statusBeasiswa
        ? [{ status_beasiswa: { equals: params.statusBeasiswa } }]
        : []),
      ...(params.jenjang
        ? [{ jenjang_pendidikan: { equals: params.jenjang, mode: 'insensitive' } }]
        : []),
      ...(params.negara ? [{ negara: { equals: params.negara, mode: 'insensitive' } }] : []),
      ...(params.kabkota ? [{ siswa: predikatKabkotaDetail(params.kabkota) }] : []),
      ...(params.kampus
        ? [{ universitas: { equals: params.kampus, mode: 'insensitive' } }]
        : []),
      ...(params.jurusan ? [{ jurusan: { equals: params.jurusan, mode: 'insensitive' } }] : []),
      ...(params.gender
        ? [{ siswa: { jkelamin: { equals: params.gender as never } } }]
        : []),
      ...(params.program
        ? [{ program_beasiswa: { equals: params.program, mode: 'insensitive' } }]
        : []),
    ],
  } as Prisma.BeasiswaWhereInput;
}

/**
 * Hitung jumlah baris dari hasil `groupBy`.
 *
 * Prisma menyatakan `_count` sebagai union (`true | { _all?: number }`), jadi
 * akses langsung `_count._all` tidak terkompilasi. Helper ini menyederhanakan
 * bentuknya dan selalu mengembalikan angka.
 *
 * @param count Hasil `_count` dari groupBy.
 */
function jumlahBaris(count: unknown): number {
  if (count && typeof count === 'object' && '_all' in count) {
    return keNumber((count as { _all?: number })._all);
  }
  return 0;
}

/**
 * Agregasi jumlah beasiswa per provinsi menjadi satu label per wilayah.
 *
 * Sumbernya baris `beasiswa` beserta `siswa.provinsi` (relasi), bukan kolom
 * `beasiswa.provinsi` — kolom itu diisi dari input klien dan bisa stale,
 * sehingga label chart bisa tak cocok dengan row-scope.
 *
 * Label dinormalisasi: data impor menyimpan "Provinsi Papua" sementara baris
 * seed & user role `provinsi` memakai "Papua". Tanpa normalisasi satu wilayah
 * terpecah jadi dua label dan role provinsi kehilangan 99% baris miliknya
 * sendiri (4 dari 547).
 *
 * @param baris Baris beasiswa dengan provinsi siswa.
 */
function agregasiProvinsi(
  baris: { siswa: { provinsi: string | null } }[],
): { provinsi: string; total: number }[] {
  const peta = new Map<string, number>();

  for (const row of baris) {
    const nama = normalisasiProvinsi(row.siswa.provinsi) || '(Tidak Diisi)';
    peta.set(nama, (peta.get(nama) ?? 0) + 1);
  }

  return [...peta.entries()]
    .map(([provinsi, total]) => ({ provinsi, total }))
    .sort((a, b) => a.provinsi.localeCompare(b.provinsi));
}

/**
 * Rekap biaya pendidikan dari tabel `pembayaran` + index invoice PDF.
 *
 * Kolom legacy `beasiswa.biaya_pendidikan` / `realisasi_biayapendidikan`
 * kosong pada seluruh baris hasil migrasi, jadi angka "Biaya" dan
 * "Realisasi" dihitung dari tagihan yang benar-benar tercatat:
 *
 * - Nilai per invoice = `total` hasil pembacaan PDF (sumber utama), jatuh ke
 *   `pembayaran.total_invoice` bila berkasnya tidak ada di index.
 * - Satu invoice unik dihitung sekali (nama berkas sebagai kunci) supaya
 *   beberapa baris pembayaran untuk tagihan yang sama tidak menggelembungkan
 *   total.
 * - Realisasi = invoice yang `status_pembayaran`-nya "Sudah Dibayar" atau
 *   punya `tanggal_pembayaran`.
 *
 * @param baris Baris pembayaran dalam scope + filter dashboard.
 */
export function rekapBiayaPembayaran(
  baris: {
    id: number | bigint;
    invoice_link: string | null;
    total_invoice: unknown;
    status_pembayaran: string | null;
    tanggal_pembayaran: Date | null;
  }[],
): {
  biaya: number;
  realisasi: number;
  mataUang: string;
  jumlahInvoice: number;
  terbaca: number;
  lunas: number;
} {
  const unik = new Map<
    string,
    { nilai: number; terbaca: boolean; currency: string | null; lunas: boolean }
  >();

  for (const row of baris) {
    const berkas = namaBerkasLink(row.invoice_link)?.trim().toLowerCase();
    const kunci = berkas || `row:${row.id}`;
    const rincian = getRincianInvoice(row.invoice_link);
    const nilai = keNumber(rincian?.total ?? row.total_invoice);
    const sudahBayar =
      row.status_pembayaran === 'Sudah Dibayar' || row.tanggal_pembayaran !== null;

    const entri = unik.get(kunci) ?? {
      nilai: 0,
      terbaca: false,
      currency: null,
      lunas: false,
    };
    if (entri.nilai === 0 && nilai > 0) entri.nilai = nilai;
    if (rincian) {
      entri.terbaca = true;
      entri.currency = rincian.currency ?? entri.currency;
    }
    entri.lunas = entri.lunas || sudahBayar;
    unik.set(kunci, entri);
  }

  let biaya = 0;
  let realisasi = 0;
  let jumlahInvoice = 0;
  let terbaca = 0;
  let lunas = 0;
  const hitungMataUang = new Map<string, number>();

  for (const entri of unik.values()) {
    if (entri.nilai <= 0) continue;
    jumlahInvoice += 1;
    biaya += entri.nilai;
    if (entri.terbaca) {
      terbaca += 1;
      const kode = (entri.currency || 'USD').toUpperCase();
      hitungMataUang.set(kode, (hitungMataUang.get(kode) ?? 0) + 1);
    }
    if (entri.lunas) {
      lunas += 1;
      realisasi += entri.nilai;
    }
  }

  const mataUang =
    [...hitungMataUang.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'USD';

  return {
    biaya: Math.round(biaya * 100) / 100,
    realisasi: Math.round(realisasi * 100) / 100,
    mataUang,
    jumlahInvoice,
    terbaca,
    lunas,
  };
}

/**
 * Hitung agregasi analytics dashboard untuk user yang sedang login.
 *
 * @param params Filter dari query string.
 * @param user User yang sedang login (dasar row-scope).
 */
export async function getDashboardAnalytics(
  params: DashboardAnalyticsParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardAnalytics> {
  // Scope untuk tabel `siswa` (kolom provinsi/kabkota sendiri).
  const siswaWhere = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;

  // Filter dari UI + row-scope — satu sumber dengan endpoint detail.
  const filterBeasiswa = buildBeasiswaAnalyticsFilter(params, user);

  // Filter yang sama untuk tabel `siswa` — hanya ada filter yang relevan
  // untuk tabel siswa (provinsi). Status/jenjang/beasiswa ada di tabel
  // `beasiswa`, jadi tak bisa menyaring tabel `siswa` secara langsung.
  const siswaFilter = {
    AND: [
      siswaWhere,
      ...(params.provinsi ? [filterNamaProvinsi(params.provinsi)] : []),
      // FilterKabupaten/kota & gender ada di tabel `siswa` sendiri.
      ...(params.kabkota ? [predikatKabkotaDetail(params.kabkota)] : []),
      ...(params.gender
        ? [{ jkelamin: { equals: params.gender as never } }]
        : []),
      // Filter negara hanya ada di `beasiswa`; siswa ikut dipersempit lewat
      // relasi supaya KPI totalSiswa konsisten dengan agregasi lain.
      ...(params.negara
        ? [
            {
              beasiswaSiswa: {
                some: {
                  deleted_at: null,
                  negara: { equals: params.negara, mode: 'insensitive' as const },
                },
              },
            },
          ]
        : []),
    ],
  } as Prisma.SiswaWhereInput;

  // Filter pembayaran: mengikuti row-scope & filter yang sama. Bila filter
  // status/jenjang dipakai, pembayaran hanya dihitung untuk siswa yang punya
  // baris `beasiswa` sesuai kriteria itu — konsisten dengan kartu KPI.
  const filterPembayaran = {
    AND: [
      { deleted_at: null },
      buildRelationScopePredicate<Prisma.PembayaranWhereInput>(user),
      { siswa: { deleted_at: null } },
      ...(params.provinsi ? [{ siswa: filterNamaProvinsi(params.provinsi) }] : []),
      ...(params.statusSiswa || params.statusBeasiswa || params.jenjang || params.negara
        ? [
            {
              siswa: {
                beasiswaSiswa: {
                  some: {
                    AND: [
                      { deleted_at: null },
                      ...(params.statusSiswa
                        ? [{ status_siswa: { equals: params.statusSiswa } }]
                        : []),
                      ...(params.statusBeasiswa
                        ? [{ status_beasiswa: { equals: params.statusBeasiswa } }]
                        : []),
                      ...(params.jenjang
                        ? [{ jenjang_pendidikan: { equals: params.jenjang, mode: 'insensitive' } }]
                        : []),
                      ...(params.negara
                        ? [{ negara: { equals: params.negara, mode: 'insensitive' } }]
                        : []),
                    ],
                  },
                },
              },
            },
          ]
        : []),
    ],
  } as Prisma.PembayaranWhereInput;

  // Angka utama & agregat numerik — satu transaksi supaya konsisten.
  const [totalSiswa, totalBeasiswa, totalUniversitas, agregatBeasiswa, barisPembayaran] =
    await prisma.$transaction([
      prisma.siswa.count({ where: siswaFilter }),
      prisma.beasiswa.count({ where: filterBeasiswa }),
      // Universitas tak punya kolom wilayah → tak bisa di-scope (paritas R1).
      prisma.universitas.count({ where: { deleted_at: null } }),
      prisma.beasiswa.aggregate({
        where: filterBeasiswa,
        _avg: { ipk: true },
        _sum: { biaya_pendidikan: true, realisasi_biayapendidikan: true },
      }),
      prisma.pembayaran.findMany({
        where: filterPembayaran,
        select: {
          id: true,
          invoice_link: true,
          total_invoice: true,
          status_pembayaran: true,
          tanggal_pembayaran: true,
        },
      }),
    ]);

  // Kolom biaya legacy menang bila terisi (data lama yang memang mencatat
  // nominal); bila kosong — kondisi seluruh data hasil migrasi — angka turun
  // dari tagihan invoice yang nyata.
  const rekapInvoice = rekapBiayaPembayaran(barisPembayaran);
  const biayaKolom = keNumber(agregatBeasiswa._sum?.biaya_pendidikan);
  const realisasiKolom = keNumber(agregatBeasiswa._sum?.realisasi_biayapendidikan);
  const pakaiKolom = biayaKolom > 0 || realisasiKolom > 0;

  // Rekap per dimensi — groupBy terpisah (bukan di dalam array transaksi)
  // agar tipe Prisma dapat menyimpulkan dimensi `by` dengan benar.
  //
  // `perProvinsi` dikelompokkan lewat RELASI `siswa` (bukan kolom
  // `beasiswa.provinsi`) supaya label chart konsisten dengan row-scope &
  // filter — kolom itu bisa stale. Query basisnya `beasiswa` (bukan `siswa`)
  // supaya satu baris = satu titik data, sama dengan filter.
  const perProvinsi = await prisma.beasiswa.findMany({
    where: filterBeasiswa,
    select: {
      siswa: { select: { provinsi: true } },
    },
    orderBy: { siswa: { provinsi: 'asc' } },
  });

  const perStatusSiswa = await prisma.beasiswa.groupBy({
    by: ['status_siswa'],
    where: filterBeasiswa,
    _count: { _all: true },
  });

  const perStatusBeasiswa = await prisma.beasiswa.groupBy({
    by: ['status_beasiswa'],
    where: filterBeasiswa,
    _count: { _all: true },
  });

  const perJenjang = await prisma.beasiswa.groupBy({
    by: ['jenjang_pendidikan'],
    where: filterBeasiswa,
    _count: { _all: true },
  });

  const perNegara = await prisma.beasiswa.groupBy({
    by: ['negara'],
    where: filterBeasiswa,
    _count: { _all: true },
  });

  // Tren bulanan: ambil kolom tanggal saja, lalu kelompokkan per bulan (YYYY-MM)
  // di aplikasi. `groupBy` pada kolom tanggal di PostgreSQL memaksa `orderBy`
  // per field dan hasilnya tak ergonomic untuk tren.
  const barisTren = await prisma.beasiswa.findMany({
    where: filterBeasiswa,
    select: { created_at: true },
  });

  const petaBulan = new Map<string, number>();
  for (const baris of barisTren) {
    if (!baris.created_at) continue;
    const kunci = baris.created_at.toISOString().slice(0, 7);
    petaBulan.set(kunci, (petaBulan.get(kunci) ?? 0) + 1);
  }
  const trenBulanan = [...petaBulan.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([bulan, total]) => ({ bulan, total }));

  // Kelanjutan studi: butuh pasangan baris per siswa, jadi diambil sebagai
  // daftar (bukan groupBy) lalu dihitung di aplikasi.
  const barisJenjang = await prisma.beasiswa.findMany({
    where: filterBeasiswa,
    select: { siswa_id: true, jenjang_pendidikan: true },
  });

  return {
    totalSiswa,
    totalBeasiswa,
    totalUniversitas,
    rerataIpk:
      agregatBeasiswa._avg.ipk === null ? null : keNumber(agregatBeasiswa._avg.ipk),
    totalBiaya: pakaiKolom ? biayaKolom : rekapInvoice.biaya,
    totalRealisasi: pakaiKolom ? realisasiKolom : rekapInvoice.realisasi,
    sumberBiaya: pakaiKolom ? 'kolom' : 'invoice',
    mataUangBiaya: rekapInvoice.mataUang,
    jumlahInvoice: rekapInvoice.jumlahInvoice,
    invoiceTerbaca: rekapInvoice.terbaca,
    invoiceLunas: rekapInvoice.lunas,
    perProvinsi: agregasiProvinsi(perProvinsi),
    perStatusSiswa: perStatusSiswa
      .map((row) => ({
        status_siswa: row.status_siswa ?? '(Tidak Diisi)',
        total: jumlahBaris(row._count),
      }))
      .sort((a, b) => a.status_siswa.localeCompare(b.status_siswa)),
    perStatusBeasiswa: perStatusBeasiswa
      .map((row) => ({
        status_beasiswa: row.status_beasiswa ?? '(Tidak Diisi)',
        total: jumlahBaris(row._count),
      }))
      .sort((a, b) => a.status_beasiswa.localeCompare(b.status_beasiswa)),
    perJenjang: perJenjang
      .map((row) => ({
        jenjang: row.jenjang_pendidikan ?? '(Tidak Diisi)',
        total: jumlahBaris(row._count),
      }))
      .sort((a, b) => a.jenjang.localeCompare(b.jenjang)),
    perNegara: perNegara
      .map((row) => ({ negara: row.negara ?? '(Tidak Diisi)', total: jumlahBaris(row._count) }))
      .sort((a, b) => a.negara.localeCompare(b.negara)),
    trenBulanan,
    kelanjutanJenjang: susunKelanjutanJenjang(barisJenjang),
  };
}

/** Dimensi yang bisa dibuka detailnya dari halaman Analysis. */
export type DashboardDetailDimensi =
  | 'provinsi'
  | 'status_siswa'
  | 'status_beasiswa'
  | 'jenjang'
  | 'negara'
  | 'kelanjutan'
  // Dimensi baru R21 — panel detail per provinsi.
  | 'kabkota'
  | 'kampus'
  | 'jurusan'
  | 'gender'
  | 'program';

/** Parameter drill-down: filter aktif + irisan yang diklik. */
export interface DashboardDetailParams extends DashboardAnalyticsParams {
  dimensi: DashboardDetailDimensi;
  /** Nilai baris yang diklik, persis seperti label pada grafik. */
  nilai: string;
  /** Batas baris yang dikembalikan (default 200). */
  limit?: number;
  /** Baris yang dilewati (paginasi "muat lebih banyak" pada panel). */
  offset?: number;
  /** Kata kunci pencarian: nama, universitas, atau jurusan. */
  q?: string;
  /** Filter chip di dalam panel (tidak mengubah angka irisan grafik). */
  fJenjang?: string;
  fStatusSiswa?: string;
  fStatusBeasiswa?: string;
  /** Tahun masuk (4 digit) atau "__kosong" untuk baris tanpa tahun. */
  fTahun?: string;
}

/** Satu baris peserta di panel detail. */
export interface DashboardDetailBaris {
  beasiswaId: string;
  siswaId: string | null;
  nama: string;
  universitas: string | null;
  jurusan: string | null;
  jenjang: string | null;
  statusSiswa: string | null;
  statusBeasiswa: string | null;
  negara: string | null;
  provinsi: string | null;
  ipk: number | null;
  /** Tahun mulai beasiswa pada jenjang baris ini (kolom Int, bisa kosong). */
  tahunMasuk: number | null;
  /** Jenjang asal pada irisan "kelanjutan" (mis. "S1" untuk transisi S1→S2). */
  jenjangAwal?: string | null;
}

/** Satu nilai facet: label + jumlah baris pada irisan. */
export interface DashboardDetailFacetNilai {
  nilai: string | null;
  total: number;
}

/** Ringkasan irisan per kelompok — untuk chip filter pada panel detail. */
export interface DashboardDetailFacet {
  jenjang: DashboardDetailFacetNilai[];
  statusSiswa: DashboardDetailFacetNilai[];
  statusBeasiswa: DashboardDetailFacetNilai[];
  universitas: DashboardDetailFacetNilai[];
  /** Tahun masuk — label berupa string 4 digit, urut terbanyak dulu. */
  tahun: DashboardDetailFacetNilai[];
}

/** Hasil drill-down satu irisan grafik. */
export interface DashboardDetail {
  dimensi: DashboardDetailDimensi;
  nilai: string;
  /** Jumlah seluruh baris pada irisan (sebelum pencarian). */
  total: number;
  /** Jumlah baris yang cocok dengan pencarian + facet aktif. */
  tersaring: number;
  /** Baris yang dikirim (dibatasi `limit`, mulai dari `offset`). */
  baris: DashboardDetailBaris[];
  /** True bila masih ada baris cocok yang belum dikirim. */
  dibatasi: boolean;
  /** Facet irisan — dihitung dari irisan penuh, bukan halaman aktif. */
  facet: DashboardDetailFacet;
}

/** Label yang dipakai agregasi untuk nilai kosong. */
const LABEL_TIDAK_DIISI = new Set(['', '(Tidak Diisi)', '(Tidak diisi)', '(Not filled)']);

/**
 * Predikat untuk irisan dimensi yang diklik.
 *
 * Nilai kosong memakai label "(Tidak Diisi)" dari agregasi, sehingga irisan itu
 * mencari kolom NULL/kosong alih-alih teks literal.
 */
function predikatDimensi(
  dimensi: DashboardDetailDimensi,
  nilai: string,
): Prisma.BeasiswaWhereInput {
  const kosong = LABEL_TIDAK_DIISI.has(nilai.trim());

  switch (dimensi) {
    case 'provinsi':
      return kosong
        ? { siswa: { OR: [{ provinsi: null }, { provinsi: '' }] } }
        : { siswa: filterNamaProvinsi(nilai) };
    case 'status_siswa':
      return kosong
        ? { OR: [{ status_siswa: null }, { status_siswa: '' }] }
        : { status_siswa: { equals: nilai } };
    case 'status_beasiswa':
      return kosong
        ? { OR: [{ status_beasiswa: null }, { status_beasiswa: '' }] }
        : { status_beasiswa: { equals: nilai } };
    case 'jenjang':
      return kosong
        ? { OR: [{ jenjang_pendidikan: null }, { jenjang_pendidikan: '' }] }
        : { jenjang_pendidikan: { equals: nilai, mode: 'insensitive' } };
    case 'negara':
      return kosong
        ? { OR: [{ negara: null }, { negara: '' }] }
        : { negara: { equals: nilai, mode: 'insensitive' } };
    case 'kelanjutan':
      // Dimensi ini punya jalur detail sendiri; predikat ini hanya jaring aman.
      return { id: BigInt(-1) };
    case 'kabkota':
      // Label UI adalah nama kanonik ("Kabupaten Kepulauan Yapen"); drill-down
      // memakai ULANG semua ejaan mentah yang mungkin ada di data.
      return kosong
        ? { siswa: { OR: [{ kabkota: null }, { kabkota: '' }] } }
        : { siswa: predikatKabkotaDetail(nilai) };
    case 'kampus':
      return kosong
        ? { OR: [{ universitas: null }, { universitas: '' }] }
        : { universitas: { equals: nilai, mode: 'insensitive' } };
    case 'jurusan':
      return kosong
        ? { OR: [{ jurusan: null }, { jurusan: '' }] }
        : { jurusan: { equals: nilai, mode: 'insensitive' } };
    case 'gender':
      // Gender dibaca dari relasi `siswa` (kolom `siswa.jkelamin`) — kolom
      // `beasiswa.jenis_kelamin` kosong pada mayoritas baris impor.
      return kosong
        ? { siswa: { OR: [{ jkelamin: null }, { jkelamin: '' } as never] } }
        : { siswa: { jkelamin: { equals: nilai as never } } };
    case 'program':
      return kosong
        ? { OR: [{ program_beasiswa: null }, { program_beasiswa: '' }] }
        : { program_beasiswa: { equals: nilai, mode: 'insensitive' } };
  }
}

/**
 * Predikat pencarian bebas pada panel detail.
 *
 * Mencari di nama (kolom `beasiswa` maupun relasi `siswa`), universitas, dan
 * jurusan — case-insensitive. Kata kosong menghasilkan null (tanpa filter).
 */
function predikatCari(q: string | undefined): Prisma.BeasiswaWhereInput | null {
  const kata = (q ?? '').trim();
  if (!kata) return null;
  const berisi = { contains: kata, mode: 'insensitive' as const };
  return {
    OR: [
      { nama_siswa: berisi },
      { universitas: berisi },
      { jurusan: berisi },
      { siswa: { nama: berisi } },
    ],
  };
}

type FacetRow = { _count?: unknown };

/** Susun facet terurut (terbanyak dulu) dari hasil groupBy Prisma. */
function susunFacet<T extends FacetRow>(
  rows: readonly T[],
  ambilNilai: (row: T) => string | null,
  max = 8,
): DashboardDetailFacetNilai[] {
  return rows
    .map((row) => ({
      nilai: ambilNilai(row),
      total: keNumber((row._count as { _all?: number } | undefined)?._all ?? 0),
    }))
    .sort(
      (a, b) =>
        b.total - a.total || String(a.nilai ?? '').localeCompare(String(b.nilai ?? '')),
    )
    .slice(0, max);
}

/** Ambil nilai kolom groupBy yang bisa jadi null. */
function kolomFacet(nama: string) {
  return (row: object) => (row as Record<string, string | null>)[nama] ?? null;
}

/** Predikat chip facet pada panel detail (equality, bukan pencarian). */
function predikatFacetPanel(params: DashboardDetailParams): Prisma.BeasiswaWhereInput[] {
  const bagian: Prisma.BeasiswaWhereInput[] = [];
  // "__kosong" = chip "(Tidak diisi)" → saring nilai NULL, bukan teks literal.
  const nilai = (v: string | undefined) => (v === '__kosong' ? null : v);
  if (params.fJenjang) bagian.push({ jenjang_pendidikan: nilai(params.fJenjang) });
  if (params.fStatusSiswa) bagian.push({ status_siswa: nilai(params.fStatusSiswa) });
  if (params.fStatusBeasiswa) bagian.push({ status_beasiswa: nilai(params.fStatusBeasiswa) });
  if (params.fTahun) {
    bagian.push({
      tahun_dimulai_beasiswa:
        params.fTahun === '__kosong' ? null : Number(params.fTahun),
    });
  }
  return bagian;
}

/**
 * Drill-down satu irisan grafik Analysis menjadi daftar peserta.
 *
 * Memakai filter dan row-scope yang sama dengan `getDashboardAnalytics`, jadi
 * `total` di sini selalu sama dengan angka yang tampil pada baris grafik.
 * Pencarian `q`, chip facet, dan `offset` hanya mempersempit/menggeser halaman
 * — facet tetap dihitung dari irisan penuh agar chip selalu menampilkan angka
 * utuh.
 */
export async function getDashboardDetail(
  params: DashboardDetailParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardDetail> {
  if (params.dimensi === 'kelanjutan') {
    return getDashboardDetailKelanjutan(params, user);
  }

  const take = Math.min(Math.max(params.limit ?? 200, 1), 1000);
  const skip = Math.max(params.offset ?? 0, 0);
  const cari = predikatCari(params.q);
  const whereDasar: Prisma.BeasiswaWhereInput = {
    AND: [buildBeasiswaAnalyticsFilter(params, user), predikatDimensi(params.dimensi, params.nilai)],
  };
  const where: Prisma.BeasiswaWhereInput = {
    AND: [whereDasar, ...(cari ? [cari] : []), ...predikatFacetPanel(params)],
  };

  const [
    total,
    tersaring,
    facetJenjang,
    facetStatusSiswa,
    facetStatusBeasiswa,
    facetUniversitas,
    facetTahun,
    baris,
  ] = await prisma.$transaction([
    prisma.beasiswa.count({ where: whereDasar }),
    prisma.beasiswa.count({ where }),
    prisma.beasiswa.groupBy({
      by: 'jenjang_pendidikan',
      _count: { _all: true },
      where: whereDasar,
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: 'status_siswa',
      _count: { _all: true },
      where: whereDasar,
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: 'status_beasiswa',
      _count: { _all: true },
      where: whereDasar,
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: 'universitas',
      _count: { _all: true },
      where: whereDasar,
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: 'tahun_dimulai_beasiswa',
      _count: { _all: true },
      where: whereDasar,
      orderBy: undefined,
    }),
    prisma.beasiswa.findMany({
      where,
      take,
      skip,
      orderBy: [{ siswa: { nama: 'asc' } }, { id: 'asc' }],
      select: {
        id: true,
        nama_siswa: true,
        universitas: true,
        jurusan: true,
        jenjang_pendidikan: true,
        status_siswa: true,
        status_beasiswa: true,
        negara: true,
        ipk: true,
        tahun_dimulai_beasiswa: true,
        siswa: { select: { id: true, nama: true, provinsi: true } },
      },
    }),
  ]);

  return {
    dimensi: params.dimensi,
    nilai: params.nilai,
    total,
    tersaring,
    dibatasi: tersaring > baris.length,
    facet: {
      jenjang: susunFacet(facetJenjang, kolomFacet('jenjang_pendidikan')),
      statusSiswa: susunFacet(facetStatusSiswa, kolomFacet('status_siswa')),
      statusBeasiswa: susunFacet(facetStatusBeasiswa, kolomFacet('status_beasiswa')),
      universitas: susunFacet(facetUniversitas, kolomFacet('universitas')),
      tahun: susunFacet(facetTahun, (row) =>
        row.tahun_dimulai_beasiswa === null ? null : String(row.tahun_dimulai_beasiswa),
      ),
    },
    baris: baris.map((row) => ({
      beasiswaId: String(row.id),
      siswaId: row.siswa ? String(row.siswa.id) : null,
      nama: row.siswa?.nama ?? row.nama_siswa ?? '(Tanpa Nama)',
      universitas: row.universitas,
      jurusan: row.jurusan,
      jenjang: row.jenjang_pendidikan,
      statusSiswa: row.status_siswa,
      statusBeasiswa: row.status_beasiswa,
      negara: row.negara,
      provinsi: row.siswa?.provinsi ?? null,
      ipk: row.ipk === null ? null : keNumber(row.ipk),
      tahunMasuk: row.tahun_dimulai_beasiswa,
    })),
  };
}

/**
 * Bangun facet dari baris yang sudah dimaterialisasi (bukan groupBy).
 *
 * @param baris Baris beasiswa unik per siswa.
 * @param ambilNilai Pengambil nilai facet.
 * @param max Jumlah chip maksimum.
 */
function facetDariBaris<T>(
  baris: readonly T[],
  ambilNilai: (row: T) => string | null,
  max = 8,
): DashboardDetailFacetNilai[] {
  const peta = new Map<string, DashboardDetailFacetNilai>();
  for (const row of baris) {
    const nilai = ambilNilai(row);
    const kunci = nilai ?? '__kosong';
    const entri = peta.get(kunci) ?? { nilai, total: 0 };
    entri.total += 1;
    peta.set(kunci, entri);
  }

  return [...peta.values()]
    .sort(
      (a, b) =>
        b.total - a.total || String(a.nilai ?? '').localeCompare(String(b.nilai ?? '')),
    )
    .slice(0, max);
}

/**
 * Detail drill-down untuk dimensi `kelanjutan` (mis. "S1→S2").
 *
 * Satu baris = satu mahasiswa pada jenjang tujuan (baris beasiswa terakhir di
 * jenjang itu). Pencarian menyaring nama/universitas/jurusan; chip facet
 * berfungsi sama seperti dimensi lain. Total adalah jumlah mahasiswa yang
 * benar-benar melewati kedua jenjang pada irisan filter.
 *
 * @param params Dimensi "kelanjutan" beserta nilai transisi, filter, dan q.
 * @param user User login (dasar row-scope).
 */
async function getDashboardDetailKelanjutan(
  params: DashboardDetailParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardDetail> {
  const take = Math.min(Math.max(params.limit ?? 200, 1), 1000);
  const skip = Math.max(params.offset ?? 0, 0);
  const whereDasar = buildBeasiswaAnalyticsFilter(params, user);

  const [dariLabel, keLabel] = params.nilai
    .split(/→|->/)
    .map((bagian) => bagian.trim());
  const tingkatDari = TINGKAT_JENJANG.find((item) => item.label === dariLabel);
  const tingkatKe = TINGKAT_JENJANG.find((item) => item.label === keLabel);

  const kosong: DashboardDetail = {
    dimensi: params.dimensi,
    nilai: params.nilai,
    total: 0,
    tersaring: 0,
    dibatasi: false,
    facet: {
      jenjang: [],
      statusSiswa: [],
      statusBeasiswa: [],
      universitas: [],
      tahun: [],
    },
    baris: [],
  };

  if (!tingkatDari || !tingkatKe || tingkatDari.kode >= tingkatKe.kode) return kosong;

  const barisJenjang = await prisma.beasiswa.findMany({
    where: whereDasar,
    select: { siswa_id: true, jenjang_pendidikan: true },
  });

  const perSiswa = new Map<string, Set<string>>();
  for (const row of barisJenjang) {
    const tingkat = tingkatJenjang(row.jenjang_pendidikan);
    if (!tingkat) continue;
    const kunci = String(row.siswa_id);
    const kumpulan = perSiswa.get(kunci) ?? new Set<string>();
    kumpulan.add(tingkat.label);
    perSiswa.set(kunci, kumpulan);
  }

  const idSiswa = [...perSiswa.entries()]
    .filter(([, jenjang]) => jenjang.has(tingkatDari.label) && jenjang.has(tingkatKe.label))
    .map(([id]) => BigInt(id));

  if (idSiswa.length === 0) return kosong;

  const kandidat = await prisma.beasiswa.findMany({
    where: {
      AND: [
        whereDasar,
        { siswa_id: { in: idSiswa } },
        {
          jenjang_pendidikan: {
            in: nilaiMentahTingkat(tingkatKe.label),
            mode: 'insensitive',
          },
        },
      ],
    },
    orderBy: [{ siswa: { nama: 'asc' } }, { id: 'asc' }],
    select: {
      id: true,
      siswa_id: true,
      nama_siswa: true,
      universitas: true,
      jurusan: true,
      jenjang_pendidikan: true,
      status_siswa: true,
      status_beasiswa: true,
      negara: true,
      ipk: true,
      tahun_dimulai_beasiswa: true,
      siswa: { select: { id: true, nama: true, provinsi: true } },
    },
  });

  // Satu baris per mahasiswa: id terbesar = baris terakhir pada jenjang tujuan.
  const terpilih = new Map<string, (typeof kandidat)[number]>();
  for (const row of kandidat) {
    terpilih.set(String(row.siswa_id), row);
  }
  const unik = [...terpilih.values()];

  const cari = (params.q ?? '').trim().toLowerCase();
  const cocokCari = (row: (typeof kandidat)[number]): boolean => {
    if (!cari) return true;
    return [row.siswa?.nama, row.nama_siswa, row.universitas, row.jurusan]
      .filter((nilai): nilai is string => typeof nilai === 'string')
      .some((nilai) => nilai.toLowerCase().includes(cari));
  };
  const sama = (nilai: string | null, filter: string | undefined): boolean => {
    if (!filter) return true;
    return filter === '__kosong' ? nilai === null : nilai === filter;
  };
  const samaTahun = (nilai: number | null, filter: string | undefined): boolean => {
    if (!filter) return true;
    return filter === '__kosong' ? nilai === null : nilai === Number(filter);
  };

  const tersaring = unik
    .filter(cocokCari)
    .filter(
      (row) =>
        sama(row.jenjang_pendidikan, params.fJenjang) &&
        sama(row.status_siswa, params.fStatusSiswa) &&
        sama(row.status_beasiswa, params.fStatusBeasiswa) &&
        samaTahun(row.tahun_dimulai_beasiswa, params.fTahun),
    )
    .sort((a, b) => String(a.siswa?.nama ?? a.nama_siswa ?? '').localeCompare(String(b.siswa?.nama ?? b.nama_siswa ?? '')));

  return {
    dimensi: params.dimensi,
    nilai: params.nilai,
    total: unik.length,
    tersaring: tersaring.length,
    dibatasi: tersaring.length > skip + take,
    facet: {
      jenjang: facetDariBaris(unik, (row) => row.jenjang_pendidikan),
      statusSiswa: facetDariBaris(unik, (row) => row.status_siswa),
      statusBeasiswa: facetDariBaris(unik, (row) => row.status_beasiswa),
      universitas: facetDariBaris(unik, (row) => row.universitas),
      tahun: facetDariBaris(unik, (row) =>
        row.tahun_dimulai_beasiswa === null ? null : String(row.tahun_dimulai_beasiswa),
      ),
    },
    baris: tersaring.slice(skip, skip + take).map((row) => ({
      beasiswaId: String(row.id),
      siswaId: row.siswa ? String(row.siswa.id) : null,
      nama: row.siswa?.nama ?? row.nama_siswa ?? '(Tanpa Nama)',
      universitas: row.universitas,
      jurusan: row.jurusan,
      jenjang: row.jenjang_pendidikan,
      statusSiswa: row.status_siswa,
      statusBeasiswa: row.status_beasiswa,
      negara: row.negara,
      provinsi: row.siswa?.provinsi ?? null,
      ipk: row.ipk === null ? null : keNumber(row.ipk),
      tahunMasuk: row.tahun_dimulai_beasiswa,
      jenjangAwal: tingkatDari.label,
    })),
  };
}
