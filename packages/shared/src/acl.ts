/**
 * Matriks hak akses halaman — HARD-CODED, paritas persis dengan legacy `libs/ACL.php`.
 * Sumber: docs/legacy-acl-matrix.json (ekstrak otomatis dari libs/ACL.php).
 *
 * PENTING: tabel `role_permissions` di database TIDAK dipakai untuk gating —
 * sama seperti legacy, tabel itu hanya untuk tampilan CRUD.
 */

export type Role =
  | 'administrator'
  | 'provinsi'
  | 'kabkota'
  | 'kemendagri'
  | 'kemenlu'
  | 'gubernur'
  | 'siswa'
;

export type Action =
  | 'list'
  | 'view'
  | 'add'
  | 'edit'
  | 'delete'
  | 'editfield'
  | 'import_data'
  | 'printpreview'
  | 'preview'
  | 'userregister'
  | 'accountedit'
  | 'accountview';

export const ALL_ROLES: Role[] = [
  'administrator',
  'provinsi',
  'kabkota',
  'kemendagri',
  'kemenlu',
  'gubernur',
  'siswa',
];

/** Halaman yang terbuka untuk semua role (paritas `ACL::$exclude_page_check`). */
export const EXCLUDE_PAGE_CHECK = ['', 'index', 'home', 'account', 'info', 'masterdetail'] as const;

/**
 * Aksi yang diberikan kepada halaman exclude.
 *
 * Halaman exclude (`EXCLUDE_PAGE_CHECK`) selalu boleh diakses di legacy
 * (`libs/ACL.php` mengembalikan AUTHORIZED tanpa cek daftar aksi). Di sini
 * halaman exclude tetap **tidak** masuk `ROLE_PAGES` — aksi `list` + `view`
 * diberikan terpisah supaya payload `permissions` bisa dipakai frontend
 * untuk menyaring menu (menu "Dashboard" memakai page `home`).
 */
export const EXCLUDE_PAGE_ACTIONS: readonly Action[] = ['list', 'view'];

/**
 * Role yang boleh melihat halaman Dashboard.
 *
 * Paritas dengan legacy `app/views/partials/home/index.php`: dashboard
 * (iframe Zoho Analytics) hanya dirender untuk role Administrator,
 * Kemendagri, Provinsi, dan KabKota. Role `siswa`, `gubernur`, dan `kemenlu`
 * melihat halaman kosong.
 *
 * Perbedaan penting dari halaman `home` yang biasa: `home` ada di
 * `EXCLUDE_PAGE_CHECK` sehingga route-nya boleh diakses semua role, tapi
 * ISI dashboard (agregat global) hanya untuk role di bawah. Tanpa gate ini,
 * role `siswa` membaca seluruh provinsi + rata-rata IPK + tren.
 */
export const DASHBOARD_ROLES: readonly Role[] = [
  'administrator',
  'kemendagri',
  'provinsi',
  'kabkota',
];

/**
 * Cek apakah role boleh melihat isi halaman Dashboard.
 *
 * @param role Role user (boleh huruf besar/kecil). String kosong / tak
 *   terdefini → ditolak (fail-closed).
 */
export function canAccessDashboard(role: string | undefined | null): boolean {
  if (typeof role !== 'string') return false;

  const normalized = role.trim().toLowerCase();

  return (DASHBOARD_ROLES as readonly string[]).includes(normalized);
}

