import { useEffect, useMemo, useState } from 'react';
import { Box, Skeleton, Typography } from '@mui/material';
import { PETA, PETA_MAP_RAMP, petaRamp } from '../../theme/petaTenang';
import { PROVINSI_GEOJSON_URL } from '../dashboard/globe/geo';
import {
  LABEL_GUGUS,
  bangunGelembung,
  bangunGraticule,
  bangunPeta,
  kunciProvinsi,
  parseGeoProvinsi,
  proyeksiTitik,
  type PetaIndonesia,
} from './sebaranPeta';

/**
 * Peta SVG sebaran siswa per provinsi.
 *
 * Outline provinsi dari `/geo/indonesia-provinsi.json` — 38 provinsi, termasuk
 * empat provinsi hasil pemekaran Papua 2022. Kepadatan diwakili isi polygon
 * (rampa `PETA_MAP_RAMP`) dan gelembung berukuran akar jumlah mahasiswa supaya
 * provinsi kecil tetap terbaca.
 *
 * Detail kartografinya mengikuti arah "Peta Tenang": laut kertas, garis
 * graticule tipis, label gugus pulau, dan bayangan daratan satu piksel —
 * semuanya satu tingkat di bawah data supaya angka tetap jadi fokus.
 *
 * Setiap provinsi bisa diklik dan difokuskan — termasuk provinsi yang belum
 * punya mahasiswa aktif, supaya panel kanan dapat menampilkan keadaan kosong
 * provinsi tersebut.
 */

/** Cache modul — peta cukup diunduh & diproyeksikan sekali per sesi. */
let cachePeta: PetaIndonesia | null = null;
let janjiPeta: Promise<PetaIndonesia> | null = null;

