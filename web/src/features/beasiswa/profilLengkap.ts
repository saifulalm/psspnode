/**
 * Resolusi data profil peserta lintas tabel.
 *
 * Profil peserta dirakit dari beberapa sumber yang saling berkaitan:
 * `siswa` (identitas dasar), `beasiswa` (snapshot saat pengajuan, termasuk
 * asal daerah dan email akademik), `dokumen_upload` (berkas transkrip yang
 * memuat IP/IPK per jenjang), dan `pembayaran` (invoice per semester).
 *
 * Kolom di `siswa` baru terisi untuk peserta yang ikut impor terakhir (kab/kota
 * 363 peserta), sedangkan `beasiswa.asal_daerah` terisi hampir semua, jadi
 * setiap field dicari berurutan sesuai prioritas: `siswa` lebih dulu, lalu
 * snapshot `beasiswa`, lalu berkas pendukung. Nilai yang tampil selalu membawa
 * asal datanya supaya pengguna tahu dari mana angka itu datang. Tidak ada nilai
 * rekaan: bila semua sumber kosong, hasilnya `null` dan UI menampilkan "—".
 */

/** Kolom identitas pada tabel `siswa`. */
export interface IdentitasPeserta {
  nik?: string | null;
  jkelamin?: string | null;
  provinsi?: string | null;
  kabkota?: string | null;
  email?: string | null;
  notelp?: string | null;
  alamat?: string | null;
}

/** Kolom pada satu baris `beasiswa` yang bisa mengisi identitas. */
export interface IdentitasBeasiswa {
  nik?: string | null;
  jenis_kelamin?: string | null;
  provinsi?: string | null;
  asal_daerah?: string | null;
  email_akademik?: string | null;
}

/** Label asal nilai yang ditampilkan di UI. */
export type SumberNilai = 'data peserta' | 'data beasiswa' | 'berkas transkrip' | 'data pembayaran';

/** Satu nilai profil beserta asalnya. */
export interface NilaiBersumber {
  /** Nilai siap tampil; `null` bila tak ada sumber yang terisi. */
  nilai: string | null;
  /** Asal nilai; `null` bila kosong. */
  sumber: SumberNilai | null;
}

/** Identitas peserta hasil penggabungan beberapa tabel. */
export interface IdentitasLengkap {
  nik: NilaiBersumber;
  jenisKelamin: NilaiBersumber;
  provinsi: NilaiBersumber;
  kabKota: NilaiBersumber;
  email: NilaiBersumber;
  telepon: NilaiBersumber;
  alamat: NilaiBersumber;
}

/** Status kelengkapan satu field identitas. */
export interface StatusField {
  /** Kunci field (sama dengan `IdentitasLengkap`). */
  kunci: keyof IdentitasLengkap;
  /** Label yang tampil di UI. */
  label: string;
  /** Apakah field sudah terisi dari salah satu sumber. */
  terisi: boolean;
  /** Tabel/form tempat field ini seharusnya diisi. */
  tempatPengisian: string;
}

/** Ringkasan kelengkapan identitas. */
export interface KelengkapanIdentitas {
  /** Jumlah field terisi. */
  terisi: number;
  /** Jumlah seluruh field identitas. */
  total: number;
  /** Persentase 0–100 (dibulatkan). */
  persen: number;
  /** Field yang masih kosong di semua sumber. */
  kosong: StatusField[];
}

/** Satu berkas unggahan yang dipakai untuk ringkasan akademik. */
export interface UnggahanRingkas {
  id: number;
  tipe: string;
  jenjang: string | null;
  tahun_akademik: number | null;
  semester: string | null;
  ip: number | null;
  ipk: number | null;
}

/** Kolom akademik pada satu baris `beasiswa`. */
export interface AkademikBeasiswa {
  ipk?: number | string | null;
  ip_semester_terakhir?: number | string | null;
  informasi_periode_ipk?: string | null;
  total_sks_ditempuh?: number | null;
  total_sks_lulus?: number | null;
  status_akademik?: string | null;
  jenjang_pendidikan?: string | null;
}

