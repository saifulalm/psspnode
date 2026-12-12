/**
 * Peta kolom deklaratif untuk impor spreadsheet PSSP.
 *
 * Satu tempat untuk menambah, mengurangi, atau mengubah kolom impor. Setiap
 * entri berisi:
 *   kunci   nama pendek yang dipakai kode impor
 *   kolom   label kolom di spreadsheet
 *   alias   ejaan lain yang tetap diterima (opsional)
 *   indeks  posisi cadangan bila label tidak ditemukan (opsional)
 *   wajib   hentikan impor bila kolom ini tidak ada
 *
 * Pencocokan memakai nama header lebih dulu, jadi menambah kolom di tengah
 * spreadsheet tidak lagi menggeser seluruh pemetaan seperti pemetaan posisional.
 */

export const PETA_PSSP = [
  { kunci: 'nama', kolom: 'Nama Siswa', indeks: 2, wajib: true },
  { kunci: 'nik', kolom: 'NIK', indeks: 3, wajib: true },
  { kunci: 'tanggalLahir', kolom: 'Tanggal Lahir', indeks: 4 },
  { kunci: 'jenisKelamin', kolom: 'Jenis Kelamin', indeks: 5 },
  { kunci: 'provinsi', kolom: 'Provinsi', indeks: 6 },
  { kunci: 'asalDaerah', kolom: 'Asal Daerah', alias: ['Kabkota', 'Kab/Kota'], indeks: 7 },
  { kunci: 'jenjang', kolom: 'Jenjang Pendidikan', indeks: 8, wajib: true },
  { kunci: 'degreeEn', kolom: 'Degree (English)', indeks: 9 },
  { kunci: 'universitas', kolom: 'Universitas', indeks: 10, wajib: true },
  { kunci: 'negaraBagian', kolom: 'Negara Bagian', indeks: 11 },
  { kunci: 'statusSiswa', kolom: 'Status Siswa', indeks: 12 },
  { kunci: 'negara', kolom: 'Negara', indeks: 13 },
  { kunci: 'email', kolom: 'Email Pribadi', alias: ['Email'], indeks: 14 },
  { kunci: 'emailAkademik', kolom: 'Email Akademik', indeks: 15 },
  { kunci: 'jurusan', kolom: 'Jurusan', indeks: 16, wajib: true },
  { kunci: 'jurusanIndo', kolom: 'Jurusan (Indonesia)', indeks: 17 },
  { kunci: 'catatanStatus', kolom: 'Catatan Status Siswa', indeks: 18 },
  { kunci: 'tanggalTranskrip', kolom: 'Tanggal Rilis Transkrip', indeks: 19 },
  { kunci: 'periodeTranskrip', kolom: 'Periode Transkrip Terakhir', indeks: 20 },
  { kunci: 'ipSemester', kolom: 'IP Semester Terakhir', indeks: 21 },
  { kunci: 'ipk', kolom: 'IPK', indeks: 22 },
  { kunci: 'tahunMulai', kolom: 'Tahun Mulai Beasiswa', indeks: 23 },
  { kunci: 'tahunAkhir', kolom: 'Tahun Akhir Beasiswa', indeks: 24 },
  { kunci: 'estimasiKelulusan', kolom: 'Estimasi Kelulusan', indeks: 25 },
  { kunci: 'tanggalLulus', kolom: 'Tanggal Kelulusan', indeks: 26 },
  { kunci: 'tepatWaktu', kolom: 'Kelulusan Tepat Waktu', indeks: 27 },
  { kunci: 'invoice', kolom: 'Invoice', indeks: 28 },
  { kunci: 'invoiceTerbaru', kolom: 'Invoice Terbaru', indeks: 29 },
  { kunci: 'programBeasiswa', kolom: 'Program Beasiswa', indeks: 30 },
  { kunci: 'hasilEvaluasi', kolom: 'Hasil Evaluasi Akademik', indeks: 31 },
  { kunci: 'rekomendasi', kolom: 'Rekomendasi', indeks: 32 },
  { kunci: 'website', kolom: 'Website Universitas', indeks: 33 },
  { kunci: 'mataUang', kolom: 'Mata Uang', indeks: 34 },
  { kunci: 'biayaHidup', kolom: 'Biaya Hidup', indeks: 35 },
  { kunci: 'biayaPendidikan', kolom: 'Biaya Pendidikan', indeks: 36 },
  { kunci: 'norekSiswa', kolom: 'Nomor Rekening Siswa', indeks: 37 },
  { kunci: 'alamatUniversitas', kolom: 'Alamat Universitas', indeks: 38 },
  { kunci: 'norekUniversitas', kolom: 'Nomor Rekening Universitas', indeks: 39 },
  { kunci: 'statusBeasiswa', kolom: 'Status Beasiswa', indeks: 40 },
  { kunci: 'sksDitempuh', kolom: 'Total SKS Ditempuh', indeks: 41 },
  { kunci: 'sksLulus', kolom: 'Total SKS Lulus', indeks: 42 },
  { kunci: 'statusAkademik', kolom: 'Status Akademik', indeks: 43 },
  { kunci: 'finalTranscript', kolom: 'Final Transcript', indeks: 44 },
  { kunci: 'ijazah', kolom: 'Ijazah/Diploma', indeks: 45 },
  { kunci: 'panduanKurikulum', kolom: 'Panduan Kurikulum', indeks: 46 },
];

