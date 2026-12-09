import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { LEGACY, LEGACY_GRADIENT, LEGACY_SIZE } from '../../theme/legacyTokens';

/**
 * Layout halaman "informasi" — replika `app/views/layouts/info_layout.php`.
 *
 * Dipakai modul password manager. BEDA dengan `AppShell`:
 * - `AppShell` memuat sidebar 250px + navbar 59px yang butuh session user,
 * - `info_layout` hanya navbar gelap fixed + konten + footer `appfooter.php`.
 *
 * Modul password manager harus bisa dibuka TAMU (user lupa password tidak
 * punya session), jadi sidebar jelas tidak boleh dipakai di sini.
 */
export function InfoLayout({ children }: { children: ReactNode }) {
  return (
    <Box
      data-testid="info-body"
      sx={{
        // Legacy `info_layout.php`: `<body style="padding-top:50px;">`.
        // Nilai pixel WAJIB string — angka bulat pada `sx` diperlakukan MUI
        // sebagai kelipatan spacing 8px (jebakan R6).
        paddingTop: '50px',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'inherit',
        color: LEGACY.bodyText,
      }}
    >
      {/* Navbar legacy `nav.navbar.fixed-top.bg-dark` — tinggi 59px. */}
      <Box
        component="nav"
        data-testid="info-navbar"
        className="navbar navbar-expand-lg bg-dark navbar-dark fixed-top"
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: `${LEGACY_SIZE.navbarHeight}px`,
          paddingTop: '8px',
          paddingBottom: '8px',
          background: LEGACY_GRADIENT.dark,
          display: 'flex',
          alignItems: 'center',
          zIndex: 1300,
        }}
      >
        <Box
          component="a"
          href="/login"
          className="navbar-brand"
          sx={{
            display: 'flex',
            alignItems: 'center',
            paddingTop: '5px',
            paddingBottom: '5px',
            marginRight: '16px',
            fontSize: '20px',
            lineHeight: '1',
            textDecoration: 'none',
          }}
        >
          <img
            src="/images/logo.png"
            alt="PSSP"
            style={{ height: '30px', width: 'auto' }}
          />
        </Box>
      </Box>

      {/* Legacy `#main-content.mt-4` — margin atas 24px, min-height 500px. */}
      <Box
        component="main"
        id="main-content"
        sx={{
          marginTop: '24px',
          padding: 0,
          minHeight: '500px',
          flexGrow: 1,
        }}
      >
        {/* Legacy `#page-content` — pembungkus `.container` tiap halaman. */}
        <Box id="page-content">{children}</Box>
      </Box>

      {/* Legacy `appfooter.php` — `footer.footer.border-top`. */}
      <Box
        component="footer"
        data-testid="info-footer"
        className="footer border-top"
        sx={{
          borderTop: `1px solid ${LEGACY.border}`,
          paddingTop: '20px',
          paddingBottom: '20px',
          marginTop: '30px',
        }}
      >
        <Box sx={{ maxWidth: '1140px', margin: '0 auto', padding: '0 15px' }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap' }}>
            <Box sx={{ width: '33.3333%', padding: '0 15px' }}>
              <Box
                className="copyright"
                sx={{ fontSize: '16px', color: LEGACY.bodyText }}
              >
                All Rights Reserved | © BUP@PSSP 2024 - {new Date().getFullYear()} Ver.2.0
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
