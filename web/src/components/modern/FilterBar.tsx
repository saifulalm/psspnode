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
  /** Konten ringkasan di sisi kanan (mis. "Menampilkan 1–10 dari 97"). */
  summary?: ReactNode;
}

/**
 * Toolbar filter modern.
 *
 * @param props Props FilterBar.
 */
export function FilterBar({ fields, value, onChange, onReset, summary }: FilterBarProps) {
  const aktif = fields.filter((field) => (value[field.name] ?? '').trim() !== '');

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
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: '12px',
        }}
      >
        {fields.map((field) => (
          <TextField
            key={field.name}
            label={field.label}
            size="small"
            select={field.options !== undefined}
            value={value[field.name] ?? ''}
            onChange={(event) => onChange(field.name, event.target.value)}
            placeholder={field.options === undefined ? (field.placeholder ?? '') : undefined}
            sx={{ minWidth: field.minWidth ?? (field.options === undefined ? 220 : 170) }}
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
        ))}

        <Button
          type="button"
          variant="outlined"
          color="inherit"
          onClick={onReset}
          startIcon={<span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>refresh</span>}
          sx={{
            borderColor: MODERN.border,
            color: MODERN.textMuted,
            minWidth: 96,
            '&:hover': { borderColor: MODERN.textMuted, background: MODERN.hover },
          }}
        >
          Reset
        </Button>

        {summary ? (
          <Box sx={{ ml: 'auto', alignSelf: 'center' }}>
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
