import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { Panel } from './komponenDemografi';
import { terjemahLabel } from './labelTaksonomi';
import type { DemografiKeberlanjutan } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Panel keberlanjutan — 5 kategori + kelulusan tepat waktu.
 *
 * KATEGORI "Perpanjangan/Evaluasi" sengaja tetap ditampilkan walau
 * jumlahnya 0 di data sekarang. Kalau disembunyikan, user mengira
 * kategorinya tak pernah ada — padahal ini kategori yang paling relevan
 * untuk monitoring primeiras (dibiayai lanjut atau dievaluasi).
 *
 * @param keberlanjutan Agregat keberlanjutan dari server.
 * @param t              Fungsi terjemah.
 * @param format         Pemformat angka.
 */
export function PanelKeberlanjutan({
  keberlanjutan,
  t,
  format,
}: {
  keberlanjutan: DemografiKeberlanjutan;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
}) {
  const warnaKategori: Record<string, string> = {
    'Cuti/Penangguhan': MODERN.danger,
    'Perpanjangan/Evaluasi': MODERN.warning,
    'Wisuda/Lulus': MODERN.success,
    'Aktif Studi': MODERN.primary,
    'Belum Terdata': MODERN.textMuted,
  };

  const tw = keberlanjutan.tepatWaktu;
  const totalTw = tw.ya + tw.tidak;

  return (
    <Panel
      judul={t('demografi.keberlanjutan.judul')}
      catatan={t('demografi.keberlanjutan.catatan', {
        total: format(keberlanjutan.total),
      })}
      testId="panel-keberlanjutan"
    >
      {/* 5 kategori — gaya progress bar referensi §G.2: dot warna + track +
          persen | jumlah di kanan. */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {keberlanjutan.kategori.map((item) => (
          <Box key={item.label}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                mb: '6px',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <Box
                  sx={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    flexShrink: 0,
                    background: warnaKategori[item.label] ?? MODERN.primary,
                    opacity: item.total === 0 ? 0.35 : 1,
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
                  whiteSpace: 'nowrap',
                }}
              >
                {item.porsi}% · {t('demografi.statusSiswa.siswa', { jumlah: format(item.total) })}
              </Typography>
            </Box>
            <Box
              sx={{
                height: 8,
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
                  opacity: item.total === 0 ? 0.3 : 1,
                }}
              />
            </Box>
          </Box>
        ))}
      </Box>

      {/* Kelulusan tepat waktu */}
      <Box
        sx={{
          pt: '16px',
          borderTop: `1px solid ${MODERN.rowDivider}`,
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: MODERN.text }}>
            {t('demografi.tepatWaktu.judul')}
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: MODERN.textMuted,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {t('demografi.tepatWaktu.persen', { persen: tw.persen })}
          </Typography>
        </Box>

        {/* Bar proporsi Ya / Tidak / Belum */}
        <Box
          sx={{
            display: 'flex',
            height: 10,
            borderRadius: '999px',
            overflow: 'hidden',
            background: MODERN.surfaceMuted,
          }}
        >
          {totalTw > 0 ? (
            <>
              <Box
                sx={{
                  width: `${(tw.ya / totalTw) * 100}%`,
                  background: MODERN.success,
                }}
              />
              <Box
                sx={{
                  width: `${(tw.tidak / totalTw) * 100}%`,
                  background: MODERN.danger,
                }}
              />
            </>
          ) : null}
        </Box>

        <Box sx={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <ItemMini label={t('demografi.tepatWaktu.ya')} nilai={tw.ya} warna={MODERN.success} />
          <ItemMini
            label={t('demografi.tepatWaktu.tidak')}
            nilai={tw.tidak}
            warna={MODERN.danger}
          />
          <ItemMini
            label={t('demografi.tepatWaktu.belum')}
            nilai={tw.belum}
            warna={MODERN.textMuted}
          />
        </Box>

        <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
          {t('demografi.tepatWaktu.catatan')}
        </Typography>
      </Box>
    </Panel>
  );
}

/** Statistik kecil (warna + label + angka). */
function ItemMini({
  label,
  nilai,
  warna,
}: {
  label: string;
  nilai: number;
  warna: string;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <Box
        sx={{
          width: 8,
          height: 8,
          borderRadius: '2px',
          background: warna,
          flexShrink: 0,
        }}
      />
      <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>{label}</Typography>
      <Typography
        sx={{
          fontSize: 13,
          fontWeight: 600,
          color: MODERN.text,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {nilai}
      </Typography>
    </Box>
  );
}

/** Radius chip — dipakai bersama panel lain. */
export const CHIP_RADIUS = MODERN_RADIUS.chip;
