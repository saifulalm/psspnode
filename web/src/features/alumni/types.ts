/**
 * Bentuk data modul Alumni (R20) — cerminan kontrak `GET /api/alumni`.
 *
 * Field mengikuti baris tabel `alumni` dalam bentuk snake_case, sama seperti
 * kontrak API internal Node.
 */

/** Satu baris alumni. */
export interface AlumniBaris {
  /** Id baris alumni. */
  id: number;
  /** Nama lengkap alumni. */
  nama: string;
  /** Jenis kelamin (Pria/Wanita). */
  jenis_kelamin: string | null;
  /** Tanggal lahir (ISO). */
  tanggal_lahir: string | null;
  /** Email — kunci unik tabel. */
  email: string;
  /** Nomor telepon. */
  no_telp: string | null;
  /** Alamat domisili. */
  alamat_domisili: string | null;
  /** Provinsi asal. */
  asal_provinsi: string | null;
  /** Kabupaten/kota. */
  kab_kota: string | null;
  /** Nama program beasiswa. */
  nama_program_beasiswa: string | null;
  /** Tahun mulai beasiswa. */
  tahun_mulai_beasiswa: number | null;
  /** Tahun akhir beasiswa. */
  tahun_akhir_beasiswa: number | null;
  /** Nama universitas. */
  nama_universitas: string | null;
  /** Jurusan. */
  jurusan: string | null;
  /** Jenjang kuliah. */
  jenjang_kuliah: string | null;
  /** Tahun wisuda. */
  tahun_wisuda: number | null;
  /** Status pekerjaan. */
  status_pekerjaan: string | null;
  /** Nama perusahaan. */
  nama_perusahaan: string | null;
  /** Jabatan di perusahaan. */
  jabatan: string | null;
  /** Deskripsi pekerjaan. */
  job_desc: string | null;
  /** Alamat perusahaan. */
  alamat_perusahaan: string | null;
  /** Negara. */
  negara: string | null;
  /** Bagian negara. */
  negara_bagian: string | null;
  /** Tautan LinkedIn. */
  linked_in_profile: string | null;
  /** Tautan Facebook. */
  facebok_profile: string | null;
  /** Akun Instagram. */
  instagram: string | null;
  /** Akun Twitter. */
  twitter: string | null;
  /** Suku/etnis. */
  suku: string | null;
  /** Visi & target karier. */
  visi_target: string | null;
  /** Nama berkas foto. */
  photo_upload: string | null;
  /** Waktu rekaman (ISO). */
  timestamp: string;
}

/** Satu pasangan nilai + penghitung facet. */
export interface AlumniFacet {
  /** Nilai facet. */
  nilai: string;
  /** Jumlah baris pada nilai itu. */
  total: number;
}

/** Angka ringkasan & facet dari `GET /api/alumni/ringkasan`. */
export interface AlumniRingkasan {
  /** Total baris alumni dalam row-scope. */
  total: number;
  /** Jumlah alumni yang sudah bekerja. */
  bekerja: number;
  /** Jumlah alumni yang belum bekerja. */
  belumBekerja: number;
  /** Facet status pekerjaan. */
  statusPekerjaan: AlumniFacet[];
  /** Facet provinsi asal. */
  asalProvinsi: AlumniFacet[];
  /** Facet program beasiswa. */
  programBeasiswa: AlumniFacet[];
  /** Facet tahun wisuda. */
  tahunWisuda: AlumniFacet[];
}