/** Ringkasan akademik lintas `beasiswa` dan berkas transkrip. */
export interface RingkasanAkademik {
  /** IPK terbaru yang bisa dipercaya. */
  ipk: NilaiBersumber;
  /** Periode IPK ("2024/2025 · Genap"). */
  periode: NilaiBersumber;
  /** SKS ditempuh. */
  sksDitempuh: NilaiBersumber;
  /** SKS lulus. */
  sksLulus: NilaiBersumber;
  /** Status akademik. */
  statusAkademik: NilaiBersumber;
}

/** Kolom invoice pada satu baris `beasiswa`. */
export interface InvoiceBeasiswa {
  invoice_terakhir?: string | null;
  invoice_terbaru?: string | null;
  mata_uang?: string | null;
}

/** Satu baris pembayaran untuk cadangan invoice. */
export interface PembayaranRingkas {
  tahun_akademik?: number | string | null;
  semester?: string | null;
  total_invoice?: number | string | null;
  status_pembayaran?: string | null;
  tanggal_rilis_invoice?: string | null;
}

/**
 * Ambil teks pertama yang tidak kosong.
 *
 * @param nilai Daftar nilai berurutan prioritas.
 */
function teksPertama(...nilai: Array<string | null | undefined>): string | null {
  for (const item of nilai) {
    const teks = item === null || item === undefined ? '' : String(item).trim();
    if (teks !== '') return teks;
  }

  return null;
}

/**
 * Ubah nilai angka (number atau string angka) menjadi teks desimal ringkas.
 *
 * @param nilai Nilai mentah.
 */