/** Muat & proyeksikan outline provinsi (sekali per sesi). */
export function muatPeta(): Promise<PetaIndonesia> {
  if (cachePeta) return Promise.resolve(cachePeta);
  if (!janjiPeta) {
    janjiPeta = fetch(PROVINSI_GEOJSON_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Peta provinsi gagal dimuat (${res.status})`);
        return res.json();
      })
      .then((payload) => {
        cachePeta = bangunPeta(parseGeoProvinsi(payload));
        return cachePeta;
      })
      .catch((galat: unknown) => {
        janjiPeta = null;
        throw galat;
      });
  }
  return janjiPeta;
}

/** Potong satu baris data untuk peta. */
export interface BarisPeta {
  provinsi: string;
  total: number;
}

interface Props {
  /** Data per provinsi (nama boleh berprefiks "Provinsi "). */
  data: BarisPeta[];
  /** Kunci provinsi terpilih (`kunciProvinsi`). */
  terpilih: string | null;
  /** Pilih provinsi; `null` = semua provinsi. `nama` dipakai label panel. */
  onPilih: (kunci: string | null, nama: string) => void;
  /** Tinggi minimum kanvas (px). */
  tinggiMin?: number;
}

const fmt = new Intl.NumberFormat('id-ID');

/** Warna garis bantu peta. */
const GARIS_KISI = { tipis: 1, tegas: 1.4 } as const;

export function PetaProvinsi({ data, terpilih, onPilih, tinggiMin = 300 }: Props) {
  const [peta, setPeta] = useState<PetaIndonesia | null>(cachePeta);
  const [galat, setGalat] = useState<string | null>(null);
  const [sorot, setSorot] = useState<string | null>(null);

  useEffect(() => {
    let aktif = true;
    muatPeta()
      .then((hasil) => {
        if (aktif) setPeta(hasil);
      })
      .catch((err: unknown) => {
        if (aktif) setGalat(err instanceof Error ? err.message : 'Peta gagal dimuat');
      });
    return () => {
      aktif = false;
    };
  }, []);

  const perKunci = useMemo(() => {
    const map = new Map<string, number>();
    for (const baris of data) map.set(kunciProvinsi(baris.provinsi), baris.total);
    return map;
  }, [data]);

  const maks = useMemo(
    () => data.reduce((nilai, baris) => Math.max(nilai, baris.total), 0),
    [data],
  );

  const totalSemua = useMemo(
    () => data.reduce((jumlah, baris) => jumlah + baris.total, 0),
    [data],
  );

  const gelembung = useMemo(
    () => (peta ? bangunGelembung(data, peta) : []),
    [data, peta],
  );

  const kisi = useMemo(() => (peta ? bangunGraticule(peta) : []), [peta]);

  const labelGugus = useMemo(
    () =>
      peta
        ? LABEL_GUGUS.map((label) => {
            const [x, y] = proyeksiTitik(peta, label.lon, label.lat);
            return { ...label, x, y };
          })
        : [],
    [peta],
  );

  /** Provinsi yang ditampilkan di kartu fokus: sorotan hover, lalu pilihan. */
  const fokusKunci = sorot ?? terpilih;
  const fokus = useMemo(() => {
    if (!peta || !fokusKunci) return null;
    const provinsi = peta.provinsi.find((item) => item.kunci === fokusKunci);
    if (!provinsi) return null;
    return { nama: provinsi.nama, total: perKunci.get(provinsi.kunci) ?? 0 };
  }, [fokusKunci, peta, perKunci]);

  const persen = (total: number) =>
    totalSemua > 0 ? `${Math.round((total / totalSemua) * 1000) / 10}%` : '0%';

  if (galat) {
    return (
      <Box
        sx={{
          minHeight: tinggiMin,
          display: 'grid',
          placeItems: 'center',
          border: `1px dashed ${PETA.borderStrong}`,
          borderRadius: 3,
          bgcolor: PETA.surfaceMuted,
          px: 2,
          textAlign: 'center',
        }}
      >
        <Box>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: PETA.text }}>
            Outline peta tidak tersedia
          </Typography>
          <Typography sx={{ fontSize: 13, color: PETA.muted, mt: 0.5 }}>
            Data sebaran tetap bisa dibaca pada daftar provinsi di bawah peta.
          </Typography>
        </Box>
      </Box>
    );
  }

  if (!peta) {
    return <Skeleton variant="rounded" height={tinggiMin} sx={{ borderRadius: 3 }} />;
  }

  return (
    <Box sx={{ position: 'relative' }}>
      <Box
        sx={{
          position: 'relative',
          borderRadius: 3,
          overflow: 'hidden',
          border: `1px solid ${PETA.border}`,
          bgcolor: PETA.mapSea,
          boxShadow: `inset 0 0 0 1px ${PETA.surface}`,
        }}
      >
        <Box
          component="svg"
          viewBox={peta.viewBox}
          role="group"
          aria-label="Peta sebaran mahasiswa aktif per provinsi"
          aria-describedby="peta-keterangan"
          sx={{
            display: 'block',
            width: '100%',
            height: 'auto',
            minHeight: tinggiMin,
            '& path:focus-visible': {
              stroke: PETA.accentDark,
              strokeWidth: 3,
              filter: 'drop-shadow(0 0 3px rgba(14, 116, 144, 0.55))',
            },
            '& .peta-daratan': {
              filter: 'drop-shadow(0 1.5px 0 rgba(27, 26, 23, 0.12))',
            },
            '& .peta-gugus': {
              display: { xs: 'none', md: 'block' },
            },
          }}
        >
          <defs>
            <linearGradient id="peta-laut" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PETA.surface} />
              <stop offset="55%" stopColor={PETA.mapSea} />
              <stop offset="100%" stopColor={PETA.mapSeaTepi} />
            </linearGradient>
          </defs>

          <rect
            x={0}
            y={0}
            width={peta.lebar}
            height={peta.tinggi}
            fill="url(#peta-laut)"
            aria-hidden
          />

          <g aria-hidden>
            {kisi.map((garis, indeks) => (
              <line
                key={`${garis.x1}-${garis.y1}-${indeks}`}
                x1={garis.x1}
                y1={garis.y1}
                x2={garis.x2}
                y2={garis.y2}
                stroke={garis.tegas ? PETA.mapEquator : PETA.mapGrid}
                strokeWidth={garis.tegas ? GARIS_KISI.tegas : GARIS_KISI.tipis}
                strokeDasharray={garis.tegas ? undefined : '3 5'}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>

          <g className="peta-daratan">
            {peta.provinsi.map((provinsi) => {
              const total = perKunci.get(provinsi.kunci) ?? 0;
              const aktif = terpilih === provinsi.kunci;
              const disorot = fokusKunci === provinsi.kunci;
              const warna = total > 0 ? petaRamp(maks > 0 ? total / maks : 0) : PETA.mapLand;
              const label = `${provinsi.nama}, ${fmt.format(total)} mahasiswa aktif`;
              return (
                <path
                  key={provinsi.kunci}
                  d={provinsi.d}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  aria-pressed={aktif}
                  fill={warna}
                  stroke={aktif || disorot ? PETA.accentDark : PETA.mapLine}
                  strokeWidth={aktif ? 2.4 : disorot ? 1.8 : 1}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  style={{
                    transition: `fill 220ms cubic-bezier(0.22, 1, 0.36, 1), stroke 160ms ease`,
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                  onMouseEnter={() => setSorot(provinsi.kunci)}
                  onMouseLeave={() => setSorot(null)}
                  onFocus={() => setSorot(provinsi.kunci)}
                  onBlur={() => setSorot(null)}
                  onClick={() => onPilih(aktif ? null : provinsi.kunci, provinsi.nama)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onPilih(aktif ? null : provinsi.kunci, provinsi.nama);
                    }
                  }}
                >
                  <title>
                    {provinsi.nama}: {fmt.format(total)} mahasiswa aktif
                  </title>
                </path>
              );
            })}
          </g>

          <g className="peta-gugus" aria-hidden style={{ pointerEvents: 'none' }}>
            {labelGugus.map((label) => (
              <text
                key={label.teks}
                x={label.x}
                y={label.y}
                textAnchor="middle"
                style={{
                  fontFamily: "'Inter', system-ui, sans-serif",
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.18em',
                  fill: PETA.mapLabel,
                  opacity: 0.85,
                }}
              >
                {label.teks}
              </text>
            ))}
          </g>

          {gelembung.map((item) => {
            const dipilih = terpilih === item.kunci;
            const gelap = item.total / Math.max(1, maks) > 0.55;
            return (
              <g
                key={item.kunci}
                role="button"
                tabIndex={0}
                aria-label={`${item.nama}, ${fmt.format(item.total)} mahasiswa aktif`}
                aria-pressed={dipilih}
                onMouseEnter={() => setSorot(item.kunci)}
                onMouseLeave={() => setSorot(null)}
                onFocus={() => setSorot(item.kunci)}
                onBlur={() => setSorot(null)}
                onClick={() => onPilih(dipilih ? null : item.kunci, item.nama)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onPilih(dipilih ? null : item.kunci, item.nama);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <circle
                  cx={item.cx}
                  cy={item.cy}
                  r={dipilih ? item.r + 3 : item.r}
                  fill={gelap ? PETA.accent : PETA.surface}
                  fillOpacity={gelap ? 0.92 : 0.95}
                  stroke={PETA.accentDark}
                  strokeWidth={dipilih ? 3 : 1.6}
                  vectorEffect="non-scaling-stroke"
                />
                {item.r >= 11 && (
                  <text
                    x={item.cx}
                    y={item.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{
                      fontFamily: "'Inter', system-ui, sans-serif",
                      fontSize: Math.max(12, Math.min(14, item.r * 0.85)),
                      fontWeight: 700,
                      fill: gelap ? '#FFFFFF' : PETA.accentDark,
                      fontVariantNumeric: 'tabular-nums',
                      paintOrder: 'stroke',
                    }}
                  >
                    {item.total}
                  </text>
                )}
              </g>
            );
          })}
        </Box>

        {fokus && (
          <Box
            aria-live="polite"
            sx={{
              position: 'absolute',
              top: 12,
              left: 12,
              px: 1.4,
              py: 1,
              borderRadius: 2,
              bgcolor: 'rgba(251, 249, 244, 0.94)',
              border: `1px solid ${PETA.border}`,
              boxShadow: '0 1px 2px rgba(27, 26, 23, 0.06)',
              backdropFilter: 'blur(2px)',
              pointerEvents: 'none',
              maxWidth: 'calc(100% - 24px)',
            }}
          >
            <Typography
              sx={{
                fontSize: 12,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: PETA.faint,
                lineHeight: 1.4,
              }}
            >
              Provinsi
            </Typography>
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: PETA.text, lineHeight: 1.3 }}>
              {fokus.nama}
            </Typography>
            <Typography
              sx={{ fontSize: 12, color: PETA.muted, fontVariantNumeric: 'tabular-nums' }}
            >
              {fmt.format(fokus.total)} mahasiswa · {persen(fokus.total)} dari total
            </Typography>
          </Box>
        )}
      </Box>

      <Box sx={{ mt: 1.2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography
            sx={{
              fontSize: 12,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: PETA.faint,
            }}
          >
            Mahasiswa aktif
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
            {PETA_MAP_RAMP.map((warna) => (
              <Box key={warna} sx={{ width: 18, height: 8, bgcolor: warna, borderRadius: '2px' }} />
            ))}
          </Box>
          <Typography sx={{ fontSize: 12, color: PETA.muted, fontVariantNumeric: 'tabular-nums' }}>
            0 – {fmt.format(maks)}
          </Typography>
          <Box
            aria-hidden
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.6,
              ml: 1.5,
            }}
          >
            <Box
              sx={{
                width: 18,
                height: 8,
                bgcolor: PETA.mapLand,
                border: `1px solid ${PETA.border}`,
                borderRadius: '2px',
              }}
            />
            <Typography sx={{ fontSize: 12, color: PETA.muted }}>tanpa data</Typography>
          </Box>
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 12, color: PETA.muted }}>
            Klik provinsi atau gelembung untuk menyaring panel
          </Typography>
        </Box>

        <Typography
          id="peta-keterangan"
          sx={{ fontSize: 12, color: PETA.muted, mt: 0.75, lineHeight: 1.5 }}
        >
          Batas 32 provinsi: superpikar/indonesia-geojson (BAKOSURTANAL/growasia).
          Enam provinsi Pulau Papua (termasuk pemekaran 2022) memakai batas Kemendagri via
          ardian28/GeoJson-Indonesia-38-Provinsi — seluruhnya 38 provinsi.
        </Typography>
      </Box>
    </Box>
  );
}
