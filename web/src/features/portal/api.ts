import { apiGet, apiPatch } from '../../api/client';

/** Ringkasan portal milik mahasiswa yang login (bentuk `GET /api/portal/me`). */
export interface PortalData {
  siswa: {
    id: number;
    nama: string;
    nik: string | null;
    email: string;
    notelp: string | null;
    jkelamin: string | null;
    tanggallahir: string | null;
    provinsi: string | null;
    kabkota: string | null;
    alamat: string | null;
    profilephoto: string | null;
  };
  akademik: {
    universitas: string | null;
    jurusan: string | null;
    jenjang: string | null;
    negara: string | null;
    ipk: string | null;
    status_siswa: string | null;
    status_beasiswa: string | null;
    tahun_dimulai: number | null;
    tahun_akhir: number | null;
    pembiayaan: {
      biaya_hidup: string | null;
      biaya_pendidikan: string | null;
      realisasi_hidup: string | null;
      realisasi_pendidikan: string | null;
      tunggakan: string | null;
      mata_uang: string | null;
    };
  } | null;
  ringkasan: {
    total_tagihan: number;
    sudah_dibayar: number;
    belum_dibayar: number;
    nominal_tagihan: string;
    nominal_dibayar: string;
    dokumen: number;
  };
  pembayaran: Array<{
    id: number;
    tahun_akademik: number | null;
    semester: string | null;
    total_invoice: string | null;
    status_pembayaran: string | null;
    invoice_link: string | null;
    invoice_url: string | null;
    bukti_url: string | null;
    tanggal_rilis_invoice: string | null;
    tanggal_pembayaran: string | null;
    bukti_pembayaran: string | null;
  }>;
  dokumen: Array<{
    id: number;
    tipe: string;
    nama_file: string;
    url: string;
    tahun_akademik: number | null;
    semester: string | null;
    status: string | null;
    tanggal: string | null;
  }>;
}

/** Ambil data portal milik akun yang login. */
export function fetchPortal() {
  return apiGet<PortalData>('/api/portal/me');
}

/** Profil pemilik akun + indikator kelengkapan (`GET /api/portal/profil`). */
export interface PortalProfilData {
  siswa: PortalData['siswa'];
  kelengkapan: {
    persen: number;
    terisi: string[];
    kosong: string[];
    total: number;
  };
  bolehDiubah: string[];
}

/** Isian yang boleh dikirim akun siswa saat melengkapi profil. */
export interface PortalProfilInput {
  notelp?: string;
  alamat?: string;
  provinsi?: string;
  kabkota?: string;
  jkelamin?: 'Pria' | 'Wanita';
  tanggallahir?: string;
}

/** Satu fitur beserta asal keputusannya (`GET /api/portal/akses`). */
export interface FiturAkses {
  fitur: 'beasiswa' | 'pembayaran' | 'dokumen' | 'universitas';
  diizinkan: boolean;
  /** `true` bila nilai berasal dari centang administrator, bukan default data. */
  diatur: boolean;
}

/** Akses fitur milik akun siswa yang login. */
export function fetchPortalAkses() {
  return apiGet<FiturAkses[]>('/api/portal/akses');
}

/** Ambil profil milik akun yang login. */
export function fetchPortalProfil() {
  return apiGet<PortalProfilData>('/api/portal/profil');
}

/** Simpan perubahan profil milik akun yang login. */
export function simpanPortalProfil(body: PortalProfilInput) {
  return apiPatch<PortalProfilData>('/api/portal/profil', body);
}

/**
 * Ubah path berkas legacy (`uploads/files/a.pdf`) menjadi URL yang benar-benar
 * disajikan server (`/api/uploads/a.pdf`).
 */
export function berkasUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const name = path.split('/').filter(Boolean).pop();
  return name ? `/api/uploads/${encodeURIComponent(name)}` : null;
}