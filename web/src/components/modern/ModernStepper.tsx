import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_ANIM, MODERN_MOTION, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Stepper (indikator langkah) modern R12.
 *
 * Menampilkan langkah-langkah wizard sebagai kartu-kartu kecil yang bisa
 * diklik. Langkah aktif diberi aksen biru + bayangan; langkah yang sudah
 * dilewati ditandai centang.
 *
 * Responsif: di layar sempit (&lt; 600px) stepper menjadi baris chip yang
 * bisa digulir horizontal, bukan grid 3 kolom — supaya tidak memakan
 * seluruh tinggi layar HP.
 */

/** Definisi satu langkah. */
export interface StepperStep {
  /** Judul langkah (mis. "Data Peserta"). */
  label: string;
  /** Deskripsi singkat di bawah judul (desktop). */
  hint?: string;
  /** Ikon Material (nama ligature). */
  icon: string;
}

/** Props ModernStepper. */
export interface ModernStepperProps {
  /** Daftar langkah. */
  steps: StepperStep[];
  /** Indeks langkah aktif (0-based). */
  active: number;
  /** Dipanggil saat pengguna klik langkah (langkah yang sudah dilewati). */
  onStepClick?: (index: number) => void;
}

/**
 * Stepper langkah yang bisa diklik.
 *
 * @param props Props stepper.
 */
export function ModernStepper({ steps, active, onStepClick }: ModernStepperProps) {
  return (
    <Box
      role="list"
      aria-label="Langkah pengisian"
      sx={{
        display: 'grid',
        // 1 kolom di HP, 3 kolom di layar lebar — stepper mengikuti
        // lebar KONTAINER, bukan breakpoint MUI.
        gridTemplateColumns: { xs: '1fr', sm: `repeat(${steps.length}, minmax(0, 1fr))` },
        gap: '10px',
        mb: '20px',
      }}
    >
      {steps.map((step, index) => {
        const aktif = index === active;
        const selesai = index < active;
        const bisaDiklik = typeof onStepClick === 'function' && index <= active;

        return (
          <Box
            key={step.label}
            role="listitem"
            aria-current={aktif ? 'step' : undefined}
            component={bisaDiklik ? 'button' : 'div'}
            type={bisaDiklik ? 'button' : undefined}
            onClick={bisaDiklik ? () => onStepClick(index) : undefined}
            data-testid={`stepper-step-${index}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              textAlign: 'left',
              minWidth: 0,
              p: '10px 12px',
              background: aktif ? MODERN.primaryLight : MODERN.surface,
              border: `1px solid ${aktif ? MODERN.primary : MODERN.border}`,
              borderRadius: `${MODERN.radius.card}px`,
              boxShadow: aktif ? MODERN_SHADOW.md : MODERN_SHADOW.sm,
              cursor: bisaDiklik ? 'pointer' : 'default',
              font: 'inherit',
              color: 'inherit',
              transition: `transform ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}, box-shadow ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}, border-color ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
              animation: aktif
                ? `${MODERN_ANIM.fadeUp} ${MODERN_MOTION.base} ${MODERN_MOTION.easeOut} both`
                : 'none',
              '&:hover': bisaDiklik
                ? { transform: 'translateY(-2px)', boxShadow: MODERN_SHADOW.lift }
                : undefined,
            }}
          >
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: `${MODERN.radius.circle}px`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                background: selesai
                  ? MODERN.success
                  : aktif
                    ? MODERN.primary
                    : MODERN.surfaceMuted,
                color: selesai || aktif ? '#fff' : MODERN.textMuted,
                boxShadow: MODERN_SHADOW.sm,
              }}
            >
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
                {selesai ? 'check' : step.icon}
              </span>
            </Box>

            <Box sx={{ minWidth: 0 }}>
              <Typography
                component="span"
                sx={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: aktif ? 700 : 600,
                  color: aktif ? MODERN.text : MODERN.textTable,
                  lineHeight: 1.3,
                }}
              >
                {step.label}
              </Typography>
              {step.hint ? (
                <Typography
                  component="span"
                  sx={{
                    display: { xs: 'none', sm: 'block' },
                    fontSize: '0.6875rem',
                    color: MODERN.textMuted,
                    lineHeight: 1.3,
                  }}
                >
                  {step.hint}
                </Typography>
              ) : null}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
