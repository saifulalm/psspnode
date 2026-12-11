import { gelarRingkas, kodeJenjang, peringkatJenjang } from '../../lib/jenjang';

/**
 * Penyusun riwayat per jenjang studi.
 *
 * Satu peserta bisa punya lebih dari satu jenjang (mis. S1 lalu S2). Data
 * transaksi hanya menyimpan satu nilai `jenjang` per baris, jadi riwayat
 * disusun dengan mengelompokkan transaksi ke jenjang yang sama dan
 * melengkapi kepala kelompok dengan data program studi dari tabel
 * beasiswa (universitas, jurusan, periode, status).
 */

/** Kolom transaksi yang dipakai untuk menyusun riwayat. */
export interface TransaksiRiwayat {
  id: number;
  tahun_akademik: number | string | null;
  semester: string | null;
  jenjang: string | null;
  total_invoice?: number | string | null;
  invoice_link?: string | null;
  transcript_link?: string | null;
}

/** Kolom baris beasiswa (satu baris = satu program/jenjang). */
export interface JenjangRiwayat {
  jenjang_pendidikan: string | null;
  degree_en?: string | null;
  universitas?: string | null;
  jurusan?: string | null;
  tahun_dimulai_beasiswa?: number | null;
  tahun_akhir_beasiswa?: number | null;
  status_beasiswa?: string | null;
}

/** Satu kelompok riwayat: satu jenjang beserta transaksinya. */
export interface KepalaJenjang {
  kunci: string;
  jenjang: string | null;
  gelar: string | null;
  universitas: string | null;
  jurusan: string | null;
  periode: string | null;
  status: string | null;
}

/** Kelompok jenjang berisi transaksi pembayaran. */
export interface KelompokJenjang<T extends TransaksiRiwayat> extends KepalaJenjang {
  transaksi: T[];
}

/** Berkas/dokumen yang punya jejak jenjang & tahun akademik. */
export interface BerkasRiwayat {
  jenjang: string | null;
  tahun_akademik?: number | string | null;
}

/** Kelompok jenjang berisi berkas/dokumen administrasi. */
export interface KelompokBerkas<T extends BerkasRiwayat> extends KepalaJenjang {
  berkas: T[];
}

/** Nama musim dalam urutan satu tahun akademik (dari awal ke akhir). */
const URUTAN_SEMESTER: { pola: RegExp; urutan: number }[] = [
  { pola: /winter|ganjil awal/i, urutan: 1 },
  { pola: /spring|genap awal|quarter 1|quarter 2/i, urutan: 2 },
  { pola: /summer|quarter 3/i, urutan: 3 },
  { pola: /fall|ganjil|quarter 4/i, urutan: 4 },
  { pola: /genap/i, urutan: 5 },
];

/**
 * Urutan semester untuk pengurutan riwayat. Nilai tak dikenal dianggap
 * paling awal supaya tidak hilang dari daftar.
 *
 * @param semester Nama semester apa adanya dari database.
 */
function urutanSemester(semester: string | null): number {
  if (!semester) return 0;
  return URUTAN_SEMESTER.find((s) => s.pola.test(semester))?.urutan ?? 0;
}

/**
 * Tahun akademik sebagai angka. Nilai berbentuk "2024/2025" memakai tahun
 * awalnya.
 *
 * @param nilai Nilai tahun dari database.
 */
export function tahunAkademik(nilai: number | string | null | undefined): number | null {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const angka = Number(String(nilai).slice(0, 4));
  return Number.isFinite(angka) && angka > 0 ? angka : null;
}

/**
 * Rentang tahun ringkas, mis. "2020–2026" atau "2024" bila setahun.
 *
 * @param tahun Daftar tahun.
 */
export function rentangTahun(tahun: (number | null)[]): string | null {
  const bersih = tahun.filter((t): t is number => t !== null);
  if (bersih.length === 0) return null;

  const awal = Math.min(...bersih);
  const akhir = Math.max(...bersih);
  return awal === akhir ? String(awal) : `${awal}–${akhir}`;
}