/**
 * Kolom identitas siswa pada tab dataset_siswa.
 *
 * `kunciId` menunjuk kolom yang berisi id siswa di database; dipakai lebih dulu
 * sebelum mencocokkan NIK lalu nama.
 */
export const PETA_SISWA = [
  { kunci: 'kunciId', kolom: 'siswa_id', alias: ['ID', 'Siswa ID'], wajib: false },
  { kunci: 'nama', kolom: 'Nama Siswa', alias: ['Nama'], field: 'nama' },
  { kunci: 'nik', kolom: 'NIK', field: 'nik' },
  { kunci: 'jkelamin', kolom: 'Jenis Kelamin', field: 'jkelamin', parse: 'jkelamin' },
  { kunci: 'tanggallahir', kolom: 'Tanggal Lahir', alias: ['Tanggallahir'], field: 'tanggallahir', parse: 'tanggal' },
  { kunci: 'email', kolom: 'Email Pribadi', alias: ['Email', 'Email Siswa'], field: 'email', parse: 'email' },
  { kunci: 'notelp', kolom: 'Nomor Telepon', alias: ['No. Telp', 'No Telp', 'Notelp', 'Telepon'], field: 'notelp', parse: 'telepon' },
  { kunci: 'kabkota', kolom: 'Asal Daerah', alias: ['Kabkota', 'Kab/Kota', 'Kota/Kabupaten'], field: 'kabkota', parse: 'kabkota' },
  { kunci: 'provinsi', kolom: 'Provinsi', field: 'provinsi' },
  { kunci: 'alamat', kolom: 'Alamat', field: 'alamat', parse: 'alamat' },
];

/** Huruf kecil, tanpa tanda baca, spasi tunggal — kunci pencocokan header. */
export function normalKepalaHeader(nilai) {
  return String(nilai ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Petakan entri peta ke indeks kolom pada header.
 *
 * Label dicocokkan per nama (termasuk alias); bila tidak ketemu dan entri punya
 * `indeks`, posisi itu dipakai sebagai cadangan dan dicatat di `dariPosisi`.
 *
 * Opsi `pakaiPosisi: false` mematikan fallback posisi. Jalur impor `dataset_PSSP`
 * memakainya supaya label berulang di blok dokumen tidak pernah mengambil alih
 * kolom yang sudah terpetakan lewat nama.
 */
export function petaIndeks(header, peta, opsi = {}) {
  const { pakaiPosisi = true } = opsi;
  const posisi = new Map();
  header.forEach((h, i) => {
    const k = normalKepalaHeader(h);
    if (k && !posisi.has(k)) posisi.set(k, i);
  });

  const indeks = {};
  const hilang = [];
  const dariPosisi = [];

  for (const e of peta) {
    const kandidat = [e.kolom, ...(e.alias ?? [])].map(normalKepalaHeader);
    let i = kandidat.map((k) => posisi.get(k)).find((v) => v !== undefined);

    if (i === undefined && pakaiPosisi && Number.isInteger(e.indeks)) {
      i = e.indeks;
      dariPosisi.push(e.kolom);
    }
    if (i === undefined) {
      hilang.push(e.kolom);
      if (e.wajib) throw new Error(`kolom "${e.kolom}" tidak ada di header CSV`);
      continue;
    }
    indeks[e.kunci] = i;
  }

  return { indeks, hilang, dariPosisi };
}
