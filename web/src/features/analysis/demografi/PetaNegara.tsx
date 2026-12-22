import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { ComposableMap, Geographies, Geography } from 'react-simple-maps';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { PETA_MAP_RAMP } from '../../../theme/petaTenang';
import { Panel, ItemLegenda } from './komponenDemografi';
import type { SebaranNegara, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';
/**
 * Peta dunia — choropleth negara tujuan studi.
 *
 * GeoJSON `world-50m.json` (TopoJSON) memuat 241 negara. Server sudah
 * mengirim nama GeoJSON tiap negara (`namaGeo`), jadi client tak perlu
 * kamus alias sendiri — kalau nama tak punya pasangan, `namaGeo` null dan
 * negara itu dihitung di KPI tapi tak ter-highlight di peta.
 *
 * @param daftar  Sebaran negara dari server.
 * @param t       Fungsi terjemah.
 * @param format  Pemformat angka.
 */
export function PetaNegara({
  daftar,
  t,
  format,
  filter,
  onSaring,
}: {
  daftar: SebaranNegara[];
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
  filter?: FilterDemografi;
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | undefined) => void;
}) {
  /** Peta nama GeoJSON → jumlah peserta. */
  const jumlahPerGeo = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of daftar) {
      if (!item.namaGeo) continue;
      map.set(item.namaGeo, item.total);
    }
    return map;
  }, [daftar]);

  const totalNegara = useMemo(
    () => daftar.reduce((acc, item) => acc + item.total, 0),
    [daftar],
  );

  /** Normalisasi nilai ke 0..1 untuk memilih warna rampa. */
  const rasio = (nilai: number): number => {
    if (totalNegara <= 0) return 0;
    return Math.min(1, nilai / totalNegara);
  };

  /** Warna untuk satu negara berdasarkan jumlah peserta. */
  const warnaNegara = (namaGeo: string | undefined): string => {
    const nilai = namaGeo ? jumlahPerGeo.get(namaGeo) : undefined;
    if (!nilai) return PETA_MAP_RAMP[0];
    const idx = Math.min(
      PETA_MAP_RAMP.length - 1,
      1 + Math.floor(rasio(nilai) * 3.999),
    );
    return PETA_MAP_RAMP[idx];
  };

  // Legenda: 5 negara teratas + catatan negara tanpa pasangan GeoJSON.
  const teratas = daftar.slice(0, 5);
  const tanpaGeo = daftar.filter((item) => !item.namaGeo);

  return (
    <Panel
      judul={t('demografi.petaNegara.judul')}
      catatan={t('demografi.petaNegara.catatan', {
        total: format(totalNegara),
      })}
      testId="peta-negara"
    >
      <Box
        sx={{
          background: MODERN.surfaceMuted,
          borderRadius: `${MODERN_RADIUS.control}px`,
          overflow: 'hidden',
          border: `1px solid ${MODERN.border}`,
        }}
      >
        <ComposableMap
          projectionConfig={{ scale: 150 }}
          projection="geoEqualEarth"
          width={800}
          height={380}
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          <Geographies geography="/geo/world-50m.json">
            {({ geographies }) =>
              geographies.map((geo) => (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  fill={warnaNegara(geo.properties?.name as string | undefined)}
                  stroke={MODERN.surface}
                  strokeWidth={0.4}
                  tabIndex={-1}
                  style={{ outline: 'none' }}
                />
              ))
            }
          </Geographies>
        </ComposableMap>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {teratas.map((item) => {
          const aktif = filter?.negara === item.nama;
          return (
            <ItemLegenda
              key={item.nama}
              warna={warnaNegara(item.namaGeo ?? undefined)}
              label={item.nama}
              nilai={`${format(item.total)} · ${item.porsi}%`}
              aktif={aktif}
              onClick={
                onSaring
                  ? () => onSaring('negara', aktif ? undefined : item.nama)
                  : undefined
              }
            />
          );
        })}
      </Box>

      {tanpaGeo.length > 0 ? (
        <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
          {t('demografi.petaNegara.tanpaGeo', {
            jumlah: format(tanpaGeo.length),
            nama: tanpaGeo.map((item) => item.nama).join(', '),
          })}
        </Typography>
      ) : null}
    </Panel>
  );
}