/**
 * Rentang periode beasiswa dari kolom awal & akhir.
 *
 * @param mulai Tahun mulai.
 * @param akhir Tahun akhir.
 */
export function rentangPeriode(mulai?: number | null, akhir?: number | null): string | null {
  if (!mulai && !akhir) return null;
  if (mulai && akhir && mulai !== akhir) return `${mulai}–${akhir}`;
  return `${mulai ?? akhir}`;
}

/**
 * Urutkan transaksi dari yang terbaru: tahun menurun, lalu semester
 * menurun (Fall sebelum Spring pada tahun yang sama).
 *
 * @param a Transaksi pertama.
 * @param b Transaksi kedua.
 */
export function urutTransaksiTerbaru(a: TransaksiRiwayat, b: TransaksiRiwayat): number {
  const tahunA = tahunAkademik(a.tahun_akademik) ?? 0;
  const tahunB = tahunAkademik(b.tahun_akademik) ?? 0;
  if (tahunA !== tahunB) return tahunB - tahunA;

  const semesterA = urutanSemester(a.semester);
  const semesterB = urutanSemester(b.semester);
  if (semesterA !== semesterB) return semesterB - semesterA;

  return String(a.semester ?? '').localeCompare(String(b.semester ?? ''), 'id');
}

/**
 * Susun kepala kelompok dari baris beasiswa.
 *
 * @param b Baris beasiswa.
 * @param i Urutan baris.
 */
function kepalaDariBeasiswa(b: JenjangRiwayat, i: number): KepalaJenjang {
  return {
    kunci: `beasiswa-${i}-${b.jenjang_pendidikan ?? 'tanpa-jenjang'}`,
    jenjang: b.jenjang_pendidikan ?? null,
    gelar: gelarRingkas(b.jenjang_pendidikan, b.degree_en),
    universitas: b.universitas ?? null,
    jurusan: b.jurusan ?? null,
    periode: rentangPeriode(b.tahun_dimulai_beasiswa, b.tahun_akhir_beasiswa),
    status: b.status_beasiswa ?? null,
  };
}

/**
 * Cari kelompok yang jenjangnya sama; buat kelompok baru bila item memakai
 * jenjang yang belum punya baris beasiswa.
 *
 * @param kelompok Daftar kelompok yang sudah ada.
 * @param jenjang Jenjang item yang akan ditempatkan.
 * @param buat Pembuat kelompok baru bila belum ada.
 */
function kelompokUntuk<T extends KepalaJenjang>(
  kelompok: T[],
  jenjang: string | null,
  buat: () => T,
): T {
  const kode = kodeJenjang(jenjang);
  const ada = kelompok.find((k) => kode !== null && kodeJenjang(k.jenjang) === kode);
  if (ada) return ada;

  const baru = buat();
  kelompok.push(baru);
  return baru;
}

/**
 * Susun kelompok riwayat per jenjang.
 *
 * Setiap baris beasiswa menjadi satu kelompok — termasuk yang belum punya
 * transaksi — supaya seluruh jenjang peserta tetap terlihat. Transaksi
 * dengan jenjang yang tak punya baris beasiswa tetap ditampilkan dalam
 * kelompok sendiri, bukan dibuang.
 *
 * @param baris Baris beasiswa peserta.
 * @param transaksi Baris pembayaran peserta.
 */
export function kelompokkanPerJenjang<T extends TransaksiRiwayat>(
  baris: JenjangRiwayat[],
  transaksi: T[],
): KelompokJenjang<T>[] {
  const kelompok: KelompokJenjang<T>[] = baris.map((b, i) => ({
    ...kepalaDariBeasiswa(b, i),
    transaksi: [],
  }));

  transaksi.forEach((t) => {
    const tujuan = kelompokUntuk(kelompok, t.jenjang, () => ({
      kunci: `transaksi-${t.jenjang ?? 'tanpa-jenjang'}`,
      jenjang: t.jenjang,
      gelar: gelarRingkas(t.jenjang),
      universitas: null,
      jurusan: null,
      periode: null,
      status: null,
      transaksi: [] as T[],
    }));

    tujuan.transaksi.push(t);
  });

  kelompok.forEach((k) => k.transaksi.sort(urutTransaksiTerbaru));

  return kelompok.sort(
    (a, b) => peringkatJenjang(a.jenjang) - peringkatJenjang(b.jenjang),
  );
}

