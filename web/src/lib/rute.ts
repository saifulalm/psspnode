/**
 * Path rute lintas-halaman yang dipakai lebih dari satu layar.
 *
 * Ditulis sekali di sini agar tautan antar-halaman tidak pernah menunjuk
 * path yang salah tulis dan tetap sinkron dengan tabel rute di `App.tsx`.
 * `App.tsx`, `App.test.tsx`, dan `server/scripts/capture-menu.mjs` membaca
 * daftar yang sama, jadi menu tidak bisa menunjuk halaman yang tidak ada.
 */
export const RUTE = {
  login: '/login',
  passwordmanager: '/passwordmanager',
  passwordmanagerUpdate: '/passwordmanager/updatepassword',
  dashboard: '/dashboard',
  portal: '/portal',
  portalProfil: '/portal/profil',
  portalForum: '/portal/forum',
  siswa: '/siswa',
  siswaBaru: '/siswa/create',
  analysis: '/analysis',
  /** R25: lembar analisis per provinsi (isi lama `/analysis`). */
  analysisProvinsi: '/analysis/provinsi',
  beasiswa: '/beasiswa',
  /** Pola rute detail peserta; id yang dipakai adalah id siswa. */
  polaBeasiswaDetail: '/beasiswa/:id',
  pembayaran: '/pembayaran',
  dokumen: '/dokumen',
  dokumenUpload: '/dokumen-upload',
  users: '/users',
  /** Pengaturan fitur per siswa (khusus administrator). */
  aksesSiswa: '/akses-siswa',
  roles: '/roles',
  rolePermissions: '/role-permissions',
  profilUniversitas: '/profil-universitas',
  universitas: '/universitas',
  jurusan: '/jurusan',
  sebaran: '/sebaran',
  appLogs: '/app-logs',
} as const;

/** Path halaman detail profil peserta untuk satu id siswa. */
export function ruteBeasiswaDetail(id: number | string): string {
  return `/beasiswa/${id}`;
}
