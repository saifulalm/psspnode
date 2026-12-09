import { Button } from '@mui/material';
import { MODERN, MODERN_MOTION, MODERN_RADIUS } from '../../theme/modernTokens';

/** Props tombol aksi baris. */
export interface ModernRowButtonProps {
  /** Nama ikon Material yang ditampilkan di kiri label. */
  icon: string;
  /** Label singkat aksi (mis. "Lihat"). */
  label: string;
  /** Nama aksesibel lengkap (mis. "Lihat rincian akun Budi"). */
  ariaLabel: string;
  /** Aksi saat diklik. */
  onClick: () => void;
  /** Nonaktifkan tombol. */
  disabled?: boolean;
}

/**
 * Tombol aksi baris tabel — gaya tenang, sejajar dengan aksi utama halaman.
 *
 * Menggantikan `<button class="btn btn-default btn-sm">` legacy agar warna,
 * radius, dan state fokus mengikuti token modern.
 */
export function ModernRowButton({ icon, label, ariaLabel, onClick, disabled = false }: ModernRowButtonProps) {
  return (
    <Button
      size="small"
      variant="text"
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      disableRipple
      sx={{
        minWidth: 0,
        px: '8px',
        minHeight: 32,
        gap: '4px',
        fontSize: '0.8125rem',
        fontWeight: 500,
        textTransform: 'none',
        color: MODERN.primary,
        borderRadius: `${MODERN_RADIUS.control}px`,
        transition: `background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
        '&:hover': { background: MODERN.primaryLight, color: MODERN.primaryDark },
        '&:focus-visible': { outline: `2px solid ${MODERN.primary}`, outlineOffset: 2 },
        '&.Mui-disabled': { color: MODERN.textMuted },
        '& .material-icons': { fontSize: 16 },
      }}
      startIcon={
        <span className="material-icons" aria-hidden="true">
          {icon}
        </span>
      }
    >
      {label}
    </Button>
  );
}
