/**
 * Menu navigasi sidebar — paritas dengan `helpers/Menu.php`::$navbarsideleft.
 *
 * `path` memakai segmen URL yang sama dengan legacy agar kontrak navigasi tidak berubah.
 * `page` adalah nama halaman untuk pengecekan ACL (harus cocok dengan key di `acl.ts`).
 */

export interface NavItem {
  /** Segmen URL tanpa leading slash, mis. `siswa` */
  path: string;
  /** Label tampilan (Bahasa Indonesia) */
  label: string;
  /** Nama ikon Material Symbols */
  icon: string;
  /** Key halaman untuk pengecekan ACL */
  page: string;
  /** Submenu (opsional) */
  children?: NavItem[];
}

/** Menu sidebar utama — urutan persis dengan `Menu::$navbarsideleft`. */
export const NAV_ITEMS: NavItem[] = [
  { path: 'dashboard', label: 'Dashboard', icon: 'account_balance', page: 'home' },
  { path: 'beasiswa', label: 'Profil Beasiswa', icon: 'school', page: 'beasiswa' },
  { path: 'pembayaran', label: 'Invoice & Transkrip', icon: 'attach_money', page: 'pembayaran' },
  {
    path: 'dokumen',
    label: 'Arsip & Dokumen',
    icon: 'folder_shared',
    page: 'dokumen',
    children: [
      { path: 'dokumen', label: 'Link Arsip', icon: 'archive', page: 'dokumen' },
      { path: 'dokumen-upload', label: 'Upload Dokumen', icon: 'cloud_upload', page: 'dokumen_upload' },
    ],
  },
  { path: 'universitas', label: 'Profil Universitas', icon: 'business', page: 'universitas' },
  { path: 'sebaran', label: 'Sebaran Siswa', icon: 'map', page: 'universitas' },
  { path: 'jurusan', label: 'Jurusan', icon: 'book', page: 'jurusan' },
  { path: 'siswa/create', label: 'Data Entry', icon: 'add', page: 'siswa' },
  { path: 'app-logs', label: 'App Logs', icon: 'remove_red_eye', page: 'xpagelog' },
  { path: 'analysis', label: 'Analysis', icon: 'beenhere', page: 'v_analysis' },
  /* R25: `/analysis` jadi dashboard analisis & demografi. Isi R21 (lembar
     analisis per provinsi) pindah ke sini — ACL sama (`v_analysis`), jadi tak
     ada perubahan hak akses. */
  {
    path: 'analysis/provinsi',
    label: 'Lembar Provinsi',
    icon: 'map',
    page: 'v_analysis',
  },
  /* R26: Report Center — pivot generik atas 6 dataset. Page key `home`
     dipakai SENGJAJA supaya `ROLE_PAGES` tak berubah (paritas ACL legacy
     tetap utuh) dan menu ikut gate role dashboard: role `siswa`,
     `gubernur`, `kemenlu` tak melihat menunya. */
  { path: 'reports', label: 'Report Center', icon: 'bar_chart', page: 'home' },
];

/**
 * Menu navbar kanan — paritas dengan `Menu::$navbartopright`.
 *
 * Legacy menaruh satu entri di sini: "Alumni" (path `alumni`, ikon
 * `people`). Modulnya dibangun pada R20 — list + rincian read-only.
 */
export const NAV_TOP_RIGHT: NavItem[] = [
  { path: 'alumni', label: 'Alumni', icon: 'people', page: 'alumni' },
];

/** Halaman yang hanya boleh diakses administrator (menu "Account"). */
export const ACCOUNT_NAV: NavItem[] = [
  { path: 'users', label: 'Manajemen User', icon: 'manage_accounts', page: 'users' },
  { path: 'roles', label: 'Roles', icon: 'admin_panel_settings', page: 'roles' },
  { path: 'role-permissions', label: 'Role Permissions', icon: 'security', page: 'role_permissions' },
];
