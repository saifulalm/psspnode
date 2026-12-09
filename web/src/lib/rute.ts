/**
 * Path rute lintas-halaman yang dipakai lebih dari satu layar.
 *
 * Ditulis sekali di sini agar tautan antar-halaman tidak pernah menunjuk
 * path yang salah tulis dan tetap sinkron dengan tabel rute di `App.tsx`.
 */
export const RUTE = {
  dashboard: '/dashboard',
  portal: '/portal',
  portalProfil: '/portal/profil',
  siswa: '/siswa',
  siswaBaru: '/siswa/create',
  beasiswa: '/beasiswa',
  profilUniversitas: '/profil-universitas',
  jurusan: '/jurusan',
  sebaran: '/sebaran',
} as const;
