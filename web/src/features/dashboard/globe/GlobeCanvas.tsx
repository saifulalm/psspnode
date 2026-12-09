import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Typography } from '@mui/material';
import {
  PETA,
  PETA_NUMERIC,
  PETA_RADIUS,
  PETA_SHADOW,
  PETA_TYPE,
} from '../../../theme/petaTenang';
import { buildProvinceChart } from '../chart/chartData';
import { ProvinceBarChart } from '../chart/ProvinceBarChart';
import {
  PROVINSI_GEOJSON_URL,
  computeProvinceCenters,
  toRings,
  type GeoFeature,
  type GeoProvince,
} from './geo';
import { buildMarkers } from './markers';

/**
 * Pembungkus globe 3D — dimuat **secara lazy** dan punya fallback 2D.
 *
 * three.js di-bundle terpisah (lihat `manualChunks` di vite.config.ts) dan
 * hanya diunduh ketika halaman dashboard dibuka. Bila WebGL tak tersedia,
 * komponen ini menampilkan bar chart 2D sebagai pengganti.
 *
 * Seluruh chrome memakai token "Peta Tenang" — panggung kertas yang sama
 * dengan halaman Sebaran Siswa, Profil Universitas, dan Katalog Jurusan.
 */

/** Scene three.js dimuat saat runtime — tak ikut bundle utama. */
const IndonesiaGlobe = lazy(() =>
  import('./IndonesiaGlobe').then((mod) => ({ default: mod.IndonesiaGlobe })),
);

/** Props GlobeCanvas. */
export interface GlobeCanvasProps {
  /** Agregasi per provinsi (jumlah siswa). */
  data: { provinsi: string; total: number }[];
  /** Nama provinsi yang sedang dipilih. */
  selected: string;
  /** Dipanggil saat provinsi diklik (drill-down). */
  onSelect: (provinsi: string) => void;
}

/**
 * Cek apakah browser mendukung WebGL.
 *
 * Menguji `canvas.getContext('webgl')` — cara standar dan tanpa efek samping.
 */
function dukungWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');

    return Boolean(canvas.getContext('webgl') || canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/**
 * Globe 3D Indonesia dengan fallback 2D.
 *
 * @param props Props komponen.
 */
export function GlobeCanvas({ data, selected, onSelect }: GlobeCanvasProps) {
  const [webgl, setWebgl] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [provinces, setProvinces] = useState<GeoProvince[]>([]);
  const [gagalMuat, setGagalMuat] = useState(false);

  // Deteksi WebGL & preferensi reduced-motion saat mount.
  useEffect(() => {
    setWebgl(dukungWebGL());

    if (typeof window.matchMedia === 'function') {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(query.matches);
    }
  }, []);

  // Muat asset GeoJSON (static asset, bukan bagian dari bundle).
  useEffect(() => {
    let dibatalkan = false;

    fetch(PROVINSI_GEOJSON_URL)
      .then((response) => {
        if (!response.ok) throw new Error('Gagal memuat data peta');
        return response.json();
      })
      .then(
        (payload: { features?: GeoFeature[] }) => {
          if (dibatalkan) return;

          const hasil: GeoProvince[] = [];
          for (const fitur of payload.features ?? []) {
            const nama = fitur.properties?.name;
            if (!nama) continue;

            // `toRings` jadi type guard: geometri tak dikenal DITOLAK di
            // sini (bukan dipaksa lewat cast), sehingga payload rusak
            // ketahuan di sumbernya.
            const rings = toRings(fitur.geometry);
            if (!rings) continue;

            hasil.push({
              name: nama,
              slug: fitur.properties?.slug ?? nama.toLowerCase(),
              rings,
            });
          }
          setProvinces(hasil);
        },
      )
      .catch(() => {
        if (!dibatalkan) setGagalMuat(true);
      });

    return () => {
      dibatalkan = true;
    };
  }, []);

  // Marker memakai modul pure `buildMarkers`.
  const markers = useMemo(
    () => buildMarkers(data, computeProvinceCenters(provinces), 1),
    [data, provinces],
  );

  // Fallback 2D — juga dipakai saat WebGL tak tersedia atau asset gagal dimuat.
  const chartFallback = useMemo(() => buildProvinceChart(data), [data]);

  // Ringkasan tekstual globe — alternatif teks untuk pembaca layar, karena
  // globe 3D sendiri tak bisa diumumkan screen reader.
  const ringkasan = useMemo(() => {
    const total = data.reduce((n, d) => n + d.total, 0);
    const teratas = [...data].sort((a, b) => b.total - a.total).slice(0, 3);

    if (total === 0) return 'Globe 3D Indonesia. Belum ada data untuk ditampilkan.';

    const daftar = teratas.map((d) => `${d.provinsi} ${d.total}`).join(', ');

    return `Globe 3D Indonesia sebaran ${total} penerima beasiswa. Provinsi teratas: ${daftar}.`;
  }, [data]);

  if (!webgl || gagalMuat) {
    return (
      <Box>
        <Alert severity="info" sx={{ mb: 1 }}>
          {/* Pesan berbeda per penyebab — "WebGL tidak tersedia" menyesatkan
              bila penyebab sebenarnya asset peta yang gagal dimuat. */}
          {gagalMuat
            ? 'Mode 2D — data peta gagal dimuat.'
            : 'Mode 2D — WebGL tidak tersedia di browser ini.'}
        </Alert>
        <ProvinceBarChart data={chartFallback} onSelect={onSelect} />
      </Box>
    );
  }

  const teratas = [...data].sort((a, b) => b.total - a.total).slice(0, 3);
  const totalSiswa = data.reduce((jumlah, baris) => jumlah + baris.total, 0);
  const kosong = data.every((baris) => baris.total <= 0);
  const angka = new Intl.NumberFormat('id-ID');

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        gap: '10px',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          flexGrow: 1,
          minHeight: 300,
          borderRadius: `${PETA_RADIUS.card}px`,
          overflow: 'hidden',
          bgcolor: PETA.mapSea,
          border: `1px solid ${PETA.border}`,
          boxShadow: PETA_SHADOW.sm,
        }}
      >
        <Suspense
          fallback={
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
              }}
            >
              <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
                Memuat globe 3D…
              </Typography>
            </Box>
          }
        >
          <IndonesiaGlobe
            provinces={provinces}
            markers={markers}
            selected={selected}
            onSelect={onSelect}
            autoRotate={!reducedMotion}
          />
        </Suspense>

        {/* Alternatif teks globe — disembunyikan secara visual tapi tetap
            terbaca screen reader. */}
        <Box
          role="img"
          aria-label={ringkasan}
          sx={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clip: 'rect(0 0 0 0)',
            whiteSpace: 'nowrap',
          }}
        />

        {/* Legenda provinsi teratas — chip kertas agar tetap terbaca di atas bola. */}
        <Box
          sx={{
            position: 'absolute',
            top: '14px',
            left: '14px',
            display: { xs: 'none', sm: 'block' },
            pointerEvents: 'auto',
            bgcolor: 'rgba(251, 249, 244, 0.86)',
            backdropFilter: 'blur(6px)',
            border: `1px solid ${PETA.border}`,
            borderRadius: `${PETA_RADIUS.control}px`,
            px: '12px',
            py: '10px',
          }}
        >
          <Typography
            component="p"
            sx={{
              m: 0,
              mb: '6px',
              fontSize: PETA_TYPE.eyebrow,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              fontWeight: 600,
              color: PETA.accent,
            }}
          >
            Penerima terbanyak
          </Typography>
          {teratas.map((baris, i) => (
            <Box
              key={baris.provinsi}
              component="button"
              type="button"
              onClick={() => onSelect(baris.provinsi)}
              aria-label={`${baris.provinsi}: ${angka.format(baris.total)} siswa`}
              sx={{
                appearance: 'none',
                display: 'flex',
                alignItems: 'baseline',
                gap: '8px',
                width: '100%',
                mb: '3px',
                px: '4px',
                py: '2px',
                border: 0,
                borderRadius: `${PETA_RADIUS.control}px`,
                bgcolor: 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                font: 'inherit',
                transition: 'background-color 140ms ease-out',
                '&:hover': { bgcolor: PETA.hover },
                '&:focus-visible': {
                  outline: `2px solid ${PETA.accent}`,
                  outlineOffset: 1,
                },
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: PETA.accent,
                  alignSelf: 'center',
                }}
              />
              <Typography
                sx={{
                  m: 0,
                  fontSize: PETA_TYPE.caption,
                  color: PETA.text,
                  flexGrow: 1,
                  maxWidth: 150,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {baris.provinsi}
              </Typography>
              <Typography
                sx={{
                  m: 0,
                  fontSize: PETA_TYPE.caption,
                  color: PETA.muted,
                  ...PETA_NUMERIC,
                }}
              >
                {angka.format(baris.total)}
              </Typography>
              <Typography
                sx={{
                  m: 0,
                  minWidth: 30,
                  textAlign: 'right',
                  fontSize: 10,
                  color: PETA.faint,
                  ...PETA_NUMERIC,
                }}
              >
                {totalSiswa > 0 ? `${Math.round((baris.total / totalSiswa) * 100)}%` : '—'}
              </Typography>
              {i === 0 ? (
                <Box
                  component="span"
                  sx={{
                    fontSize: 8.5,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: PETA.accentDark,
                    bgcolor: PETA.accentSoft,
                    borderRadius: '999px',
                    px: '5px',
                    py: '1px',
                  }}
                >
                  teratas
                </Box>
              ) : null}
            </Box>
          ))}
          <Typography component="p" sx={{ m: 0, mt: '6px', fontSize: 9.5, color: PETA.faint }}>
            Klik untuk memfilter
          </Typography>
        </Box>

        {/* Keadaan kosong: globe tetap tampil, tapi angkanya dijelaskan. */}
        {kosong && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              pb: '16px',
              pointerEvents: 'none',
            }}
          >
            <Box
              sx={{
                bgcolor: 'rgba(251, 249, 244, 0.94)',
                border: `1px solid ${PETA.border}`,
                borderRadius: `${PETA_RADIUS.control}px`,
                px: '14px',
                py: '9px',
                textAlign: 'center',
                maxWidth: 'calc(100% - 32px)',
              }}
            >
              <Typography
                sx={{ fontSize: PETA_TYPE.caption, fontWeight: 600, color: PETA.text }}
              >
                Belum ada sebaran pada filter ini
              </Typography>
              <Typography sx={{ fontSize: PETA_TYPE.eyebrow, color: PETA.muted, mt: '2px' }}>
                Ubah provinsi atau status pada filter di atas.
              </Typography>
            </Box>
          </Box>
        )}
      </Box>

      {/* Keterangan & sumber — baris sendiri, tidak lagi menumpuk di atas panggung. */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          columnGap: '16px',
          rowGap: '4px',
          borderTop: `1px solid ${PETA.border}`,
          pt: '8px',
        }}
      >
        <Typography
          component="p"
          sx={{ m: 0, fontSize: PETA_TYPE.eyebrow, lineHeight: 1.5, color: PETA.muted }}
        >
          Sumber data: superpikar/indonesia-geojson (BAKOSURTANAL/growasia) · Papua:
          Kemendagri via ardian28/GeoJson-Indonesia-38-Provinsi
        </Typography>
        <Typography
          component="p"
          sx={{
            m: 0,
            fontSize: PETA_TYPE.eyebrow,
            color: PETA.muted,
            display: { xs: 'none', sm: 'block' },
          }}
        >
          Tarik untuk memutar · klik pilar untuk memfilter
        </Typography>
      </Box>
    </Box>
  );
}
