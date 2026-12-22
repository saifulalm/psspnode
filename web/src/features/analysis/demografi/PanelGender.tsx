import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { Panel } from './komponenDemografi';
import { terjemahLabel } from './labelTaksonomi';
import type { SebaranItem, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Petakan label gender server ke nilai filter yang dikenali backend.
 *
 * Server mengirim label Indonesia ("Pria"/"Wanita"/"Belum Terdata"); filter
 * hanya menerima `Pria`/`Wanita`. Label lain → undefined (tak bisa disaring).
 */
function genderDariLabel(label: string): 'Pria' | 'Wanita' | undefined {
  const l = label.toLowerCase();
  if (l.includes('wanita') || l.includes('female') || l.includes('perempuan')) return 'Wanita';
  if (l.includes('pria') || l.includes('male') || l.includes('laki')) return 'Pria';
  return undefined;
}

/**
 * Panel "Distribusi Jenis Kelamin" — semi-circle (arc) + progress bar.
 *
 * Arc digambar sendiri (SVG path) supaya tak perlu library chart tambahan
 * untuk satu busur, dan supaya ujungnya bisa berupa setengah lingkaran
 * persis seperti referensi.
 *
 * @param judul   Judul panel.
 * @param catatan Kalimat satuan/caveat.
 * @param daftar  Baris sebaran gender (Pria / Witness).
 * @param kosong  Pesan saat data kosong.
 */
export function PanelGender({
  judul,
  catatan,
  daftar,
  kosong,
  t,
  format,
  filter,
  onSaring,
}: {
  judul: string;
  catatan?: string;
  daftar: SebaranItem[];
  kosong: string;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
  filter?: FilterDemografi;
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | undefined) => void;
}) {
  const total = useMemo(() => daftar.reduce((acc, item) => acc + item.total, 0), [daftar]);

  // Warna per gender — referensi §F.2: Wanita UNGU, Pria BIRU,
  // Belum Terdata abu-abu muda. Dikenali dari kata kunci supaya tetap benar
  // di mode bahasa apa pun (server mengirim label Indonesia).
  const warnaUntuk = (label: string): string => {
    const l = label.toLowerCase();
    if (l.includes('wanita') || l.includes('female') || l.includes('perempuan')) return MODERN.violet;
    if (l.includes('pria') || l.includes('male') || l.includes('laki')) return MODERN.primary;
    return MODERN.textMuted;
  };

  // Geometri busur setengah: pusat (100, 100), radius 80, dari 180° ke 360°.
  const R = 80;

  return (
    <Panel judul={judul} catatan={catatan} testId="panel-gender">
      {daftar.length === 0 || total === 0 ? (
        <Box sx={{ fontSize: 13, color: MODERN.textMuted }}>{kosong}</Box>
      ) : (
        <>
          {/* Busur semi-lingkaran */}
          <Box sx={{ position: 'relative', width: 200, height: 112, mx: 'auto' }}>
            <svg width="200" height="112" viewBox="0 0 200 112" role="img">
              {/* Latar busur */}
              <path
                d={`M 20 100 A ${R} ${R} 0 0 1 180 100`}
                fill="none"
                stroke={MODERN.surfaceMuted}
                strokeWidth={20}
                strokeLinecap="round"
              />
              {/* Segmen per kategori — panjang busur proporsional porsi */}
              {(() => {
                let sudutKumulatif = 0;
                return daftar.map((item) => {
                  const frac = item.total / total;
                  const offset = sudutKumulatif;
                  sudutKumulatif += frac;
                  const x1 = 100 + R * Math.cos(Math.PI - offset * Math.PI);
                  const y1 = 100 + R * Math.sin(Math.PI - offset * Math.PI);
                  const x2 =
                    100 + R * Math.cos(Math.PI - sudutKumulatif * Math.PI);
                  const y2 =
                    100 + R * Math.sin(Math.PI - sudutKumulatif * Math.PI);
                  const besar = sudutKumulatif * Math.PI - offset * Math.PI > Math.PI ? 1 : 0;
                  return (
                    <path
                      key={item.label}
                      d={`M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${besar} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`}
                      fill="none"
                      stroke={warnaUntuk(item.label)}
                      strokeWidth={20}
                      strokeLinecap="butt"
                    />
                  );
                });
              })()}
            </svg>
            {/* Total di bawah busur */}
            <Box
              sx={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                textAlign: 'center',
              }}
            >
              <Typography
                sx={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: MODERN.text,
                  lineHeight: 1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {format(total)}
              </Typography>
              <Typography sx={{ fontSize: 12, color: MODERN.textMuted }}>
                {t('demografi.gender.total')}
              </Typography>
            </Box>
          </Box>

          {/* Bar per kategori + progress bar kecil */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {daftar.map((item) => {
              // Gender difilter memakai nilai yang sudah dinormalisasi server.
              const gender = genderDariLabel(item.label);
              const aktif = Boolean(gender) && filter?.gender === gender;
              return (
                <Box
                  key={item.label}
                  component={onSaring ? 'button' : 'div'}
                  type={onSaring ? 'button' : undefined}
                  onClick={
                    onSaring && gender
                      ? () => onSaring('gender', aktif ? undefined : gender)
                      : undefined
                  }
                  aria-pressed={onSaring ? aktif : undefined}
                  sx={{
                    all: onSaring ? 'unset' : undefined,
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    cursor: onSaring && gender ? 'pointer' : 'default',
                    borderRadius: `${MODERN_RADIUS.control}px`,
                    px: onSaring ? '6px' : 0,
                    py: onSaring ? '6px' : 0,
                    transition: 'background-color 140ms ease',
                    '&:hover': onSaring && gender ? { bgcolor: MODERN.hover } : undefined,
                    ...(aktif ? { bgcolor: MODERN.primaryLight } : {}),
                  }}
                >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: warnaUntuk(item.label),
                      }}
                    />
                    <Typography sx={{ fontSize: 13, color: MODERN.text }}>
                      {terjemahLabel(item.label, t)}
                    </Typography>
                  </Box>
                  <Typography
                    sx={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: MODERN.text,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.porsi}% · {format(item.total)}
                  </Typography>
                </Box>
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
                      background: warnaUntuk(item.label),
                    }}
                  />
                </Box>
                </Box>
              );
            })}
          </Box>
        </>
      )}
    </Panel>
  );
}
