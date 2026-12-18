import { useEffect, useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { ComposableMap, Geographies, Geography, Marker } from 'react-simple-maps';
import { MODERN } from '../../../theme/modernTokens';
import { perbaikiFitur } from '../../analysis/demografi/geoPerbaikan';
import {
  cariTitikKabkota,
  radiusBubble,
  type TitikKabkota,
} from '../../analysis/demografi/kabupatenTitik';
import type { FeatureCollection } from 'geojson';

/**
 * Peta Report Center.
 *
 * Dua mode sesuai geografi dimensi:
 * - **provinsi / negara** → choropleth (warna per wilayah, Tooltip nilai).
 * - **kabupaten/kota** → bubble di atas outline provinsi (choropleth
 *   kab/kota butuh polygon 1,1 MB yang tak ada di repo).
 *
 * Asset peta dimuat dari `/geo/*` — sama seperti halaman demografi.
 */

/** Mode peta. */
export type ModePeta = 'choropleth' | 'bubble';

/** Data wilayah untuk peta. */
export interface DataPeta {
  label: string;
  nilai: number;
}

/**
 * Peta choropleth (provinsi/negara).
 *
 * @param data    Data wilayah.
 * @param format  Pemformat angka.
 * @param asset   URL GeoJSON.
 */
function Choropleth({
  data,
  format,
  asset,
}: {
  data: DataPeta[];
  format: (nilai: number) => string;
  asset: string;
}) {
  /** GeoJSON wilayah. */
  const [geo, setGeo] = useState<FeatureCollection | null>(null);

  // Muat asset sekali saat mount.
  useEffect(() => {
    let dibatalkan = false;

    fetch(asset)
      .then((respons) => respons.json())
      .then((data: { features?: Array<{ geometry: never; properties: Record<string, unknown> }> }) => {
        if (dibatalkan) return;
        const fitur = (data.features ?? []).map((f) => ({
          ...perbaikiFitur(f),
          type: 'Feature' as const,
        }));
        setGeo({
          type: 'FeatureCollection',
          features: fitur,
        } as unknown as FeatureCollection);
      })
      .catch(() => {
        if (!dibatalkan) setGeo(null);
      });

    return () => {
      dibatalkan = true;
    };
  }, [asset]);

  /** Nilai per nama wilayah (dari baris pivot). */
  const petaNilai = useMemo(() => {
    const hasil = new Map<string, number>();
    for (const item of data) hasil.set(item.label.toLowerCase(), item.nilai);
    return hasil;
  }, [data]);

  /** Nilai terbesar — penskalaan warna. */
  const maks = useMemo(
    () => data.reduce((acc, item) => Math.max(acc, item.nilai), 0),
    [data],
  );

  /** Warna wilayah berdasarkan nilainya. */
  const warna = (nama: string): string => {
    const nilai = petaNilai.get(nama.toLowerCase());
    if (nilai === undefined) return `${MODERN.primary}14`;
    if (!maks) return `${MODERN.primary}55`;
    const rasio = Math.max(0, Math.min(1, nilai / maks));
    return `${MODERN.primary}${Math.round(30 + rasio * 195).toString(16).padStart(2, '0')}`;
  };

  return (
    <ComposableMap
      projection="geoMercator"
      projectionConfig={{ scale: 780, center: [118, -2] }}
      width={800}
      height={420}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {geo ? (
        <Geographies geography={geo}>
          {({ geographies }) =>
            geographies.map((geoItem) => {
              const nama = String(
                (geoItem.properties as { name?: string })?.name ?? '',
              );
              const nilai = petaNilai.get(nama.toLowerCase());
              return (
                <Geography
                  key={geoItem.rsmKey}
                  geography={geoItem}
                  fill={warna(nama)}
                  stroke={MODERN.surface}
                  strokeWidth={0.5}
                  tabIndex={-1}
                  style={{ outline: 'none' }}
                >
                  {nilai !== undefined ? (
                    <title>{`${nama}: ${format(nilai)}`}</title>
                  ) : null}
                </Geography>
              );
            })
          }
        </Geographies>
      ) : null}
    </ComposableMap>
  );
}

/**
 * Peta bubble (kabupaten/kota).
 *
 * @param data   Data wilayah.
 * @param format Pemformat angka.
 */
function BubblePeta({
  data,
  format,
}: {
  data: DataPeta[];
  format: (nilai: number) => string;
}) {
  /** Titik koordinat kab/kota. */
  const [asset, setAsset] = useState<TitikKabkota[]>([]);
  /** Outline provinsi. */
  const [outline, setOutline] = useState<FeatureCollection | null>(null);

  // Muat kedua asset sekali saat mount.
  useEffect(() => {
    let dibatalkan = false;

    fetch('/geo/kabupaten-titik.json')
      .then((respons) => respons.json())
      .then((data: { titik?: TitikKabkota[] }) => {
        if (!dibatalkan) setAsset(data.titik ?? []);
      })
      .catch(() => {
        if (!dibatalkan) setAsset([]);
      });

    fetch('/geo/indonesia-provinsi.json')
      .then((respons) => respons.json())
      .then((data: {
        features?: Array<{ geometry: never; properties: Record<string, unknown> }>;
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
        if (!dibatalkan) setOutline(null);
      });

    return () => {
      dibatalkan = true;
    };
  }, []);

  /** Nilai terbesar — penskalaan radius. */
  const maks = useMemo(
    () => data.reduce((acc, item) => Math.max(acc, item.nilai), 0),
    [data],
  );

  /** Bubble yang punya pasangan koordinat. */
  const bubble = useMemo(() => {
    const hasil: Array<{ nama: string; nilai: number; lon: number; lat: number; r: number }> = [];
    for (const item of data) {
      const titik = cariTitikKabkota(item.label, asset);
      if (!titik) continue;
      hasil.push({
        nama: item.label,
        nilai: item.nilai,
        lon: titik.lon,
        lat: titik.lat,
        r: radiusBubble(item.nilai, maks),
      });
    }
    return hasil;
  }, [data, asset, maks]);

  return (
    <ComposableMap
      projection="geoMercator"
      projectionConfig={{ scale: 780, center: [118, -2] }}
      width={800}
      height={420}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {outline ? (
        <Geographies geography={outline}>
          {({ geographies }) =>
            geographies.map((geoItem) => (
              <Geography
                key={geoItem.rsmKey}
                geography={geoItem}
                fill={`${MODERN.primary}18`}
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
          >
            <title>{`${item.nama}: ${format(item.nilai)}`}</title>
          </circle>
        </Marker>
      ))}
    </ComposableMap>
  );
}

/**
 * Komponen peta Report Center.
 *
 * @param data    Data wilayah (label + nilai).
 * @param mode    Mode peta.
 * @param format  Pemformat angka.
 * @param asset   URL GeoJSON untuk choropleth.
 * @param kosong  Pesan saat data kosong.
 */
export function ChartPeta({
  data,
  mode,
  format,
  asset = '/geo/indonesia-provinsi.json',
  kosong,
}: {
  data: DataPeta[];
  mode: ModePeta;
  format: (nilai: number) => string;
  asset?: string;
  kosong: string;
}) {
  if (data.length === 0) {
    return (
      <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>{kosong}</Typography>
    );
  }

  return (
    <Box
      sx={{
        background: MODERN.surfaceMuted,
        borderRadius: '8px',
        overflow: 'hidden',
        border: `1px solid ${MODERN.border}`,
      }}
    >
      {mode === 'bubble' ? (
        <BubblePeta data={data} format={format} />
      ) : (
        <Choropleth data={data} format={format} asset={asset} />
      )}
    </Box>
  );
}
