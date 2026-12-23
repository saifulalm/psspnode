import type { ReactNode } from 'react';
import { Box, Button, Chip, MenuItem, TextField, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Toolbar filter modern R11 — kartu putih berisi field filter, tombol Reset,
 * ringkasan opsional di kanan, dan baris chip "filter aktif" di bawah.
 *
 * Dipakai halaman Dashboard & Profil Beasiswa. Nilai filter dikelola penuh
 * oleh halaman induk (controlled), komponen ini murni presentasi.
 */

/** Definisi satu field filter. */
export interface FilterField {
  /** Kunci nilai pada objek `value`. */
  name: string;
  /** Label field (juga jadi teks chip filter aktif). */
  label: string;
  /** Opsi dropdown — kosong/undefined berarti input teks bebas. */
  options?: string[];
  /** Placeholder input teks. */
  placeholder?: string;
  /** Lebar minimum kontrol (px). */
  minWidth?: number;
  /** Jumlah kolom grid yang ditempati field ini (hanya bila `columns` diisi). */
  span?: number;
}

/** Props FilterBar. */
export interface FilterBarProps {
  /** Daftar field yang dirender berurutan. */
  fields: FilterField[];
  /** Nilai filter per nama field (controlled). */
  value: Readonly<Record<string, string>>;
  /** Dipanggil saat satu field berubah. */
  onChange: (name: string, value: string) => void;
  /** Dipanggil saat tombol Reset diklik. */
  onReset: () => void;
  /**
   * Bila diisi, tombol "Terapkan" dirender di samping Reset. Filter di sini
   * sudah diterapkan otomatis saat berubah — tombol ini memaksa muat ulang
   * data dengan nilai terkini (mis. setelah mengetik pencarian cepat).
   */
  onApply?: () => void;
  /** Konten ringkasan di sisi kanan (mis. "Menampilkan 1–10 dari 97"). */
  summary?: ReactNode;
  /** Label kecil di atas deretan field (mis. "FILTER DATA"). */
  title?: string;
  /**
   * Bila diisi, field disusun pada grid `columns` kolom (mis. 12) sehingga
   * baris sejajar rapi — `field.span` menentukan lebar tiap field.
   * Tanpa prop ini perilakunya tetap flex-wrap seperti semula.
   */
  columns?: number;
}

/**
 * Toolbar filter modern.
 *
 * @param props Props FilterBar.
 */
export function FilterBar({ fields, value, onChange, onReset, onApply, summary, title, columns }: FilterBarProps) {
  const aktif = fields.filter((field) => (value[field.name] ?? '').trim() !== '');
  const pakaiGrid = typeof columns === 'number' && columns > 0;

  return (
    <Box
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        p: '16px',
        mb: '20px',
      }}
    >
      {title ? (
        <Typography
          component="p"
          sx={{
            mb: '10px',
            fontSize: '0.6875rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: MODERN.textMuted,
          }}
        >
          {title}
        </Typography>
      ) : null}
      <Box
        sx={
          pakaiGrid
            ? {
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'minmax(0, 1fr)',
                  sm: 'repeat(2, minmax(0, 1fr))',
                  lg: `repeat(${columns}, minmax(0, 1fr))`,
                },
                alignItems: 'end',
                gap: '12px',
              }
            : {
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                gap: '12px',
              }
        }
      >
        {fields.map((field) => {
          const span = Math.min(field.span ?? 1, columns ?? 1);
          return (
            <TextField
              key={field.name}
              label={field.label}
              size="small"
              select={field.options !== undefined}
              value={value[field.name] ?? ''}
              onChange={(event) => onChange(field.name, event.target.value)}
              placeholder={field.options === undefined ? (field.placeholder ?? '') : undefined}
              sx={
                pakaiGrid
                  ? {
                      minWidth: 0,
                      // span hanya berlaku di breakpoint lg — di bawahnya
                      // semua field selebar kolom grid (1 penuh / 2 kolom).
                      gridColumn: { lg: `span ${span}` },
                    }
                  : { minWidth: field.minWidth ?? (field.options === undefined ? 220 : 170) }
              }
            >
            {/* Wajib array datar — Fragment membuat SelectInput MUI gagal
                meng-clone MenuItem (onChange tidak pernah terpicu). */}
            {field.options === undefined
              ? null
              : ['__semua', ...field.options].map((option) => (
                  <MenuItem key={option} value={option === '__semua' ? '' : option}>
                    {option === '__semua' ? 'Semua' : option}
                  </MenuItem>
                ))}
          </TextField>
          );
        })}

        <Box
          sx={
            pakaiGrid
              ? { display: 'flex', gap: '8px', gridColumn: { lg: 'span 2' }, minWidth: 0 }
              : { display: 'flex', gap: '8px', minWidth: 96 }
          }
        >
          <Button
            type="button"
            variant="outlined"
            color="inherit"
            onClick={onReset}
            startIcon={<span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>refresh</span>}
            sx={{
              borderColor: MODERN.border,
              color: MODERN.textMuted,
              flex: 1,
              minWidth: 0,
              px: '8px',
              '&:hover': { borderColor: MODERN.textMuted, background: MODERN.hover },
            }}
          >
            Reset
          </Button>
          {onApply ? (
            <Button
              type="button"
              variant="contained"
              disableElevation
              onClick={onApply}
              sx={{
                flex: 1,
                minWidth: 0,
                px: '8px',
                background: MODERN.primary,
                '&:hover': { background: MODERN.primaryDark },
              }}
            >
              Terapkan
            </Button>
          ) : null}
        </Box>

        {summary ? (
          <Box sx={pakaiGrid ? { gridColumn: '1 / -1', textAlign: 'right' } : { ml: 'auto', alignSelf: 'center' }}>
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              {summary}
            </Typography>
          </Box>
        ) : null}
      </Box>

      {aktif.length > 0 ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px',
            mt: '12px',
            pt: '12px',
            borderTop: `1px dashed ${MODERN.border}`,
          }}
        >
          <Typography component="span" sx={{ fontSize: '0.8125rem', fontWeight: 600, color: MODERN.text }}>
            Filter aktif: {aktif.length}
          </Typography>
          {aktif.map((field) => (
            <Chip
              key={field.name}
              label={`${field.label}: ${value[field.name]}`}
              size="small"
              variant="outlined"
              onDelete={() => onChange(field.name, '')}
              deleteIcon={
                <span
                  role="img"
                  aria-label={`Hapus filter ${field.label}`}
                  className="material-icons"
                  style={{ fontSize: 16 }}
                >
                  close
                </span>
              }
              sx={{
                borderRadius: `${MODERN_RADIUS.chip}px`,
                borderColor: MODERN.border,
                color: MODERN.textTable,
                background: MODERN.surfaceMuted,
              }}
            />
          ))}
        </Box>
      ) : null}
    </Box>
  );
}
