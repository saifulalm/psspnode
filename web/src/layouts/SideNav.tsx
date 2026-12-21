import { Link } from 'react-router-dom';
import { Box } from '@mui/material';
import type { NavItem } from '@pssp/shared';
import { LEGACY_SIZE } from '../theme/legacyTokens';
import { MODERN, MODERN_RADIUS } from '../theme/modernTokens';

/**
 * Sidebar navigasi (redesign R19).
 *
 * Kontrak layout legacy dipertahankan — lebar 250px (collapsed 80px),
 * top 59px, off-canvas di mobile — tetapi bentuknya kini satu rail bersih,
 * bukan deretan panel:
 *
 * - tidak ada baris chevron terpisah di bawah tiap item; submenu dirender
 *   inline sebagai daftar bertingkat dengan penanda garis kecil,
 * - induk tetap tersorot saat salah satu anaknya aktif,
 * - keadaan collapsed hanya menyisakan ikon (dengan tooltip `title`),
 * - fokus keyboard memakai ring primer, bukan bayangan panel.
 */

/** Props SideNav. */
export interface SideNavProps {
  /** Item menu sidebar (sudah disaring permission). */
  items: NavItem[];
  /** Sidebar dalam keadaan collapsed (80px)? */
  collapsed: boolean;
  /** Path aktif saat ini, tanpa leading slash, mis. "siswa". */
  activePath: string;
  /** Item menu diklik — menerima path tanpa leading slash. */
  onNavigate: (path: string) => void;
  /** Tampilan mobile (sidebar jadi off-canvas overlay)? */
  mobile?: boolean;
  /** Sidebar terbuka di mobile? */
  mobileOpen?: boolean;
}

/** Gaya fokus keyboard yang sama untuk semua tautan sidebar. */
const FOKUS = {
  '&:focus-visible': {
    outline: `2px solid ${MODERN.primary}`,
    outlineOffset: 1,
  },
} as const;

