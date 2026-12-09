import type { Prisma } from '@prisma/client';
import { type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { getRincianInvoice, namaBerkasLink } from './invoice-rincian.service';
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
}

/** Nilai kosong untuk agregat numerik — Prisma Decimal null → 0. */
function keNumber(nilai: unknown): number {
  if (nilai === null || nilai === undefined) return 0;
  const angka = typeof nilai === 'number' ? nilai : Number(nilai);
  return Number.isFinite(angka) ? angka : 0;
}

/** Nama provinsi tanpa awalan "Provinsi " (mis. "Provinsi Papua" → "Papua"). */
function provinsiTanpaPrefiks(nama: string): string {
  return nama.trim().replace(/^provinsi\s+/i, '');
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
  const polos = provinsiTanpaPrefiks(nama);
  return {
    OR: [
      { provinsi: { equals: nama, mode: 'insensitive' } },
      { provinsi: { equals: `Provinsi ${polos}`, mode: 'insensitive' } },
    ],
  };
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
 * Agregasi jumlah beasiswa per provinsi.
 *
 * Sumbernya baris `beasiswa` beserta `siswa.provinsi` (relasi), bukan kolom
 * `beasiswa.provinsi` — kolom itu diisi dari input klien dan bisa stale,
 * sehingga label chart bisa tak cocok dengan row-scope.
 *
 * @param baris Baris beasiswa dengan provinsi siswa.
 */
function agregasiProvinsi(
  baris: { siswa: { provinsi: string | null } }[],
): { provinsi: string; total: number }[] {
  const peta = new Map<string, number>();

  for (const row of baris) {
    const nama = row.siswa.provinsi ?? '(Tidak Diisi)';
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
  };
}

/** Dimensi yang bisa dibuka detailnya dari halaman Analysis. */
export type DashboardDetailDimensi =
  | 'provinsi'
  | 'status_siswa'
  | 'status_beasiswa'
  | 'jenjang'
  | 'negara';

/** Parameter drill-down: filter aktif + irisan yang diklik. */
export interface DashboardDetailParams extends DashboardAnalyticsParams {
  dimensi: DashboardDetailDimensi;
  /** Nilai baris yang diklik, persis seperti label pada grafik. */
  nilai: string;
  /** Batas baris yang dikembalikan (default 200). */
  limit?: number;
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
}

/** Hasil drill-down satu irisan grafik. */
export interface DashboardDetail {
  dimensi: DashboardDetailDimensi;
  nilai: string;
  /** Jumlah seluruh baris yang cocok (bisa lebih besar dari `baris`). */
  total: number;
  /** Baris yang dikirim (dibatasi `limit`). */
  baris: DashboardDetailBaris[];
  /** True bila `total` melebihi baris yang dikirim. */
  dibatasi: boolean;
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
  }
}

/**
 * Drill-down satu irisan grafik Analysis menjadi daftar peserta.
 *
 * Memakai filter dan row-scope yang sama dengan `getDashboardAnalytics`, jadi
 * `total` di sini selalu sama dengan angka yang tampil pada baris grafik.
 */
export async function getDashboardDetail(
  params: DashboardDetailParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardDetail> {
  const take = params.limit ?? 200;
  const where: Prisma.BeasiswaWhereInput = {
    AND: [buildBeasiswaAnalyticsFilter(params, user), predikatDimensi(params.dimensi, params.nilai)],
  };

  const [total, baris] = await prisma.$transaction([
    prisma.beasiswa.count({ where }),
    prisma.beasiswa.findMany({
      where,
      take,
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
        siswa: { select: { id: true, nama: true, provinsi: true } },
      },
    }),
  ]);

  return {
    dimensi: params.dimensi,
    nilai: params.nilai,
    total,
    dibatasi: total > baris.length,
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
    })),
  };
}
