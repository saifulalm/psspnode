import { useState, type MouseEvent } from 'react';
import { Box, Divider, Menu, MenuItem } from '@mui/material';
import { MODERN, MODERN_MOTION, MODERN_RADIUS } from '../theme/modernTokens';

/**
 * Dropdown aksi baris — gaya legacy.
 *
 * Replika `div.dropdown` di dalam `td.page-list-action.td-btn` pada
 * `app/views/partials/siswa/list.php`:
 * tombol pemicu `btn btn-primary btn-sm` berisi ikon `menu`, lalu
 * `ul.dropdown-menu` dengan item berikon Material.
 */

/** Item menu aksi. */
export interface LegacyActionItem {
  /** Label menu, mis. "Lihat" / "Edit" / "Hapus". */
  label: string;
  /** Nama ikon Material, mis. "visibility". */
  icon: string;
  /** Aksi dijalankan saat item dipilih. */
  onSelect: () => void;
  /** Tampilkan pemisah sebelum item ini? */
  divider?: boolean;
}

/** Props LegacyActionMenu. */
export interface LegacyActionMenuProps {
  /** Label aksesibel tombol pemicu. */
  ariaLabel?: string;
  /** Daftar item menu. */
  items: LegacyActionItem[];
}

/**
 * Dropdown aksi baris.
 *
 * @param props Props LegacyActionMenu.
 */
export function LegacyActionMenu({ ariaLabel = 'Aksi baris', items }: LegacyActionMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  /** Buka dropdown. */
  function buka(event: MouseEvent<HTMLElement>) {
    setAnchor(event.currentTarget);
  }

  /** Tutup dropdown. */
  function tutup() {
    setAnchor(null);
  }

  return (
    <Box sx={{ position: 'relative', display: 'inline-block' }}>
      <Box
        component="button"
        type="button"
        className="dropdown-toggle btn btn-primary btn-sm"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        onClick={buka}
        sx={{
          width: 32,
          height: 32,
          background: MODERN.surface,
          color: MODERN.textMuted,
          border: `1px solid ${MODERN.border}`,
          borderRadius: `${MODERN_RADIUS.control}px`,
          padding: 0,
          cursor: 'pointer',
          fontFamily: 'inherit',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: `background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}, color ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
          '&:hover': { background: MODERN.primaryLight, color: MODERN.primary, borderColor: MODERN.primary },
          '&:focus-visible': { outline: `2px solid ${MODERN.primary}`, outlineOffset: 2 },
          '& .material-icons': { fontSize: 18 },
        }}
      >
        <span className="material-icons">menu</span>
      </Box>

      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={tutup}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      >
        {items.map((item) => (
          <Box key={item.label} component="li" sx={{ listStyle: 'none' }}>
            {item.divider ? <Divider /> : null}
            <MenuItem
              onClick={() => {
                tutup();
                item.onSelect();
              }}
              sx={{ fontSize: '1rem', minHeight: 32, gap: 1, display: 'flex', alignItems: 'center' }}
            >
              <span className="material-icons" style={{ fontSize: 16 }}>
                {item.icon}
              </span>
              {item.label}
            </MenuItem>
          </Box>
        ))}
      </Menu>
    </Box>
  );
}