/** role -> { halaman -> [aksi yang diizinkan] } */
export const ROLE_PAGES: Record<Role, Record<string, Action[]>> = {
  administrator: {
    m_country: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_kabkota: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_kecamatan: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_kelurahan: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_provinsi: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_stateprovince: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    siswa: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    users: ['list', 'view', 'userregister', 'accountedit', 'accountview', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    role_permissions: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    roles: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    beasiswa: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'preview', 'printpreview', 'import_data'],
    universitas: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    dokumen: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    pembayaran: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    dokumen_tipe: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    indeks_akademik: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    alumni: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    authors: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    news: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    categories: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    v_akademik: ['list', 'view'],
    v_alumni: ['list', 'view'],
    v_biodata: ['list', 'view'],
    jurusan: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_tahun_akademik: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    m_semester: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    app_logs: ['list', 'view', 'import_data'],
    audit_log: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    kontakdarurat: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    v_apps_log: ['list', 'view'],
    v_cdc_log: ['list', 'view'],
    dokumen_upload: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    v_cdc_log_report: ['list', 'view'],
    xpagelog: ['list', 'view', 'add', 'edit', 'editfield', 'delete', 'import_data'],
    v_analysis: ['list', 'view'],
  },
  provinsi: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view'],
    role_permissions: ['list', 'view'],
    roles: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
  },
  kabkota: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
  },
  kemendagri: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view'],
    role_permissions: ['list', 'view'],
    roles: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
  },
  kemenlu: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view'],
    role_permissions: ['list', 'view'],
    roles: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    v_akademik: ['list', 'view'],
    v_alumni: ['list', 'view'],
    v_biodata: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
    v_apps_log: ['list', 'view'],
    v_cdc_log: ['list', 'view'],
  },
  gubernur: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view', 'import_data'],
    role_permissions: ['list', 'view'],
    roles: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    v_akademik: ['list', 'view'],
    v_alumni: ['list', 'view'],
    v_biodata: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
    v_apps_log: ['list', 'view'],
    v_cdc_log: ['list', 'view'],
  },
  siswa: {
    m_country: ['list', 'view'],
    m_kabkota: ['list', 'view'],
    m_kecamatan: ['list', 'view'],
    m_kelurahan: ['list', 'view'],
    m_provinsi: ['list', 'view'],
    m_stateprovince: ['list', 'view'],
    siswa: ['list', 'view'],
    users: ['list', 'view'],
    role_permissions: ['list', 'view'],
    roles: ['list', 'view'],
    beasiswa: ['list', 'view', 'printpreview'],
    universitas: ['list', 'view'],
    dokumen: ['list', 'view'],
    pembayaran: ['list', 'view'],
    dokumen_tipe: ['list', 'view'],
    indeks_akademik: ['list', 'view'],
    alumni: ['list', 'view'],
    authors: ['list', 'view'],
    news: ['list', 'view'],
    categories: ['list', 'view'],
    v_akademik: ['list', 'view'],
    v_alumni: ['list', 'view'],
    v_biodata: ['list', 'view'],
    jurusan: ['list', 'view'],
    m_tahun_akademik: ['list', 'view'],
    m_semester: ['list', 'view'],
    app_logs: ['list', 'view'],
    audit_log: ['list', 'view'],
    kontakdarurat: ['list', 'view'],
    v_apps_log: ['list', 'view'],
    v_cdc_log: ['list', 'view'],
  },
};

/**
 * Cek apakah role punya akses ke halaman+aksi tertentu.
 * Mengembalikan true untuk halaman yang ada di `EXCLUDE_PAGE_CHECK`.
 */
export function isAllowed(role: string, page: string, action: string = 'list'): boolean {
  const normalizedRole = role.toLowerCase().trim() as Role;
  const pages = ROLE_PAGES[normalizedRole];
  // Role tidak dikenal -> tidak punya akses apa pun (fail-closed)
  if (!pages) return false;
  const normalizedPage = page.toLowerCase().trim();
  if ((EXCLUDE_PAGE_CHECK as readonly string[]).includes(normalizedPage)) return true;
  const allowed = pages[normalizedPage];
  if (!allowed) return false;
  // Aksi kosong berarti "index" -> diperlakukan sebagai "list" (paritas legacy)
  const normalizedAction = action === '' || action === 'index' ? 'list' : action.toLowerCase();
  return allowed.includes(normalizedAction as Action);
}

/** Daftar aksi yang boleh dilakukan role pada sebuah halaman. */
export function allowedActions(role: string, page: string): Action[] {
  const normalizedRole = role.toLowerCase().trim() as Role;
  return ROLE_PAGES[normalizedRole]?.[page.toLowerCase().trim()] ?? [];
}
