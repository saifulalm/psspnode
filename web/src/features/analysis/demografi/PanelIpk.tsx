import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { terjemahLabel } from './labelTaksonomi';
import { Panel, ItemLegenda } from './komponenDemografi';
import type { DemografiIpk, KategoriIpk } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Panel IPK — histogram 8 bin + kurva bell + 4 kategori.
 *
 * Kurva bell dihitung dari rerata & simpangan baku (server), dipakai untuk
 * membandingkan sebaran aktual terhadap sebaran normal — supaya user
 * melihat apakah data IPK cenderung bias ke atas/bawah, bukan cuma bar.
 *
 * @param ipk    Agregat IPK dari server.
 * @param t      Fungsi terjemah.
 * @param format Pemformat angka.
 */
export function PanelIpk({
  ipk,
  t,
  format,
}: {
  ipk: DemografiIpk;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
}) {
  const maksBin = Math.max(1, ...ipk.histogram.map((bin) => bin.total));

  /** Kurva bell normal untuk bin ke-i (0..1 relatif terhadap puncak). */
  const kurva = (batas: number): number => {
    if (!ipk.rerata || !ipk.simpangan) return 0;
    const z = (batas - ipk.rerata) / ipk.simpangan;
    return Math.exp(-0.5 * z * z);
  };

  const warnaKategori: Record<string, string> = {
    'Sangat Memuaskan': MODERN.success,
    Memuaskan: MODERN.primary,
    Cukup: MODERN.warning,
    'Perlu Perhatian': MODERN.danger,
  };

  return (
    <Panel
      judul={t('demografi.ipk.judul')}
      catatan={t('demografi.ipk.catatan', {
        total: format(ipk.total),
        rerata: ipk.rerata !== null ? ipk.rerata.toFixed(2) : '—',
      })}
      testId="panel-ipk"
    >
      {ipk.total === 0 ? (
        <Box sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
          {t('demografi.ipk.takAdaData')}
        </Box>
      ) : (
        <>
          {/* Histogram + kurva bell */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '6px',
              height: 120,
              position: 'relative',
            }}
          >
            {ipk.histogram.map((bin) => {
              const tinggi = (bin.total / maksBin) * 100;
              const kurvaPct = kurva((bin.min + bin.maks) / 2) * 100;
              return (
                <Box
                  key={bin.batas}
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    height: '100%',
                    minWidth: 0,
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: 10,
                      color: MODERN.textMuted,
                      fontVariantNumeric: 'tabular-nums',
                      mb: '2px',
                    }}
                  >
                    {bin.total || ''}
                  </Typography>
                  {/* Kurva bell sebagai garis penanda di atas bar */}
                  <Box
                    sx={{
                      width: '100%',
                      height: `${Math.max(0, Math.min(100, kurvaPct))}%`,
                      borderTop: `2px dashed ${MODERN.violet}`,
                      opacity: 0.6,
                      mb: '2px',
                    }}
                  />
                  <Box
                    sx={{
                      width: '100%',
                      height: `${Math.max(2, tinggi)}%`,
                      borderRadius: `${MODERN_RADIUS.control}px ${MODERN_RADIUS.control}px 0 0`,
                      background: MODERN.primary,
                      opacity: 0.85,
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: 9.5,
                      color: MODERN.textMuted,
                      mt: '4px',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {bin.batas}
                  </Typography>
                </Box>
              );
            })}
          </Box>

          <Box
            sx={{
              display: 'flex',
              gap: '16px',
              flexWrap: 'wrap',
              alignItems: 'center',
              pt: '8px',
              borderTop: `1px solid ${MODERN.rowDivider}`,
            }}
          >
            <ItemLegenda
              warna={MODERN.primary}
              label={t('demografi.ipk.histogram')}
            />
            <ItemLegenda
              warna={MODERN.violet}
              label={t('demografi.ipk.kurvaNormal')}
            />
          </Box>

          {/* Kategori 4 tingkat */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {ipk.kategori.map((item) => (
              <Box
                key={item.label}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 56px',
                  gap: '12px',
                  alignItems: 'center',
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 12.5, color: MODERN.text }}>
                    {terjemahLabel(item.label, t)}
                  </Typography>
                  <Box
                    sx={{
                      mt: '4px',
                      height: 6,
                      borderRadius: '999px',
                      background: MODERN.surfaceMuted,
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        width: `${Math.max(2, Math.min(100, item.porsi))}%`,
                        height: '100%',
                        borderRadius: '999px',
                        background: warnaKategori[item.label] ?? MODERN.primary,
                      }}
                    />
                  </Box>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography
                    sx={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: MODERN.text,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {format(item.total)}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 11,
                      color: MODERN.textMuted,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.porsi}%
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </>
      )}
    </Panel>
  );
}

/** Daftar kategori IPK — dipakai legenda dan dokumentasi. */
export const KATEGORI_IPK: KategoriIpk[] = [
  'Sangat Memuaskan',
  'Memuaskan',
  'Cukup',
  'Perlu Perhatian',
];
