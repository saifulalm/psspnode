/**
 * Kartu Visualisasi Peta Sebaran Universitas (Tema Gelap / Dark Teal).
 *
 * Menampilkan peta dunia bergaya modern dengan titik/pin negara dinamis
 * `{negara: {jumlah_universitas}}` serta garis koneksi halus antar titik.
 *
 * Seluruh isi peta dikalkulasi dinamis dari array `sebaran`
 * (prop/dataset apa pun di-ganti tanpa mengubah komponen).
 *
 * Peta ini dipakai dua kondisi:
 * - State default (belum ada jurusan diklik): menampilkan sebaran global
 *   seluruh data.
 * - State terpilih: peta otomatis ter-filter ke sebaran negara &
 *   universitas milik jurusan dipilih.
 */

import { useMemo, useState, type SVGProps } from 'react';
import { Box, Typography } from '@mui/material';
import { ComposableMap, Geographies, Geography, Marker } from 'react-simple-maps';
import { pusatKoordinat } from './katalogJurusanLogic';
import {
  PETA,
  PETA_RADIUS,
  PETA_DISPLAY_FONT,
  PETA_TEXT_FONT,
  PETA_MAP_RAMP,
  PETA_MOTION,
  PETA_SHADOW,
} from '../../theme/petaTenang';
import type { SebaranNegaraJurusan } from './types';

/**
 * Fitur GeoJSON mentah (struktur ringan seperti di `PetaNegara`).
 */
interface GeoFeature {
  rsmKey?: string;
  properties?: { name?: string } | null;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
}


interface GeografisDuniaProps {
  geografis: readonly GeoFeature[];
}

function GeografisDunia({ geografis }: GeografisDuniaProps) {
  return geografis.map((geo) => (
    <Geography
      key={geo.rsmKey ?? geo.properties?.name ?? 'geo'}
      geography={geo as any}
      fill={PETA.mapLand}
      stroke={PETA.mapLine}
      strokeWidth={0.4}
      tabIndex={-1}
      style={{ outline: 'none' }}
    />
  ));
}

/**
 * Peta dunia interaktif dengan pin negara dinamis.
 *
 * @param sebaran      Entri sebaran negara: `{negara: {jumlah_universitas}}`.
 * @param fokusNegara  Bila terisi, hanya titik bernegara dalam array ini ditampilkan
 *                     (sebaran terfokus ke sebaran universitas milik jurusan dipilih).
 * @param onTitikPilih Dipanggil saat pin ditekan; nilai = nama negara.
 */
