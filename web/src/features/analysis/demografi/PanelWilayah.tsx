import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { Panel } from './komponenDemografi';
import type { SebaranItem, SebaranKabkota, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Panel "Asal Siswa per Provinsi & Kabupaten/Kota".
 *
 * Referensi: horizontal bar chart sebaran provinsi di kiri + daftar ranking
 * Top 5 kabupaten/kota di kanan.
 *
 * @param judul     Judul panel.
 * @param catatan   Kalimat satuan/caveat.
 * @param provinsi  Sebaran per provinsi.
 * @param kabkota   Sebaran kab/kota (untuk ranking).
 * @param kosong    Pesan saat data kosong.
 */
export function PanelWilayah({
  judul,
  catatan,
  provinsi,
  kabkota,
  kosong,
  t,
  filter,
  onSaring,
}: {
  judul: string;
  catatan?: string;
  provinsi: SebaranItem[];
  kabkota: SebaranKabkota[];
  kosong: string;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  filter?: FilterDemografi;
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | undefined) => void;
}) {
  // Bar chart horizontal: seluruh provinsi, tinggi proporsional jumlah.
  const dataProvinsi = useMemo(
    () => provinsi.map((item) => ({ nama: item.label, jumlah: item.total, porsi: item.porsi })),
    [provinsi],
  );

  // Ranking Top 5 kab/kota.
  const topKabkota = useMemo(() => kabkota.slice(0, 5), [kabkota]);

  return (
    <Panel judul={judul} catatan={catatan} testId="panel-provinsi">
      {dataProvinsi.length === 0 ? (
        <Box sx={{ fontSize: 13, color: MODERN.textMuted }}>{kosong}</Box>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.6fr) minmax(0, 1fr)' },
            gap: '16px',
          }}
        >
          {/* Bar horizontal per provinsi */}
          <Box sx={{ minWidth: 0, height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dataProvinsi}
                layout="vertical"
                margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
                onClick={(state) => {
                  // Klik batang → saring provinsi (drill-down). Klik ulang lepas.
                  if (!onSaring) return;
                  const aktif = (state as { activePayload?: Array<{ payload?: { nama?: string } }> })
                    ?.activePayload?.[0]?.payload?.nama;
                  if (!aktif) return;
                  onSaring('provinsi', filter?.provinsi === aktif ? undefined : aktif);
                }}
                style={{ cursor: onSaring ? 'pointer' : 'default' }}
              >
                <CartesianGrid
                  stroke={MODERN.rowDivider}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: MODERN.textMuted }}
                  stroke={MODERN.border}
                />
                <YAxis
                  type="category"
                  dataKey="nama"
                  width={110}
                  tick={{ fontSize: 12.5, fill: MODERN.text }}
                  stroke={MODERN.border}
                />
                <Tooltip
                  formatter={(value, _name, item) => {
                    const angka = typeof value === 'number' ? value : Number(value ?? 0);
                    const payload = item?.payload as { porsi?: number } | undefined;
                    return [`${angka} (${payload?.porsi ?? 0}%)`, ''];
                  }}
                  cursor={{ fill: MODERN.hover }}
                />
                <Bar
                  dataKey="jumlah"
                  fill={MODERN.warning}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </Box>

          {/* Ranking Top 5 kab/kota */}
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: 12.5,
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: MODERN.textMuted,
                mb: '8px',
              }}
            >
              {t('demografi.provinsi.topKabkota')}
            </Typography>
            {topKabkota.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>
                {kosong}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {topKabkota.map((item, index) => {
                  const aktif = filter?.kabkota === item.nama;
                  return (
                    <Box
                      key={item.nama}
                      component={onSaring ? 'button' : 'div'}
                      type={onSaring ? 'button' : undefined}
                      onClick={
                        onSaring
                          ? () => onSaring('kabkota', aktif ? undefined : item.nama)
                          : undefined
                      }
                      aria-pressed={onSaring ? aktif : undefined}
                      sx={{
                        all: onSaring ? 'unset' : undefined,
                        display: 'grid',
                        gridTemplateColumns: '20px minmax(0, 1fr) auto',
                        alignItems: 'center',
                        gap: '8px',
                        width: '100%',
                        cursor: onSaring ? 'pointer' : 'default',
                        borderRadius: `${MODERN_RADIUS.control}px`,
                        px: onSaring ? '6px' : 0,
                        py: onSaring ? '4px' : 0,
                        transition: 'background-color 140ms ease',
                        '&:hover': onSaring ? { bgcolor: MODERN.hover } : undefined,
                        ...(aktif ? { bgcolor: MODERN.primaryLight } : {}),
                      }}
                    >
                    <Box
                      sx={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: MODERN.primaryLight,
                        color: MODERN.primary,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 12.5,
                        fontWeight: 700,
                      }}
                    >
                      {index + 1}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: 13,
                          color: MODERN.text,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={`${item.nama} — ${item.provinsi}`}
                      >
                        {item.nama}
                      </Typography>
                      <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
                        {item.provinsi}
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
                      {item.total}
                    </Typography>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </Panel>
  );
}
