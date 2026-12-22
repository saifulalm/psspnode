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
  /**
   * Nama kelompok menu (opsional).
   *
   * Sidebar menampilkan judul kelompok di atas sekumpulan menu. Item-item
   * dalam satu kelompok harus berurutan (bersebelahan) di dalam array —
   * SideNav memindai array berurutan dan menyisipkan judul saat kelompok
   * berubah, bukan mengelompokkan ulang sendiri.
   */
  group?: string;
}

/** Menu sidebar utama — urutan persis dengan `Menu::$navbarsideleft`.
 *
 * R32: isi "Dashboard" & "Analysis" DITUKAR (bukan dihapus). Menu Dashboard
 * (`/dashboard`) menampilkan Dashboard Analisis & Demografi; menu Analysis
 * (`/analysis`) menampilkan dashboard lama (globe + KPI + drill-down).
 * Gate ACL tetap: `home` lewat `canAccessDashboard`, `v_analysis` lewat ACL.
 */
export const NAV_ITEMS: NavItem[] = [
  /* Kelompok "Ringkasan" — dashboard & analisis. Diletakkan berurutan
     supaya SideNav bisa menyisipkan satu judul kelompok di atasnya. */
  { path: 'dashboard', label: 'Dashboard', icon: 'account_balance', page: 'home', group: 'Ringkasan' },
  { path: 'analysis', label: 'Analysis', icon: 'beenhere', page: 'v_analysis', group: 'Ringkasan' },
  /* R25: `/analysis` jadi dashboard analisis & demografi. Isi R21 (lembar
     analisis per provinsi) pindah ke sini — ACL sama (`v_analysis`), jadi tak
     ada perubahan hak akses. */
  {
    path: 'analysis/provinsi',
    label: 'Lembar Provinsi',
    icon: 'map',
    page: 'v_analysis',
    group: 'Ringkasan',
  },
  /* R26: Report Center — pivot generik atas 6 dataset. Page key `home`
     dipakai SENGJAJA supaya `ROLE_PAGES` tak berubah (paritas ACL legacy
     tetap utuh) dan menu ikut gate role dashboard: role `siswa`,
     `gubernur`, `kemenlu` tak melihat menunya.

     Ikon `insert_chart`, bukan `bar_chart`: font `MaterialIcons-Regular`
     di repo ini adalah Material Icons v1.011 (2016) dan tak punya ligatur
     `bar_chart` — ikon tampil sebagai kata. */
  { path: 'reports', label: 'Report Center', icon: 'insert_chart', page: 'home', group: 'Ringkasan' },

  /* Kelompok "Data Peserta" — profil, tagihan, dan rujukan akademik. */
  { path: 'beasiswa', label: 'Profil Beasiswa', icon: 'school', page: 'beasiswa', group: 'Data Peserta' },
  { path: 'pembayaran', label: 'Invoice & Transkrip', icon: 'attach_money', page: 'pembayaran', group: 'Data Peserta' },
  { path: 'universitas', label: 'Profil Universitas', icon: 'business', page: 'universitas', group: 'Data Peserta' },
  { path: 'jurusan', label: 'Jurusan', icon: 'book', page: 'jurusan', group: 'Data Peserta' },

  /* Kelompok "Berkas & Arsip". Nama kelompok sengaja BEDA dari label item
     "Arsip & Dokumen" — kalau sama, teksnya muncul dua kali di sidebar
     (induk + judul kelompok) dan membingungkan.

     Induknya sendiri sudah mengarah ke `/dokumen` (Link Arsip), jadi child
     dengan path yang sama DIHAPUS — kalau tidak, "/dokumen" muncul dua kali
     di sidebar (induk + anak) dan dua-duanya menuju halaman yang sama. */
  {
    path: 'dokumen',
    label: 'Arsip & Dokumen',
    icon: 'folder_shared',
    page: 'dokumen',
    group: 'Berkas & Arsip',
    children: [
      { path: 'dokumen-upload', label: 'Upload Dokumen', icon: 'cloud_upload', page: 'dokumen_upload' },
    ],
  },

  /* Kelompok "Pemetaan". */
  { path: 'sebaran', label: 'Sebaran Siswa', icon: 'map', page: 'universitas', group: 'Pemetaan' },

  /* Kelompok "Operasional" — entri data & jejak aktivitas. */
  { path: 'siswa/create', label: 'Data Entry', icon: 'add', page: 'siswa', group: 'Operasional' },
  { path: 'app-logs', label: 'App Logs', icon: 'remove_red_eye', page: 'xpagelog', group: 'Operasional' },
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

/** Halaman yang hanya boleh diakses administrator (menu "Account").
 *
 * Ikon dipilih dari set yang BENAR-BENAR ada di font `MaterialIcons-Regular`
 * (Material Icons v1.011). `manage_accounts`, `rule_settings`, dan
 * `admin_panel_settings` adalah nama Material Symbols — di font ini ketiganya
 * dirender sebagai teks, bukan glyph.
 */
export const ACCOUNT_NAV: NavItem[] = [
  { path: 'users', label: 'Manajemen User', icon: 'supervisor_account', page: 'users', group: 'Administrasi' },
  { path: 'akses-siswa', label: 'Akses Siswa', icon: 'tune', page: 'users', group: 'Administrasi' },
  { path: 'pengaturan-dokumen', label: 'Pengaturan Dokumen', icon: 'folder_shared', page: 'users', group: 'Administrasi' },
  { path: 'roles', label: 'Roles', icon: 'verified_user', page: 'roles', group: 'Administrasi' },
  { path: 'role-permissions', label: 'Role Permissions', icon: 'security', page: 'role_permissions', group: 'Administrasi' },
];
