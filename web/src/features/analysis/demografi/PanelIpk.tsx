import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { terjemahLabel } from './labelTaksonomi';
import { Panel } from './komponenDemografi';
import type { DemografiIpk, KategoriIpk } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Panel IPK — bar vertikal 4 kategori + tabel rentang GPA (R33).
 *
 * Bentuknya mengikuti referensi desain: di kiri bar vertikal empat kategori
 * capaian (Sangat Baik → Kurang) dengan label persen & jumlah di atas tiap
 * batang; di kanan tabel ringkas (`Rentang GPA`, `Kategori`, `Persentase`,
 * `Jumlah Siswa`) dengan dot indikator warna.
 *
 * Kategori dihitung HANYA dari peserta yang punya IPK valid; peserta tanpa
 * IPK ditampilkan pada baris `Kosong / -` supaya total tabel = jumlah
 * peserta (bukan diam-diam menghilang).
 */
/** Warna & rentang per kategori — konstan, urutan tetap mengikuti referensi. */
const DEFINISI_KATEGORI: Record<KategoriIpk, { warna: string; rentang: string }> = {
  'Sangat Memuaskan': { warna: MODERN.success, rentang: '≥ 3.50' },
  Memuaskan: { warna: '#22C55E', rentang: '≥ 3.00 – 3.49' },
  Cukup: { warna: MODERN.warning, rentang: '≥ 2.50 – 2.99' },
  'Perlu Perhatian': { warna: MODERN.danger, rentang: '0 – 2.49' },
};

/** Urutan tampil kategori (referensi: Sangat Baik → Kurang). */
const URUTAN_KATEGORI: KategoriIpk[] = [
  'Sangat Memuaskan',
  'Memuaskan',
  'Cukup',
  'Perlu Perhatian',
];

/**
 * @param ipk    Agregat IPK dari server (sudah dedup per peserta).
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
  /** Kategori lengkap (selalu 4 baris, walau nilainya 0). */
  const kategori = useMemo(
    () =>
      URUTAN_KATEGORI.map((label) => {
        const item = ipk.kategori.find((k) => k.label === label);
        return {
          label,
          total: item?.total ?? 0,
          porsi: item?.porsi ?? 0,
          ...DEFINISI_KATEGORI[label],
        };
      }),
    [ipk.kategori],
  );

  const maks = Math.max(1, ...kategori.map((k) => k.total));

  return (
    <Panel
      judul={t('demografi.ipk.judul')}
      catatan={t('demografi.ipk.catatan', {
        total: format(ipk.total),
        rerata: ipk.rerata !== null ? ipk.rerata.toFixed(2) : '—',
      })}
      testId="panel-ipk"
    >
      {ipk.total === 0 && ipk.tanpaIpk === 0 ? (
        <Box sx={{ fontSize: 13, color: MODERN.textMuted }}>
          {t('demografi.ipk.takAdaData')}
        </Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1.15fr)' },
            gap: '20px',
            alignItems: 'end',
          }}
        >
          {/* ── Bar vertikal 4 kategori ─────────────────────────────────── */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '12px',
              height: 190,
              px: '4px',
            }}
          >
            {kategori.map((item) => {
              const tinggi = (item.total / maks) * 100;
              return (
                <Box
                  key={item.label}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                  title={`${terjemahLabel(item.label, t)} · ${item.total}`}
                >
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: MODERN.text,
                      fontVariantNumeric: 'tabular-nums',
                      textAlign: 'center',
                      lineHeight: 1.2,
                    }}
                  >
                    {item.porsi}%
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 11.5,
                      color: MODERN.textMuted,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {format(item.total)}
                  </Typography>
                  <Box
                    sx={{
                      width: '100%',
                      height: `${Math.max(2, tinggi)}%`,
                      borderRadius: `${MODERN_RADIUS.control}px ${MODERN_RADIUS.control}px 0 0`,
                      background: item.warna,
                      opacity: item.total === 0 ? 0.3 : 0.9,
                    }}
                  />
                  <Typography
                    sx={{
                      fontSize: 11.5,
                      color: MODERN.textMuted,
                      textAlign: 'center',
                      lineHeight: 1.15,
                      height: 28,
                      overflow: 'hidden',
                      wordBreak: 'break-word',
                      hyphens: 'auto',
                      width: '100%',
                    }}
                  >
                    {terjemahLabel(item.label, t)}
                  </Typography>
                </Box>
              );
            })}
          </Box>

          {/* ── Tabel rentang GPA ───────────────────────────────────────── */}
          <Box sx={{ minWidth: 0, overflowX: 'auto' }}>
            <Box
              component="table"
              sx={{
                width: '100%',
                borderCollapse: 'collapse',
                '& th': {
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: MODERN.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                  textAlign: 'left',
                  pb: '8px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                },
                '& td': {
                  fontSize: 12.5,
                  color: MODERN.text,
                  py: '7px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                  fontVariantNumeric: 'tabular-nums',
                },
                '& th:not(:first-of-type), & td:not(:first-of-type)': {
                  textAlign: 'right',
                },
              }}
            >
              <thead>
                <tr>
                  <th>{t('demografi.ipk.kolomRentang')}</th>
                  <th>{t('demografi.ipk.kolomKategori')}</th>
                  <th>{t('demografi.ipk.kolomPersen')}</th>
                  <th>{t('demografi.ipk.kolomJumlah')}</th>
                </tr>
              </thead>
              <tbody>
                {kategori.map((item) => (
                  <tr key={item.label}>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.rentang}</td>
                    <td style={{ textAlign: 'left' }}>
                      <Box
                        sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Box
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: item.warna,
                            flexShrink: 0,
                          }}
                        />
                        {terjemahLabel(item.label, t)}
                      </Box>
                    </td>
                    <td>{item.porsi}%</td>
                    <td>{format(item.total)}</td>
                  </tr>
                ))}
                {/* Peserta tanpa IPK — tetap tampil, jangan disembunyikan. */}
                <tr>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {t('demografi.ipk.rentangKosong')}
                  </td>
                  <td style={{ textAlign: 'left' }}>
                    <Box
                      sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Box
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: MODERN.border,
                          flexShrink: 0,
                        }}
                      />
                      {t('demografi.ipk.kategoriKosong')}
                    </Box>
                  </td>
                  <td>—</td>
                  <td>{format(ipk.tanpaIpk)}</td>
                </tr>
              </tbody>
            </Box>
          </Box>
        </Box>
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
