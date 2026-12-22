import { useEffect, useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
} from 'react-simple-maps';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { PETA_MAP_RAMP } from '../../../theme/petaTenang';
import { Panel, ItemLegenda } from './komponenDemografi';
import { cariTitikKabkota, radiusBubble, type TitikKabkota } from './kabupatenTitik';
import { perbaikiFitur } from './geoPerbaikan';
import type { FeatureCollection } from 'geojson';
import type { SebaranKabkota, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Peta Indonesia — bubble konsentrasi kab/kota.
 *
 * Dibanding peta polygon kabupaten (518 fitur desa/kelurahan, 1,1 MB),
 * peta ini memakai BUBBLE di atas outline provinsi — sesuai referensi
 * ("titik/bubble konsentrasi") dan memakai asset yang sudah ada di repo.
 *
 * Titik bubble berasal dari `kabupaten-titik.json` (507 titik, centroid
 * geometri `WADMKK`). Resolver nama memakai aturan berurutan; kab/kota
 * tanpa pasangan tetap tampil di ranking list, tanpa bubble.
 *
 * @param daftar  Sebaran kab/kota dari server.
 * @param t       Fungsi terjemah.
 * @param format  Pemformat angka.
 */
export function PetaKabkota({
  daftar,
  t,
  format,
  filter,
  onSaring,
}: {
  daftar: SebaranKabkota[];
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
  filter?: FilterDemografi;
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | undefined) => void;
}) {
  const [asset, setAsset] = useState<TitikKabkota[]>([]);
  /**
   * GeoJSON outline province.
   *
   * Dimuat lewat `fetch` (bukan `geography="/geo/...json"`) karena ring pada
   * asset itu berorientasi terbalik — harus dinormalisasi dulu sebelum
   * d3-geo menggambarnya (lihat `geoPerbaikan.ts`). Tanpa itu, d3
   * menggambar komplemen bola dan peta yang tampil bukan Indonesia.
   */
  const [outline, setOutline] = useState<FeatureCollection | null>(null);

  // Asset GeoJSON diambil sekali saat mount — statis, tak berubah.
  useEffect(() => {
    let dibatalkan = false;

    fetch('/geo/kabupaten-titik.json')
      .then((respons) => respons.json())
      .then((data: { titik?: TitikKabkota[] }) => {
        if (!dibatalkan) setAsset(data.titik ?? []);
      })
      .catch(() => {
        // Asset tak terbaca → peta tampil tanpa bubble, ranking tetap ada.
        if (!dibatalkan) setAsset([]);
      });

    fetch('/geo/indonesia-provinsi.json')
      .then((respons) => respons.json())
      .then((data: {
        features?: Array<{
          type?: string;
          geometry: never;
          properties: Record<string, unknown>;
        }>;
      }) => {
        if (dibatalkan) return;
        const fitur = (data.features ?? []).map((f) => ({
          ...perbaikiFitur(f),
          type: 'Feature' as const,
        }));
        setOutline({
          type: 'FeatureCollection',
          features: fitur,
        } as unknown as FeatureCollection);
      })
      .catch(() => {
        // Outline tak terbaca → peta tampil tanpa provinsi, bubble tetap ada.
        if (!dibatalkan) setOutline(null);
      });

    return () => {
      dibatalkan = true;
    };
  }, []);

  /** Titik yang punya pasangan asset, plus jumlah peserta. */
  const bubble = useMemo(() => {
    const hasil: Array<{
      nama: string;
      total: number;
      lon: number;
      lat: number;
      r: number;
    }> = [];

    const maks = daftar.reduce((acc, item) => Math.max(acc, item.total), 0);

    for (const item of daftar) {
      if (!item.namaGeo) continue;
      const titik = cariTitikKabkota(item.namaGeo, asset);
      if (!titik) continue;
      hasil.push({
        nama: item.nama,
        total: item.total,
        lon: titik.lon,
        lat: titik.lat,
        r: radiusBubble(item.total, maks),
      });
    }

    return hasil;
  }, [daftar, asset]);

  const totalKabkota = useMemo(
    () => daftar.reduce((acc, item) => acc + item.total, 0),
    [daftar],
  );

  const teratas = daftar.slice(0, 5);
  const tanpaTitik = useMemo(
    () => daftar.filter((item) => !item.namaGeo || !cariTitikKabkota(item.namaGeo, asset)),
    [daftar, asset],
  );

  return (
    <Panel
      judul={t('demografi.petaKabkota.judul')}
      catatan={t('demografi.petaKabkota.catatan', {
        total: format(totalKabkota),
        bubble: format(bubble.length),
      })}
      testId="peta-kabkota"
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
          /*
           * Proyeksi Mercator.
           *
           * `center: [118, -2]` dipilih supaya SELURUH Indonesia — dari
           * Sumatra (bujur ~95) sampai Papua (bujur ~141) — masuk frame.
           * Nilai sebelumnya (135) memusatkan view ke Papua sehingga
           * Jawa/Sumatra terpotong keluar viewport.
           *
           * `scale: 780` dipilih supaya rentang 46° bujur (±23° dari pusat)
           * tepat memenuhi lebar 800px viewBox.
           */
          projectionConfig={{ scale: 780, center: [118, -2] }}
          projection="geoMercator"
          width={800}
          height={420}
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          {outline ? (
            <Geographies geography={outline}>
              {({ geographies }) =>
                geographies.map((geo) => (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={PETA_MAP_RAMP[0]}
                    stroke={MODERN.surface}
                    strokeWidth={0.5}
                    tabIndex={-1}
                    style={{ outline: 'none' }}
                  />
                ))
              }
            </Geographies>
          ) : null}

          {bubble.map((item) => (
            <Marker key={item.nama} coordinates={[item.lon, item.lat]}>
              <circle
                r={item.r}
                fill={MODERN.primary}
                fillOpacity={0.65}
                stroke={MODERN.surface}
                strokeWidth={1}
              />
              <title>{`${item.nama}: ${item.total}`}</title>
            </Marker>
          ))}
        </ComposableMap>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {teratas.map((item) => {
          const aktif = filter?.kabkota === item.nama;
          return (
            <ItemLegenda
              key={item.nama}
              warna={MODERN.primary}
              label={item.nama}
              nilai={`${format(item.total)} · ${item.porsi}%`}
              aktif={aktif}
              onClick={
                onSaring
                  ? () => onSaring('kabkota', aktif ? undefined : item.nama)
                  : undefined
              }
            />
          );
        })}
      </Box>

      {tanpaTitik.length > 0 ? (
        <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
          {t('demografi.petaKabkota.tanpaTitik', {
            jumlah: format(tanpaTitik.length),
            nama: tanpaTitik.map((item) => item.nama).join(', '),
          })}
        </Typography>
      ) : null}
    </Panel>
  );
}
