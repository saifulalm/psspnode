/**
 * Struktur data halaman Katalog Jurusan (Master-Detail tanpa pindah halaman).
 *
 * Satu item jurusan = satu program studi unik yang menyediakan banyak
 * universitas sekaligus (relasi 1-to-Many: 1 Jurusan -> Banyak Universitas).
 * Seluruh konten halaman di-render dari array/props ini, jadi dataset
 * bisa diganti tanpa mengubah kode komponen.
 */

/** Satu baris entitas Universitas dari katalog (`GET /api/universitas`). */
export interface UniversitasCatalogRow {
  id: number;
  nama_universitas: string;
  negara: string | null;
  negara_bagian: string | null;
  status_universitas: string | null;
}

/** Satu baris jurusan mentah dari server (`GET /api/jurusan`). */
export interface JurusanBarisBackend {
  id: number;
  jurusan: string;
  panduan_kurikulum: string | null;
  universitas_id: number;
  universitas: string;
  negara: string | null;
  status_universitas: string | null;
  /** Mahasiswa aktif mengikuti universitas+jurusan ini (hitung server-side). */
  mahasiswaAktif?: number;
}

/** Satu baris beasiswa yang bisa dipakai sebagai sumber Jenjang Pendidikan
 *  per (universitas, jurusan) — dihitung sebagai nilai unik per kombinasi. */
export interface BeasiswaKatalogBaris {
  universitas?: string | null;
  jurusan?: string | null;
  jenjang_pendidikan?: string | null;
  status_siswa?: string | null;
}

/** Satu entri universitas dalam daftar sebuah jurusan. */
export interface UniversitaJurusan {
  id?: number;
  nama_universitas: string;
  negara: string | null;
  negara_bagian: string | null;
  status_universitas: string | null;
  /** Nilai unik Jenjang Pendidikan (mis. S1, S2) yang ditemukan untuk
   *  kombinasi universitas+jurusan ini, bila tersedia dari dataset. */
  jenjangPendidikan: string[];
  totalMahasiswa: number;
}

/** Satu item jurusan yang dirender di Panel Kanan & Panel Kiri saat dipilih. */
export interface JurusanCatalogItem {
  id: number;
  nama: string;
  /** Badge status, mis. `Aktif`. */
  status: string;
  jenjang: string[];
  jumlahUniversitas: number;
  jumlahNegara: number;
  totalMahasiswa: number;
  universitas: UniversitaJurusan[];
}

/** Satu entri peta sebaran negara: `{kode_negara: {jumlah_universitas}}`. */
export interface SebaranNegaraJurusan {
  negara: string;
  jumlahUniversitas: number;
}
