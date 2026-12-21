import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Box, Menu, MenuItem } from '@mui/material';
import {
  ACCOUNT_NAV,
  NAV_ITEMS,
  NAV_TOP_RIGHT,
  canAccessDashboard,
  type Action,
  type NavItem,
} from '@pssp/shared';
import { useAuth } from '../auth/AuthContext';
import { useAksesSiswa } from '../auth/useAksesSiswa';
import { useI18n } from '../i18n/I18nProvider';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { KUNCI_MENU } from '../i18n/kamus';
import { SideNav } from './SideNav';
import { LEGACY_SIZE } from '../theme/legacyTokens';
import { MODERN, MODERN_RADIUS } from '../theme/modernTokens';

/**
 * Kerangka aplikasi: topbar + sidebar.
 *
 * Kontrak ukuran legacy dipertahankan — topbar 59px, sidebar 250px mulai
 * dari 59px — tetapi tampilan memakai design system modern (R18): topbar
 * putih dengan garis pemisah tipis, brand bertingkat, pill navigasi, dan
 * chip akun bergambar inisial.
 *
 * Menu hanya menampilkan item yang boleh diakses role aktif — permission
 * diambil dari server (`/api/auth/me`), bukan hardcode di frontend.
 */

/**
 * Saring daftar menu berdasarkan permission role.
 *
 * Item tanpa permission tidak pernah dirender; submenu disaring per anak.
 *
 * @param items Daftar menu sumber.
 * @param can Fungsi pengecekan permission.
 * @param bolehDashboard Apakah role boleh melihat isi Dashboard.
 */
export function filterNavItems(
  items: NavItem[],
  can: (page: string, action?: Action) => boolean,
  bolehDashboard = true,
): NavItem[] {
  return items
    .map((item) => {
      // Menu "Dashboard" (page `home`) khusus untuk role yang boleh melihat
      // isi dashboard — paritas legacy `app/views/partials/home/index.php`.
      // Tanpa penyaringan ini role `siswa`/`gubernur`/`kemenlu` melihat menu
      // Dashboard lalu mendapat 403 saat mengkliknya.
      if (item.page === 'home' && !bolehDashboard) return null;

      // Submenu ikut disaring; bila seluruh anak hilang, induk dibuang juga.
      const children = item.children ? filterNavItems(item.children, can, bolehDashboard) : undefined;

      if (children && children.length === 0) return null;

      // Halaman tanpa daftar aksi eksplisit tetap ditampilkan bila ada di ACL.
      if (!can(item.page, 'list')) return null;

      return children ? { ...item, children } : item;
    })
    .filter((item): item is NavItem => item !== null);
}

/**
 * Kapitalisasi tiap kata — legacy memakai `ucwords(USER_NAME)`.
 *
 * @param value Teks sumber.
 */
function ucwords(value: string): string {
  return value.replace(/\b\w/g, (karakter) => karakter.toUpperCase());
}

/**
 * Inisial nama untuk avatar (maksimal dua huruf).
 *
 * @param nama Nama pengguna.
 */