function angkaDesimal(nilai: number | string | null | undefined): string | null {
  if (nilai === null || nilai === undefined || nilai === '') return null;

  const angka = Number(nilai);
  if (!Number.isFinite(angka)) return null;

  return angka.toLocaleString('id-ID', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

/**
 * Ubah nilai angka bulat (SKS) menjadi teks tanpa desimal.
 *
 * @param nilai Nilai mentah.
 */
function angkaBulat(nilai: number | null | undefined): string | null {
  if (nilai === null || nilai === undefined) return null;

  const angka = Number(nilai);
  if (!Number.isFinite(angka)) return null;

  return angka.toLocaleString('id-ID', { maximumFractionDigits: 0 });
}

/**
 * Pilih nilai pertama beserta asalnya.
 *
 * @param kandidat Daftar pasangan [nilai, sumber] berurutan prioritas.
 */
function pilih(
  ...kandidat: Array<[string | null | undefined, SumberNilai]>
): NilaiBersumber {
  for (const [nilai, sumber] of kandidat) {
    const teks = teksPertama(nilai);
    if (teks !== null) return { nilai: teks, sumber };
  }

  return { nilai: null, sumber: null };
}

/**
 * Gabungkan identitas peserta dari tabel `siswa` dan baris `beasiswa` utama.
 *
 * Urutan prioritas per field:
 * - NIK: `siswa.nik` → `beasiswa.nik`
 * - Jenis kelamin: `siswa.jkelamin` → `beasiswa.jenis_kelamin`
 * - Provinsi: `siswa.provinsi` → `beasiswa.provinsi`
 * - Kab/Kota: `siswa.kabkota` → `beasiswa.asal_daerah`
 * - Email: `siswa.email` → `beasiswa.email_akademik`
 * - Telepon & alamat: hanya tersedia di `siswa`
 *
 * @param siswa Baris `siswa` (boleh null saat belum dimuat).
 * @param beasiswa Baris beasiswa utama (boleh null).
 */
export function gabungIdentitas(
  siswa: IdentitasPeserta | null | undefined,
  beasiswa: IdentitasBeasiswa | null | undefined,
): IdentitasLengkap {
  return {
    nik: pilih([siswa?.nik, 'data peserta'], [beasiswa?.nik, 'data beasiswa']),
    jenisKelamin: pilih(
      [siswa?.jkelamin, 'data peserta'],
      [beasiswa?.jenis_kelamin, 'data beasiswa'],
    ),
    provinsi: pilih([siswa?.provinsi, 'data peserta'], [beasiswa?.provinsi, 'data beasiswa']),
    kabKota: pilih([siswa?.kabkota, 'data peserta'], [beasiswa?.asal_daerah, 'data beasiswa']),
    email: pilih([siswa?.email, 'data peserta'], [beasiswa?.email_akademik, 'data beasiswa']),
    telepon: pilih([siswa?.notelp, 'data peserta']),
    alamat: pilih([siswa?.alamat, 'data peserta']),
  };
}

/** Label field identitas yang dipakai di panel kelengkapan. */
const LABEL_IDENTITAS: Array<[keyof IdentitasLengkap, string, string]> = [
  ['nik', 'NIK', 'Form peserta (menu Data Peserta)'],
  ['jenisKelamin', 'Jenis Kelamin', 'Form peserta (menu Data Peserta)'],
  ['provinsi', 'Provinsi', 'Form peserta'],
  ['kabKota', 'Kab/Kota', 'Form peserta atau kolom Asal Daerah pada data beasiswa'],
  ['email', 'Email', 'Form peserta atau Email Akademik pada data beasiswa'],
  ['telepon', 'No. Telp', 'Form peserta (belum pernah terisi pada data impor)'],
  ['alamat', 'Alamat', 'Form peserta (belum pernah terisi pada data impor)'],
];

/**
 * Hitung kelengkapan identitas dan daftar field yang masih kosong.
 *
 * @param identitas Hasil `gabungIdentitas`.
 */
export function hitungKelengkapan(identitas: IdentitasLengkap): KelengkapanIdentitas {
  const status = LABEL_IDENTITAS.map(([kunci, label, tempatPengisian]) => ({
    kunci,
    label,
    tempatPengisian,
    terisi: identitas[kunci].nilai !== null,
  }));

  const terisi = status.filter((item) => item.terisi).length;

  return {
    terisi,
    total: status.length,
    persen: Math.round((terisi / status.length) * 100),
    kosong: status.filter((item) => !item.terisi),
  };
}

/**
 * Ambil berkas transkrip terbaru yang memuat IPK.
 *
 * Urutan: tahun akademik terbesar, lalu id terbesar (unggahan terakhir).
 * Berkas tanpa IPK diabaikan — ia tidak bisa mengisi ringkasan akademik.
 *
 * @param unggahan Daftar unggahan peserta.
 */
export function transkripTerbaru(unggahan: UnggahanRingkas[]): UnggahanRingkas | null {
  const bermakna = unggahan.filter((item) => item.ipk !== null && Number.isFinite(Number(item.ipk)));
  if (bermakna.length === 0) return null;

  return [...bermakna].sort((a, b) => {
    const tahun = (b.tahun_akademik ?? 0) - (a.tahun_akademik ?? 0);
    if (tahun !== 0) return tahun;
    return b.id - a.id;
  })[0];
}

/**
 * Susun periode tampilan ("2024/2025 · Genap").
 *
 * @param tahun Tahun akademik awal (2024 → "2024/2025").
 * @param semester Nama semester.
 */
function periodeAkademik(
  tahun: number | null | undefined,
  semester: string | null | undefined,
): string | null {
  const bagian: string[] = [];
  if (tahun !== null && tahun !== undefined) {
    bagian.push(`${tahun}/${tahun + 1}`);
  }
  const sem = teksPertama(semester);
  if (sem !== null) bagian.push(sem);

  return bagian.length > 0 ? bagian.join(' · ') : null;
}

/**
 * Ringkas data akademik dari baris beasiswa, dengan cadangan berkas transkrip.
 *
 * IPK diambil dari `beasiswa.ipk` bila terisi; jika tidak, dari berkas
 * transkrip terbaru yang memuat IPK (kolom `IPK` pada `dokumen_upload`).
 * Periode mengikuti `informasi_periode_ipk`, lalu periode transkrip tersebut.
 *
 * @param beasiswa Baris beasiswa utama.
 * @param unggahan Daftar unggahan peserta.
 */
export function ringkasAkademik(
  beasiswa: AkademikBeasiswa | null | undefined,
  unggahan: UnggahanRingkas[],
): RingkasanAkademik {
  const transkrip = transkripTerbaru(unggahan);
  const ipkBeasiswa = angkaDesimal(beasiswa?.ipk);
  const ipkTeks = ipkBeasiswa ?? angkaDesimal(transkrip?.ipk ?? null);

  const periodeBeasiswa = teksPertama(beasiswa?.informasi_periode_ipk);
  const periodeTranskrip = transkrip
    ? periodeAkademik(transkrip.tahun_akademik, transkrip.semester)
    : null;

  const ipkTranskrip = ipkBeasiswa === null && transkrip !== null;
  const periodeDariTranskrip = periodeBeasiswa === null && periodeTranskrip !== null;

  return {
    ipk: ipkTranskrip
      ? { nilai: ipkTeks, sumber: 'berkas transkrip' }
      : { nilai: ipkTeks, sumber: ipkTeks === null ? null : 'data beasiswa' },
    periode: periodeDariTranskrip
      ? { nilai: periodeTranskrip, sumber: 'berkas transkrip' }
      : { nilai: periodeBeasiswa, sumber: periodeBeasiswa === null ? null : 'data beasiswa' },
    sksDitempuh: pilih([angkaBulat(beasiswa?.total_sks_ditempuh ?? null), 'data beasiswa']),
    sksLulus: pilih([angkaBulat(beasiswa?.total_sks_lulus ?? null), 'data beasiswa']),
    statusAkademik: pilih([beasiswa?.status_akademik, 'data beasiswa']),
  };
}

/**
 * Format nominal rupiah/dolar ringkas untuk cadangan invoice.
 *
 * @param nilai Nominal mentah.
 * @param mataUang Kode mata uang (default USD).
 */
function formatNominal(nilai: number | string | null | undefined, mataUang: string | null | undefined): string | null {
  if (nilai === null || nilai === undefined || nilai === '') return null;

  const angka = Number(nilai);
  if (!Number.isFinite(angka)) return null;

  const kode = teksPertama(mataUang)?.toUpperCase() ?? 'USD';
  const nominal = angka.toLocaleString('id-ID', { maximumFractionDigits: 2 });

  return `${kode} ${nominal}`;
}

/**
 * Tentukan invoice terakhir peserta dari data beasiswa, lalu pembayaran.
 *
 * `beasiswa.invoice_terakhir` adalah tautan berkas; `invoice_terbaru` adalah
 * snapshot teks invoice terakhir. Bila keduanya kosong, semester terbaru pada
 * tabel `pembayaran` dipakai sebagai cadangan supaya kartu tidak kosong
 * padahal transaksi ada.
 *
 * @param beasiswa Baris beasiswa utama.
 * @param pembayaran Daftar pembayaran peserta (urutan bebas).
 */
export function invoiceTerakhir(
  beasiswa: InvoiceBeasiswa | null | undefined,
  pembayaran: PembayaranRingkas[],
): NilaiBersumber {
  const dariBeasiswa = pilih(
    [teksPertama(beasiswa?.invoice_terakhir), 'data beasiswa'],
    [teksPertama(beasiswa?.invoice_terbaru), 'data beasiswa'],
  );
  if (dariBeasiswa.nilai !== null) return dariBeasiswa;

  const terbaru = [...pembayaran]
    .map((item) => ({
      item,
      tahun: Number(item.tahun_akademik),
    }))
    .filter(({ tahun }) => Number.isFinite(tahun))
    .sort((a, b) => b.tahun - a.tahun)[0];

  if (!terbaru) {
    const tanpaTahun = pembayaran[0];
    if (!tanpaTahun) return { nilai: null, sumber: null };

    const nominal = formatNominal(tanpaTahun.total_invoice, beasiswa?.mata_uang);
    return {
      nilai: nominal ?? teksPertama(tanpaTahun.status_pembayaran),
      sumber: 'data pembayaran',
    };
  }

  const { item } = terbaru;
  const nominal = formatNominal(item.total_invoice, beasiswa?.mata_uang);
  const periode = periodeAkademik(Number.isFinite(terbaru.tahun) ? terbaru.tahun : null, item.semester);
  const rincian = nominal ?? teksPertama(item.status_pembayaran);
  const nilai = [periode, rincian].filter((bagian): bagian is string => bagian !== null).join(' · ');

  return {
    nilai: nilai !== '' ? nilai : null,
    sumber: nilai !== '' ? 'data pembayaran' : null,
  };
}