export function PetaSebaran({
  sebaran,
  fokusNegara,
  onTitikPilih,
}: {
  sebaran: SebaranNegaraJurusan[];
  fokusNegara?: string[];
  onTitikPilih?: (negara: string) => void;
}) {
  const pins = useMemo(
    () =>
      sebaran.filter(
        (item) => item.jumlahUniversitas > 0 && (!fokusNegara || fokusNegara.includes(item.negara)),
      ),
    [sebaran, fokusNegara],
  );

  const [geografisLoaded, setGeografisLoaded] = useState<GeoFeature[]>([]);
  const pusatPerNama = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const fitur of geografisLoaded) {
      const nama = fitur.properties?.name;
      if (!nama || map.has(nama)) continue;
      const posisi = pusatKoordinat(fitur.geometry?.coordinates);
      if (posisi) map.set(nama, posisi);
    }
    return map;
  }, [geografisLoaded]);

  // Garis koneksi halus antar pin (urutan alphabetical).
  const garisKoneksi = useMemo(() => {
    const daftar = [...pins].sort((a, b) => a.negara.localeCompare(b.negara, 'id'));
    const segmen: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 1; i < daftar.length; i += 1) {
      const sebelumnya = pusatPerNama.get(daftar[i - 1].negara);
      const saatIni = pusatPerNama.get(daftar[i].negara);
      if (!sebelumnya || !saatIni) continue;
      segmen.push({ x1: sebelumnya[0], y1: sebelumnya[1], x2: saatIni[0], y2: saatIni[1] });
    }
    return segmen;
  }, [pins, pusatPerNama]);

  const totalUniversitas = pins.reduce((jml, item) => jml + item.jumlahUniversitas, 0);

  return (
    <Box
      sx={{
        bgcolor: PETA.stage,
        color: PETA.stageText,
        fontFamily: PETA_TEXT_FONT,
        borderRadius: `${PETA_RADIUS.card}px`,
        border: `1px solid ${PETA.stageBorder}`,
        overflow: 'hidden',
        transition: `box-shadow ${PETA_MOTION.base}, border-color ${PETA_MOTION.base}`,
        '&:hover': { boxShadow: PETA_SHADOW.md },
        '@media (prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      }}
    >
      <Box
        sx={{
          px: '20px',
          pt: '16px',
          pb: '14px',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography
            component="h2"
            sx={{
              m: 0,
              fontFamily: PETA_DISPLAY_FONT,
              fontSize: { xs: '20px', md: '24px' },
              fontWeight: 400,
              lineHeight: 1.2,
              color: PETA.stageText,
            }}
          >
            VISUALISASI SEBARAN UNIVERSITAS
          </Typography>
          <Typography component="p" sx={{ m: 0, mt: '4px', fontSize: '13px', color: PETA.stageMuted }}>
            Klik titik/pin untuk melihat detail tiap universitas
          </Typography>
        </Box>
        <Typography
          sx={{
            m: 0,
            alignSelf: 'center',
            fontSize: '12.5px',
            color: PETA.stageMuted,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {pins.length} Negara · {totalUniversitas} Universitas
        </Typography>
      </Box>

      <Box sx={{ position: 'relative', p: '0 16px 16px' }}>
        <ComposableMap
          projection="geoEqualEarth"
          projectionConfig={{ scale: 150 }}
          width={960}
          height={440}
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          <Geographies
            geography="/geo/world-50m.json"
            onLoad={(event) => {
              const geographies = (event as unknown as { geographies: GeoFeature[] }).geographies ?? [];
              setGeografisLoaded(geographies);
            }}
          >
            {({ geographies }: { geographies: GeoFeature[] }) => <GeografisDunia geografis={geographies} />}
          </Geographies>

          {/* Garis koneksi halus antar pin */}
          <g>
            {garisKoneksi.map((garis, indeks) => (
              <line
                key={`koneksi-${indeks}`}
                x1={garis.x1}
                y1={garis.y1}
                x2={garis.x2}
                y2={garis.y2}
                stroke={PETA.accentLine}
                strokeWidth={0.7}
                strokeOpacity={0.32}
                strokeDasharray="3 3"
              />
            ))}
          </g>

          {/* Titik/pin dinamis `{negara: {jumlah_universitas}}` */}
          <g>
            {pins.map((item) => {
              const pusat = pusatPerNama.get(item.negara);
              if (!pusat) return null;
              const r = 7 + Math.min(4, item.jumlahUniversitas);
              return (
                <Marker key={item.negara} coordinates={pusat}>
                  <g
                    style={{ cursor: onTitikPilih ? 'pointer' : 'default' }}
                    onClick={() => onTitikPilih?.(item.negara)}
                    role="button"
                    aria-label={`${item.negara} · ${item.jumlahUniversitas} universitas`}
                  >
                    <circle r={r} fill={PETA.accent} stroke={PETA.stage} strokeWidth={1.5} />
                    <text
                      x={0}
                      y={-(r + 4)}
                      textAnchor="middle"
                      fontSize="11px"
                      fontFamily={PETA_TEXT_FONT}
                      fontWeight={600}
                      fill={PETA.stageText}
                    >
                      {`${item.negara}: ${item.jumlahUniversitas}`}
                    </text>
                  </g>
                </Marker>
              );
            })}
          </g>
        </ComposableMap>

        {/* Legenda rampa warna (kosong -> padat) */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            mt: '8px',
            justifyContent: 'flex-end',
          }}
        >
          <Typography sx={{ fontSize: '11px', color: PETA.stageMuted }}>Banyak Universitas</Typography>
          {PETA_MAP_RAMP.map((warna, i) => (
            <Box key={i} sx={{ width: 14, height: 8, borderRadius: '2px', bgcolor: warna }} />
          ))}
        </Box>
      </Box>
    </Box>
  );
}
