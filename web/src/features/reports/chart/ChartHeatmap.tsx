import { useMemo } from 'react';
import { Box } from '@mui/material';
import { MODERN } from '../../../theme/modernTokens';
import type { HasilPivot } from '../reportData';
import { LegendaSkala } from './chartKit';

/**
 * Heatmap pivot — matriks nilai (baris × kolom).
 *
 * Render pakai CSS grid, BUKAN library chart: heatmap di sini hanya
 * kotak berwarna per sel, dan CSS jauh lebih ringan daripada canvas.
 *
 * Intensitas warna dihitung dari nilai sel yang ada. `null` (tak ada
 * baris) digambar sebagai sel kosong — bukan warna paling gelap.
 *
 * R30 — redesign:
 * - Legenda skala (gradien + angka min–maks) supaya arti warna jelas.
 * - Sel punya radius + hover supaya mudah dibaca.
 * - Baris & kolom pertama membeku saat scroll horizontal (sticky).
 *
 * @param hasil  Hasil pivot dari server.
 * @param format Pemformat angka.
 */
export function ChartHeatmap({
  hasil,
  format,
}: {
  hasil: HasilPivot;
  format: (nilai: number) => string;
}) {
  /** Nilai terbesar pada matriks — dipakai penskalaan warna. */
  const maks = useMemo(() => {
    let nilai = 0;
    for (const baris of hasil.baris) {
      for (const sel of baris.sel) {
        for (const angka of sel) {
          if (angka !== null && angka > nilai) nilai = angka;
        }
      }
    }
    return nilai;
  }, [hasil]);

  /** Nilai terkecil (bukan nol) — ujung bawah gradien. */
  const minimum = useMemo(() => {
    let nilai = Number.POSITIVE_INFINITY;
    for (const baris of hasil.baris) {
      for (const sel of baris.sel) {
        for (const angka of sel) {
          if (angka !== null && angka < nilai) nilai = angka;
        }
      }
    }
    return Number.isFinite(nilai) ? nilai : 0;
  }, [hasil]);

  /** Warna sel berdasarkan nilai — gradasi dari lembut ke pekat. */
  const warnaSel = (nilai: number | null): string => {
    if (nilai === null) return MODERN.surfaceMuted;
    if (!maks) return `${MODERN.primary}22`;
    const rasio = Math.max(0, Math.min(1, nilai / maks));
    // Alpha 0.18 → 0.92 mengikuti rasio nilai terhadap maksimum.
    return `${MODERN.primary}${Math.round(18 + rasio * 207).toString(16).padStart(2, '0')}`;
  };

  const labelKolom = hasil.kolom[0]?.nilai ?? [];

  if (hasil.baris.length === 0) return null;

  return (
    <Box>
      <Box sx={{ overflowX: 'auto' }}>
        <Box
          component="table"
          sx={{
            borderCollapse: 'separate',
            borderSpacing: '3px',
            fontSize: 12,
            width: '100%',
            minWidth: 420,
          }}
        >
          <Box component="thead">
            <Box component="tr">
              <Box
                component="th"
                sx={{
                  textAlign: 'left',
                  fontWeight: 600,
                  color: MODERN.textMuted,
                  p: '4px 8px',
                  whiteSpace: 'nowrap',
                  position: 'sticky',
                  left: 0,
                  background: MODERN.surface,
                  zIndex: 1,
                }}
              >
                {hasil.kolom[0]?.label ?? ''}
              </Box>
              {labelKolom.map((label) => (
                <Box
                  key={label}
                  component="th"
                  sx={{
                    fontWeight: 600,
                    color: MODERN.textMuted,
                    p: '4px 8px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </Box>
              ))}
            </Box>
          </Box>
          <Box component="tbody">
            {hasil.baris.map((baris) => (
              <Box component="tr" key={baris.nilai.join(' / ')}>
                <Box
                  component="th"
                  scope="row"
                  sx={{
                    textAlign: 'left',
                    fontWeight: 500,
                    color: MODERN.text,
                    p: '4px 8px',
                    whiteSpace: 'nowrap',
                    position: 'sticky',
                    left: 0,
                    background: MODERN.surface,
                    zIndex: 1,
                  }}
                >
                  {baris.nilai.join(' / ')}
                </Box>
                {(baris.sel[0] ?? []).map((nilai, index) => (
                  <Box
                    component="td"
                    key={`${baris.nilai.join('/')}-${index}`}
                    title={
                      nilai === null
                        ? undefined
                        : `${baris.nilai.join(' / ')} · ${labelKolom[index] ?? ''}: ${format(nilai)}`
                    }
                    sx={{
                      p: '4px',
                      textAlign: 'center',
                      borderRadius: '6px',
                      background: warnaSel(nilai),
                      color:
                        nilai !== null && maks && nilai / maks > 0.55
                          ? '#fff'
                          : MODERN.text,
                      fontVariantNumeric: 'tabular-nums',
                      minWidth: 68,
                      transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
                      '&:hover': { transform: 'scale(1.06)' },
                    }}
                  >
                    {nilai === null ? '—' : format(nilai)}
                  </Box>
                ))}
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      <Box sx={{ mt: '10px', display: 'flex', justifyContent: 'flex-end' }}>
        <LegendaSkala
          minimum={minimum}
          maximum={maks}
          warna={warnaSel}
          label={hasil.metrik[0]?.label ?? ''}
          format={format}
        />
      </Box>
    </Box>
  );
}
