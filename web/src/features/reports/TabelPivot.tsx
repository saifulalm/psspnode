import { Box, Typography } from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { MODERN } from '../../theme/modernTokens';
import type { HasilPivot } from './reportData';

/**
 * Tabel pivot — matriks hasil server.
 *
 * Menampilkan `sel[0][j]` (metrik utama per kolom) dan `metrik[i]` (metrik
 * tambahan per baris). Sel `null` berarti "tak ada baris" — ditampilkan
 * sebagai "—", bukan 0.
 *
 * @param hasil   Hasil pivot dari server.
 * @param format  Pemformat angka.
 * @param labelDimensi Label dimensi baris pertama.
 * @param labelMetrik  Label metrik utama.
 */
export function TabelPivot({
  hasil,
  format,
  labelDimensi,
  labelMetrik,
}: {
  hasil: HasilPivot;
  format: (nilai: number) => string;
  labelDimensi: string;
  labelMetrik: string;
}) {
  const { t } = useI18n();
  const labelKolom = hasil.kolom[0]?.nilai ?? [];
  const adaKolom = labelKolom.length > 0;

  /** Metrik tambahan (index ≥ 1) yang punya header. */
  const metrikTambahan = hasil.metrik.slice(1);

  if (hasil.baris.length === 0) return null;

  return (
    <Box sx={{ overflow: 'auto', maxHeight: '460px' }}>
      <Box
        component="table"
        sx={{
          borderCollapse: 'separate',
          borderSpacing: 0,
          fontSize: 12.5,
          width: '100%',
          minWidth: 480,
          '& thead th': {
            position: 'sticky',
            top: 0,
            zIndex: 1,
            backgroundColor: MODERN.surface,
          },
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
                p: '8px 10px',
                borderBottom: `1px solid ${MODERN.rowDivider}`,
                whiteSpace: 'nowrap',
              }}
            >
              {labelDimensi}
            </Box>
            {adaKolom
              ? labelKolom.map((kolom) => (
                  <Box
                    key={kolom}
                    component="th"
                    sx={{
                      fontWeight: 600,
                      color: MODERN.textMuted,
                      p: '8px 10px',
                      borderBottom: `1px solid ${MODERN.rowDivider}`,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {kolom}
                  </Box>
                ))
              : (
                  <Box
                    component="th"
                    sx={{
                      fontWeight: 600,
                      color: MODERN.textMuted,
                      p: '8px 10px',
                      borderBottom: `1px solid ${MODERN.rowDivider}`,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {labelMetrik}
                  </Box>
                )}
            {adaKolom ? (
              <Box
                component="th"
                sx={{
                  fontWeight: 600,
                  color: MODERN.text,
                  p: '8px 10px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                  whiteSpace: 'nowrap',
                  textAlign: 'right',
                }}
              >
                {t('laporan.hasil.total')}
              </Box>
            ) : null}
            {metrikTambahan.map((metrik) => (
              <Box
                key={metrik.field}
                component="th"
                sx={{
                  fontWeight: 600,
                  color: MODERN.textMuted,
                  p: '8px 10px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {metrik.label}
              </Box>
            ))}
          </Box>
        </Box>

        <Box component="tbody">
          {hasil.baris.map((baris) => (
            <Box
              component="tr"
              key={baris.nilai.join(' / ')}
              sx={{ '&:hover': { background: MODERN.surfaceMuted } }}
            >
              <Box
                component="th"
                scope="row"
                sx={{
                  textAlign: 'left',
                  fontWeight: 500,
                  color: MODERN.text,
                  p: '8px 10px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                  whiteSpace: 'nowrap',
                }}
              >
                {baris.nilai.join(' / ')}
              </Box>
              {(adaKolom ? baris.sel[0] ?? [] : [baris.sel[0]?.[0] ?? null]).map(
                (nilai, index) => (
                  <Box
                    component="td"
                    key={`${baris.nilai.join('/')}-${index}`}
                    sx={{
                      p: '8px 10px',
                      borderBottom: `1px solid ${MODERN.rowDivider}`,
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                      color: nilai === null ? MODERN.textMuted : MODERN.text,
                    }}
                  >
                    {nilai === null ? '—' : format(nilai)}
                  </Box>
                ),
              )}
              {adaKolom ? (
                <Box
                  component="td"
                  sx={{
                    p: '8px 10px',
                    borderBottom: `1px solid ${MODERN.rowDivider}`,
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                    fontWeight: 600,
                  }}
                >
                  {baris.metrik[0] == null ? '—' : format(baris.metrik[0])}
                </Box>
              ) : null}
              {metrikTambahan.map((metrik, index) => {
                const nilai = baris.metrik[index + 1];
                return (
                  <Box
                    component="td"
                    key={`tambahan-${metrik.field}`}
                    sx={{
                      p: '8px 10px',
                      borderBottom: `1px solid ${MODERN.rowDivider}`,
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                      color: nilai === null ? MODERN.textMuted : MODERN.text,
                    }}
                  >
                    {nilai === null ? '—' : format(nilai)}
                  </Box>
                );
              })}
            </Box>
          ))}
        </Box>
      </Box>

      {hasil.meta.terpotong ? (
        <Typography sx={{ mt: '8px', fontSize: 12, color: MODERN.textMuted }}>
          {`${hasil.meta.barisTersaring} baris — ditampilkan sebagian.`}
        </Typography>
      ) : null}
    </Box>
  );
}