function inisial(nama: string | null | undefined): string {
  const bagian = (nama ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (bagian.length === 0) return 'P';
  return bagian.map((kata) => kata.charAt(0).toUpperCase()).join('');
}

/** Shell aplikasi. */
export function AppShell({ children }: { children?: ReactNode }) {
  const { user, can, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [anchorAkun, setAnchorAkun] = useState<HTMLElement | null>(null);

  /**
   * Layar sempit (HP) — terdeteksi lebar < 768px.
   *
   * Di layar kecil, sidebar 250px yang `position: fixed` memakan hampir
   * seluruh lebar layar dan konten pun meluber (halaman scroll horizontal).
   * Solusinya: sidebar jadi OFF-CANVAS (overlay geser), dan konten TIDAK
   * lagi digeser margin sidebar.
   *
   * Desktop (≥768px) TIDAK berubah sama sekali — harness paritas visual
   * mengukur sidebar 250px pada viewport 1440px.
   */
  const [layarSempit, setLayarSempit] = useState(false);
  /** Sidebar terbuka (mobile). Di desktop state ini diabaikan. */
  const [sidebarTerbuka, setSidebarTerbuka] = useState(false);

  useEffect(() => {
    /**
     * Media query penentu breakpoint mobile.
     *
     * Pakai `matchMedia` (bukan `window.innerWidth`) supaya:
     * - konsisten dengan cara MUIordinator breakpoint bekerja,
     * - bisa di-stub di test/jsdom tanpa mengatur ukuran window.
     */
    const KURANG_DARI_MD = '(max-width: 767px)';

    /** Sinkronkan state dengan kondisi media query. */
    function perbarui(event?: MediaQueryListEvent) {
      setLayarSempit(event ? event.matches : media.matches);
    }

    const media = window.matchMedia(KURANG_DARI_MD);
    perbarui();

    // `addEventListener` tidak ada di jsdom lama — fallback ke addListener.
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', perbarui);
      return () => media.removeEventListener('change', perbarui);
    }

    media.addListener?.(perbarui);
    return () => media.removeListener?.(perbarui);
  }, []);

  // Navigasi di mobile menutup sidebar — kalau tidak, sidebar tetap
  // menutupi layar setelah pengguna pindah halaman.
  //
  // PENTING: efek ini HANYA merespons perubahan `pathname`. Kalau
  // `layarSempit` ikut jadi dependensi, efek ikut berjalan saat breakpoint
  // berubah — termasuk SAAT sidebar sengaja dibuka, sehingga sidebar
  // langsung tertutup lagi (terbuka → tertutup dalam satu render).
  useEffect(() => {
    setSidebarTerbuka(false);
  }, [location.pathname]);

  // Menu "Dashboard" hanya untuk role yang boleh melihat isinya (paritas
  // legacy). Role lain tak akan melihat menunya — bukan melihat menu lalu
  // mendapat 403 saat diklik.
  const bolehDashboard = canAccessDashboard(user?.roles);

  const { bolehHalaman } = useAksesSiswa();

  const menuUtama = useMemo(() => {
    const admin = user?.roles?.trim().toLowerCase() === 'administrator';
    const siswa = user?.roles?.trim().toLowerCase() === 'siswa';
    // Menu akun & akses hanya untuk administrator — role lain memang punya
    // hak `list` di ACL legacy, tetapi halaman ini memberi aksi kelola.
    const akun = admin ? filterNavItems(ACCOUNT_NAV, can) : [];
    // Menu yang fiturnya dimatikan administrator disembunyikan untuk siswa.
    // Server tetap menolak endpoint-nya (403) — ini hanya kenyamanan UI.
    const menu = filterNavItems(NAV_ITEMS, can, bolehDashboard).filter(
      (item) => !siswa || bolehHalaman(item.page),
    );
    const forum: NavItem = { path: 'portal/forum', label: 'Forum Siswa', icon: 'forum', page: 'home' };
    if (siswa) {
      // Akun siswa mendapat portal pribadi di urutan pertama; halaman lain
      // tetap read-only (server menolak semua aksi tulis & data mahasiswa lain).
      const portal: NavItem = { path: 'portal', label: 'Portal Saya', icon: 'school', page: 'home' };
      return [portal, forum, ...menu, ...akun];
    }
    return [...menu, ...(admin ? [forum] : []), ...akun];
  }, [can, bolehDashboard, user?.roles, bolehHalaman]);
  const menuAtas = useMemo(() => filterNavItems(NAV_TOP_RIGHT, can), [can]);

  // Label menu diterjemahkan menurut bahasa aktif; path tetap sama sehingga
  // ACL dan navigasi tidak berubah.
  const { t, bahasa } = useI18n();
  const terjemahMenu = useMemo(() => {
    const ubah = (item: NavItem): NavItem => {
      const kunci = KUNCI_MENU[item.path];
      return {
        ...item,
        label: kunci ? t(kunci) : item.label,
        children: item.children?.map(ubah),
      };
    };
    return { utama: menuUtama.map(ubah), atas: menuAtas.map(ubah) };
  }, [menuUtama, menuAtas, t, bahasa]);

  /** Buka dropdown akun pengguna. */
  function bukaAkun(event: MouseEvent<HTMLElement>) {
    setAnchorAkun(event.currentTarget);
  }

  /** Tutup dropdown akun pengguna. */
  function tutupAkun() {
    setAnchorAkun(null);
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Box
        component="header"
        data-testid="legacy-navbar"
        className="navbar navbar-expand-md fixed-top navbar-dark bg-dark"
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: LEGACY_SIZE.navbarHeight,
          background: MODERN.surface,
          borderBottom: `1px solid ${MODERN.border}`,
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          alignItems: 'center',
          px: '16px',
          zIndex: 1300,
        }}
      >
        {/* Brand: logo + nama produk + subjudul. */}
        <Box
          component={Link}
          to="/"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            mr: 3,
            textDecoration: 'none',
          }}
        >
          <img src="/images/logo.png" alt="PSSP" style={{ height: 30, width: 'auto' }} />
          <Box sx={{ display: { xs: 'none', sm: 'block' }, lineHeight: 1.15 }}>
            <Box
              sx={{
                fontSize: '0.9375rem',
                fontWeight: 800,
                letterSpacing: '.02em',
                color: MODERN.text,
              }}
            >
              PSSP
            </Box>
            <Box
              sx={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: MODERN.textMuted,
                display: { xs: 'none', sm: 'block' },
              }}
            >
              Program Scholarship
            </Box>
          </Box>
        </Box>

        {/* Tombol collapse sidebar (id `sidebarCollapse` pada legacy). */}
        <Box
          component="button"
          type="button"
          onClick={() => {
            if (layarSempit) {
              setSidebarTerbuka((value) => !value);
              return;
            }
            setCollapsed((value) => !value);
          }}
          aria-expanded={layarSempit ? sidebarTerbuka : !collapsed}
          aria-label={t('nav.menuToggle')}
          sx={{
            background: 'transparent',
            border: 0,
            color: MODERN.textMuted,
            cursor: 'pointer',
            mr: 1,
            width: 36,
            height: 36,
            borderRadius: `${MODERN_RADIUS.control}px`,
            p: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            '&:hover': { background: MODERN.hover, color: MODERN.text },
          }}
        >
          <span className="material-icons">menu</span>
        </Box>

        {/* Menu navbar kiri — legacy `Menu::$navbartopleft` berisi "Home". */}
        <Box sx={{ display: 'flex', gap: 1, mr: 'auto', minWidth: 0 }}>
          <Box
            component={Link}
            to="/"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: MODERN.textTable,
              textDecoration: 'none',
              fontSize: '0.875rem',
              fontWeight: 600,
              px: { xs: '8px', sm: '12px' },
              height: 36,
              borderRadius: `${MODERN_RADIUS.control}px`,
              '&:hover': { background: MODERN.hover, color: MODERN.text },
            }}
          >
            <span className="material-icons" style={{ fontSize: 20 }}>
              home
            </span>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              {t('nav.home')}
            </Box>
          </Box>
        </Box>

        {/* Menu navbar kanan + dropdown akun. */}
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}>
          <Box
            sx={{ display: { xs: 'none', md: 'flex' }, gap: 1, alignItems: 'center' }}
          >
          {terjemahMenu.atas.map((item) => (
            <Box
              key={item.path}
              component={Link}
              to={`/${item.path}`}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: MODERN.textTable,
                textDecoration: 'none',
                fontSize: '0.875rem',
                fontWeight: 500,
                px: '10px',
                height: 36,
                borderRadius: `${MODERN_RADIUS.control}px`,
                '&:hover': { background: MODERN.hover, color: MODERN.text },
              }}
            >
              <span className="material-icons" style={{ fontSize: 19 }}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Box>
          ))}

          {terjemahMenu.atas.length > 0 && (
            <Box
              sx={{
                width: 1,
                height: 24,
                background: MODERN.border,
                mx: '4px',
                display: { xs: 'none', md: 'block' },
              }}
            />
          )}
          </Box>

          <LanguageSwitcher />

          <Box
            component="button"
            type="button"
            onClick={bukaAkun}
            aria-label={t('nav.akun')}
            aria-haspopup="menu"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'transparent',
              border: 0,
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '0.875rem',
              fontWeight: 600,
              color: MODERN.text,
              px: '6px',
              height: 40,
              borderRadius: `${MODERN_RADIUS.control}px`,
              '&:hover': { background: MODERN.hover },
            }}
          >
            <Box
              component="span"
              aria-hidden="true"
              sx={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: MODERN.primaryLight,
                color: MODERN.primary,
                fontSize: '0.75rem',
                fontWeight: 800,
                letterSpacing: '.02em',
              }}
            >
              {inisial(user?.name)}
            </Box>
            <Box
              component="span"
              sx={{
                display: { xs: 'none', sm: 'inline' },
                maxWidth: 160,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {user ? ucwords(user.name) : ''}
            </Box>
            <span className="material-icons" style={{ fontSize: 18, color: MODERN.textMuted }}>
              expand_more
            </span>
          </Box>
        </Box>
      </Box>

      <Menu
        anchorEl={anchorAkun}
        open={Boolean(anchorAkun)}
        onClose={tutupAkun}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={tutupAkun}
          sx={{ fontSize: '1rem', minHeight: 32, gap: 1 }}
        >
          <span className="material-icons" style={{ fontSize: 18 }}>
            account_box
          </span>
          {t('nav.akunSaya')}
        </MenuItem>
        <MenuItem
          onClick={() => {
            tutupAkun();
            void logout();
          }}
          sx={{ fontSize: '1rem', minHeight: 32, gap: 1 }}
        >
          <span className="material-icons" style={{ fontSize: 18 }}>
            exit_to_app
          </span>
          {t('nav.keluar')}
        </MenuItem>
      </Menu>

      {/* Backdrop — hanya di mobile saat sidebar terbuka. Menekannya
          menutup sidebar (perilaku drawer standar di HP). */}
      {layarSempit && sidebarTerbuka ? (
        <Box
          data-testid="sidebar-backdrop"
          onClick={() => setSidebarTerbuka(false)}
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            zIndex: 1199,
          }}
        />
      ) : null}

      <SideNav
        items={terjemahMenu.utama}
        collapsed={collapsed}
        activePath={location.pathname.replace(/^\//, '')}
        onNavigate={(path) => navigate(`/${path}`)}
        mobile={layarSempit}
        mobileOpen={sidebarTerbuka}
      />

      <Box
        component="main"
        sx={{
          // PENTING: nilai HARUS berupa string px. Angka bulat pada `sx`
          // diperlakukan MUI sebagai kelipatan spacing (8px) — `ml: 250`
          // akan menjadi 2000px dan contenus meluber ke luar layar.
          // Di layar sempit sidebar jadi overlay, jadi margin digeser 0.
          ml: layarSempit
            ? '0px'
            : `${collapsed ? LEGACY_SIZE.sidebarCollapsed : LEGACY_SIZE.sidebarWidth}px`,
          pt: `${LEGACY_SIZE.navbarHeight}px`,
          flexGrow: 1,
          // WAJIB: tanpa `min-width: 0`, elemen flex tidak boleh menyusut di
          // bawah lebar kontennya — tabel lebar (10 kolom) lalu memaksa
          // halaman scroll horizontal di HP.
          minWidth: 0,
          minHeight: '100vh',
          bgcolor: MODERN.canvas,
          transition: 'margin .3s',
        }}
      >
        {children ?? <Outlet />}
      </Box>
    </Box>
  );
}