/**
 * Susun kelompok berkas/dokumen per jenjang.
 *
 * @param baris Baris beasiswa peserta.
 * @param berkas Baris dokumen administrasi peserta.
 */
export function kelompokkanBerkasPerJenjang<T extends BerkasRiwayat>(
  baris: JenjangRiwayat[],
  berkas: T[],
): KelompokBerkas<T>[] {
  const kelompok: KelompokBerkas<T>[] = baris.map((b, i) => ({
    ...kepalaDariBeasiswa(b, i),
    berkas: [],
  }));

  berkas.forEach((d) => {
    const tujuan = kelompokUntuk(kelompok, d.jenjang, () => ({
      kunci: `berkas-${d.jenjang ?? 'tanpa-jenjang'}`,
      jenjang: d.jenjang,
      gelar: gelarRingkas(d.jenjang),
      universitas: null,
      jurusan: null,
      periode: null,
      status: null,
      berkas: [] as T[],
    }));

    tujuan.berkas.push(d);
  });

  return kelompok.sort(
    (a, b) => peringkatJenjang(a.jenjang) - peringkatJenjang(b.jenjang),
  );
}

/** Petunjuk jenjang yang terbaca dari nama berkas. */
export interface PetunjukJenjang {
  kode: string;
  istilah: string;
}

/** Kata kunci jenjang yang biasa muncul di nama berkas invoice/transkrip. */
const KATA_JENJANG: { pola: RegExp; kode: string; istilah: string }[] = [
  { pola: /undergrad/i, kode: 'S1', istilah: 'Undergraduate' },
  { pola: /bachelor/i, kode: 'S1', istilah: "Bachelor's" },
  { pola: /\bgraduate\b/i, kode: 'S2', istilah: 'Graduate' },
  { pola: /master/i, kode: 'S2', istilah: "Master's" },
  { pola: /doctora|\bph\.?\s?d\b/i, kode: 'S3', istilah: 'Doctoral' },
];

/**
 * Tebak jenjang dari nama berkas, mis. "Papuan Undergrad Jayapura W24".
 *
 * Dipakai hanya sebagai penanda pemeriksaan: bila jenjang pada data
 * berbeda dengan kata di nama berkas, kartu menampilkan catatan agar
 * pengguna tahu ada yang perlu dicek — nilainya tidak diubah otomatis.
 *
 * @param nama Nama berkas (boleh path penuh).
 */
export function petunjukJenjangDariBerkas(nama: string | null | undefined): PetunjukJenjang | null {
  if (!nama) return null;
  const dasar = String(nama).split(/[\\/]/).pop() ?? '';
  const cocok = KATA_JENJANG.find((k) => k.pola.test(dasar));
  return cocok ? { kode: cocok.kode, istilah: cocok.istilah } : null;
}

/** Transaksi yang nama berkasnya menyebut jenjang berbeda dari data. */
export interface PerluDicek<T extends TransaksiRiwayat> {
  transaksi: T;
  petunjuk: PetunjukJenjang;
  jenjangTercatat: string | null;
}

/**
 * Kumpulkan transaksi yang nama berkasnya menyebut jenjang lain.
 *
 * @param transaksi Daftar transaksi satu jenjang.
 */
export function transaksiPerluDicek<T extends TransaksiRiwayat>(transaksi: T[]): PerluDicek<T>[] {
  return transaksi.flatMap((t) => {
    const petunjuk =
      petunjukJenjangDariBerkas(t.invoice_link) ?? petunjukJenjangDariBerkas(t.transcript_link);
    if (!petunjuk) return [];

    const kodeTercatat = kodeJenjang(t.jenjang) ?? t.jenjang;
    if (petunjuk.kode === kodeTercatat) return [];

    return [{ transaksi: t, petunjuk, jenjangTercatat: t.jenjang }];
  });
}