/** Sidebar navigasi. */
export function SideNav({
  items,
  collapsed,
  activePath,
  onNavigate,
  mobile = false,
  mobileOpen = false,
}: SideNavProps) {
  return (
    <nav
      data-testid="legacy-sidebar"
      aria-label="Menu utama"
      style={{
        position: 'fixed',
        top: LEGACY_SIZE.sidebarTop,
        left: 0,
        width: collapsed ? LEGACY_SIZE.sidebarCollapsed : LEGACY_SIZE.sidebarWidth,
        height: `calc(100vh - ${LEGACY_SIZE.sidebarTop}px)`,
        overflowY: 'auto',
        background: MODERN.surface,
        borderRight: `1px solid ${MODERN.border}`,
        zIndex: 1200,
        transform: mobile && !mobileOpen ? 'translateX(-100%)' : 'translateX(0)',
        transition: 'width .25s ease, transform .25s ease',
      }}
    >
      {collapsed ? (
        <Box sx={{ height: 14 }} />
      ) : (
        <Box
          sx={{
            px: '20px',
            pt: '20px',
            pb: '8px',
            fontSize: '0.75rem',
            fontWeight: 700,
            letterSpacing: '.14em',
            textTransform: 'uppercase',
            color: MODERN.textMuted,
          }}
        >
          Menu
        </Box>
      )}

      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          m: 0,
          py: '4px',
          px: collapsed ? '8px' : '10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1px',
        }}
      >
        {items.map((item, index) => {
          const punyaAnak = Boolean(item.children && item.children.length > 0);
          const aktif = activePath === item.path;
          const anakAktif = (item.children ?? []).some((anak) => anak.path === activePath);
          const disorot = aktif || anakAktif;

          // Judul kelompok hanya muncul saat kelompok BERUBAH — judul yang
          // sama tidak diulang untuk tiap item. Item tanpa `group` memakai
          // kelompok kosong supaya tidak membuat judul acak di tengah daftar.
          const kelompok = item.group ?? '';
          const kelompokSebelumnya = index > 0 ? (items[index - 1].group ?? '') : '';
          const tampilkanJudul = !collapsed && kelompok !== '' && kelompok !== kelompokSebelumnya;

          return (
            <Box component="li" key={item.path} sx={{ listStyle: 'none', m: 0 }}>
              {tampilkanJudul ? (
                <Box
                  data-testid="judul-kelompok-menu"
                  sx={{
                    px: '10px',
                    pt: index === 0 ? '2px' : '14px',
                    pb: '4px',
                    // Minimal 12px — judul kelompok harus tetap terbaca.
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    letterSpacing: '.12em',
                    textTransform: 'uppercase',
                    color: MODERN.textMuted,
                  }}
                >
                  {kelompok}
                </Box>
              ) : null}

              <Box
                component={Link}
                to={`/${item.path}`}
                aria-current={aktif ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                onClick={() => onNavigate(item.path)}
                sx={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  gap: '11px',
                  minHeight: 42,
                  px: collapsed ? 0 : '10px',
                  borderRadius: `${MODERN_RADIUS.control}px`,
                  color: disorot ? MODERN.primary : MODERN.textTable,
                  background: disorot ? MODERN.primaryLight : 'transparent',
                  fontWeight: disorot ? 650 : 500,
                  fontSize: '0.875rem',
                  textDecoration: 'none',
                  fontFamily: 'inherit',
                  transition: 'background .16s ease, color .16s ease',
                  '&:hover': {
                    background: disorot ? MODERN.primaryLight : MODERN.hover,
                    color: disorot ? MODERN.primary : MODERN.text,
                  },
                  ...FOKUS,
                  '&::before': disorot
                    ? {
                        content: '""',
                        position: 'absolute',
                        left: 0,
                        top: '26%',
                        bottom: '26%',
                        width: 3,
                        borderRadius: '0 3px 3px 0',
                        background: MODERN.primary,
                      }
                    : undefined,
                }}
              >
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 26,
                    height: 26,
                    borderRadius: '7px',
                    background: disorot ? MODERN.surface : 'transparent',
                    color: disorot ? MODERN.primary : MODERN.textMuted,
                    flexShrink: 0,
                    transition: 'background .16s ease, color .16s ease',
                  }}
                >
                  <span className="material-icons" style={{ fontSize: collapsed ? 23 : 20 }}>
                    {item.icon}
                  </span>
                </Box>
                {!collapsed ? (
                  <span className="menu-label" style={{ lineHeight: 1.3 }}>
                    {item.label}
                  </span>
                ) : null}
              </Box>

              {punyaAnak && !collapsed ? (
                <Box
                  component="ul"
                  aria-label={`Submenu ${item.label}`}
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    mt: '2px',
                    mb: '6px',
                    p: 0,
                    pl: '39px',
                    pr: '4px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1px',
                  }}
                >
                  {(item.children ?? []).map((anak) => {
                    const anakIniAktif = activePath === anak.path;

                    return (
                      <Box component="li" key={anak.path} sx={{ listStyle: 'none', m: 0 }}>
                        <Box
                          component={Link}
                          to={`/${anak.path}`}
                          aria-current={anakIniAktif ? 'page' : undefined}
                          onClick={() => onNavigate(anak.path)}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '9px',
                            minHeight: 32,
                            px: '8px',
                            borderRadius: `${MODERN_RADIUS.control}px`,
                            color: anakIniAktif ? MODERN.primary : MODERN.textMuted,
                            fontWeight: anakIniAktif ? 600 : 450,
                            fontSize: '0.8125rem',
                            textDecoration: 'none',
                            fontFamily: 'inherit',
                            transition: 'color .15s ease, background .15s ease',
                            '&:hover': { color: MODERN.text, background: MODERN.hover },
                            ...FOKUS,
                          }}
                        >
                          <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                              width: anakIniAktif ? 12 : 5,
                              height: 2,
                              borderRadius: 2,
                              flexShrink: 0,
                              background: anakIniAktif ? MODERN.primary : MODERN.border,
                              transition: 'width .15s ease, background .15s ease',
                            }}
                          />
                          <span>{anak.label}</span>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              ) : null}
            </Box>
          );
        })}
      </Box>
    </nav>
  );
}
