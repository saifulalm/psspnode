import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { MODERN } from '../../../theme/modernTokens';
import { Panel, ItemLegenda } from './komponenDemografi';
import type { SebaranItem, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Panel "Distribusi Jenjang Pendidikan" — donut + legend (referensi R25).
 *
 * Donut digambar dengan Recharts (`PieChart` + `Pie` innerRadius). Warna
 * tiap irisan diambil dari palet modern supaya konsisten dengan panel lain.
 *
 * @param judul   Judul panel.
 * @param catatan Kalimat satuan/caveat.
 * @param daftar  Baris sebaran jenjang.
 * @param kosong  Pesan saat data kosong.
 */
export function PanelJenjang({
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
  /** Filter aktif — untuk menandai legenda yang sedang menyaring. */
  filter?: FilterDemografi;
  /** Klik legenda → pasang/lepas filter jenjang. */
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | number | undefined) => void;
}) {
  /** Palet irisan — urutan stabil mengikuti urutan data. */
  const palet = useMemo(
    () => [MODERN.primary, MODERN.teal, MODERN.violet, MODERN.warning, MODERN.success, MODERN.info],
    [],
  );

  const data = useMemo(
    () => daftar.map((item) => ({ name: item.label, value: item.total, porsi: item.porsi })),
    [daftar],
  );

  const total = useMemo(() => data.reduce((acc, item) => acc + item.value, 0), [data]);

  return (
    <Panel judul={judul} catatan={catatan} testId="panel-jenjang">
      {data.length === 0 ? (
        <Box sx={{ fontSize: 13, color: MODERN.textMuted }}>{kosong}</Box>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Box sx={{ width: 148, height: 148, flexShrink: 0, position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={46}
                    outerRadius={70}
                    paddingAngle={1.5}
                    stroke={MODERN.surface}
                    strokeWidth={2}
                  >
                    {data.map((item, index) => (
                      <Cell
                        key={item.name}
                        fill={palet[index % palet.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => {
                      const angka = typeof value === 'number' ? value : Number(value ?? 0);
                      const porsi = data.find((d) => d.name === name)?.porsi ?? 0;
                      return [`${angka} (${porsi}%)`, name];
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={0}
                    content={() => null}
                  />
                </PieChart>
              </ResponsiveContainer>
              {/* Total di tengah donut */}
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  pointerEvents: 'none',
                }}
              >
                <Box sx={{ textAlign: 'center' }}>
                  <Typography
                    sx={{
                      fontSize: 20,
                      fontWeight: 700,
                      color: MODERN.text,
                      lineHeight: 1,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {format(total)}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: MODERN.textMuted }}>
                    {t('demografi.jenjang.total')}
                  </Typography>
                </Box>
              </Box>
            </Box>

            {/* Legend — persentase + jumlah, sesuai referensi */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0, flex: 1 }}>
              {data.map((item, index) => {
                const aktif = filter?.jenjang_pendidikan === item.name;
                return (
                  <ItemLegenda
                    key={item.name}
                    warna={palet[index % palet.length]}
                    label={item.name}
                    nilai={`${item.porsi}% · ${format(item.value)}`}
                    aktif={aktif}
                    onClick={
                      onSaring
                        ? () =>
                            onSaring(
                              'jenjang_pendidikan',
                              aktif ? undefined : item.name,
                            )
                        : undefined
                    }
                  />
                );
              })}
            </Box>
          </Box>
        </>
      )}
    </Panel>
  );
}
