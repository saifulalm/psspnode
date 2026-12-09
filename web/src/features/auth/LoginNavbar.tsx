import { Box } from '@mui/material';
import { LEGACY_GRADIENT, LEGACY_SIZE } from '../../theme/legacyTokens';

/**
 * Navbar atas untuk halaman login.
 *
 * Legacy `app/views/partials/appheader.php` tetap merender `#topbar`
 * (navbar gelap `fixed-top`, tinggi 59px) pada halaman login juga — hanya
 * isinya yang kosong karena belum login. Komponen ini menyalin penampakan
 * navbar tersebut tanpa sidebar.
 *
 * Catatan: komponen ini BUKAN `AppShell`. `AppShell` memuat sidebar 250px
 * yang membutuhkan session pengguna; pada halaman login belum ada user.
 */
export function LoginNavbar() {
  return (
    <Box
      component="header"
      data-testid="login-navbar"
      className="navbar navbar-expand-md fixed-top navbar-dark bg-dark"
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        // Nilai pixel WAJIB string — angka bulat pada `sx` diperlakukan MUI
        // sebagai kelipatan spacing 8px.
        height: `${LEGACY_SIZE.navbarHeight}px`,
        background: LEGACY_GRADIENT.dark,
        display: 'flex',
        alignItems: 'center',
        px: '15px',
        zIndex: 1300,
      }}
    >
      {/* Brand legacy: logo 60×30 (SITE_NAME legacy kosong). */}
      <Box
        component="a"
        href="/login"
        sx={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}
      >
        <img src="/images/logo.png" alt="PSSP" style={{ height: '30px', width: 'auto' }} />
      </Box>
    </Box>
  );
}
