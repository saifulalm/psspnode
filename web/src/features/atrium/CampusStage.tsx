import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { ATRIUM, ATRIUM_TEXT_FONT } from './atriumTokens';

/**
 * Panggung kampus 3D.
 *
 * `CampusScene` (three.js) dimuat lazy agar rute lain tidak membayar
 * bundelnya. Bila WebGL tidak tersedia atau WebGL gagal dibuat, panggung
 * diganti poster SVG bergaya massing yang sama — bukan kotak kosong.
 */

const CampusCanvas = lazy(() =>
  import('./CampusCanvas').then((mod) => ({ default: mod.CampusCanvas })),
);

/** Props panggung kampus. */
export interface CampusStageProps {
  /** Label aksesibilitas untuk kanvas. */
  label: string;
  /** Tinggi panggung (CSS). */
  tinggi?: string | number;
}

/** Cek dukungan WebGL tanpa membuat konteks permanen. */
function dukungWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Poster massing kampus — fallback tanpa WebGL. */
function PosterKampus() {
  return (
    <Box
      component="svg"
      viewBox="0 0 480 300"
      role="img"
      aria-label="Ilustrasi massing kampus PSSP"
      sx={{ width: '100%', height: '100%', display: 'block' }}
    >
      <defs>
        <linearGradient id="atrium-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={ATRIUM.accent} stopOpacity="0.16" />
          <stop offset="100%" stopColor={ATRIUM.accent} stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="480" height="300" fill={ATRIUM.stage} />
      <rect y="90" width="480" height="210" fill="url(#atrium-fade)" />
      <ellipse cx="240" cy="248" rx="196" ry="34" fill="#0B3038" stroke={ATRIUM.borderStrong} />
      <g stroke={ATRIUM.accentLine} fill="#124750" strokeWidth="1">
        <rect x="170" y="150" width="140" height="72" />
        <rect x="184" y="128" width="112" height="22" fill="#16515B" />
        <rect x="86" y="186" width="76" height="36" />
        <rect x="318" y="182" width="70" height="40" fill="#16515B" />
        <rect x="292" y="132" width="34" height="90" />
      </g>
      <g stroke={ATRIUM.accent} strokeOpacity="0.55">
        <line x1="170" y1="150" x2="310" y2="150" />
        <line x1="292" y1="132" x2="326" y2="132" />
        <line x1="96" y1="222" x2="396" y2="222" />
      </g>
      <g fill={ATRIUM.accent} fillOpacity="0.5">
        <circle cx="132" cy="228" r="3" />
        <circle cx="348" cy="228" r="3" />
        <circle cx="240" cy="228" r="3" />
      </g>
      <text
        x="240"
        y="284"
        textAnchor="middle"
        fill={ATRIUM.faint}
        fontFamily={ATRIUM_TEXT_FONT}
        fontSize="10"
        letterSpacing="2"
      >
        MODE 2D — WEBGL TIDAK TERSEDIA
      </text>
    </Box>
  );
}

/**
 * Panggung kampus dengan deteksi WebGL dan reduced-motion.
 *
 * @param props Props panggung.
 */
export function CampusStage({ label, tinggi = 460 }: CampusStageProps) {
  const wadah = useRef<HTMLDivElement | null>(null);
  const [webgl, setWebgl] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [terlihat, setTerlihat] = useState(true);

  useEffect(() => {
    setWebgl(dukungWebGL());
    if (typeof window.matchMedia === 'function') {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  // Hentikan render loop saat panggung keluar layar atau tab disembunyikan.
  useEffect(() => {
    const node = wadah.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setTerlihat(Boolean(entry?.isIntersecting));
      },
      { rootMargin: '120px' },
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return (
    <Box
      ref={wadah}
      sx={{
        position: 'relative',
        height: tinggi,
        borderRadius: '8px',
        overflow: 'hidden',
        bgcolor: ATRIUM.stage,
        border: `1px solid ${ATRIUM.border}`,
      }}
    >
      {webgl ? (
        <Suspense
          fallback={
            <Box
              sx={{
                height: '100%',
                display: 'grid',
                placeItems: 'center',
                color: ATRIUM.muted,
                fontFamily: ATRIUM_TEXT_FONT,
                fontSize: '13px',
              }}
            >
              Menyiapkan panggung…
            </Box>
          }
        >
          <CampusCanvas
            label={label}
            autoRotate={!reducedMotion}
            frameloop={terlihat ? 'always' : 'never'}
          />
        </Suspense>
      ) : (
        <PosterKampus />
      )}

      {/* Penanda arah putar — satu-satunya teks di dalam panggung. */}
      <Typography
        component="p"
        sx={{
          position: 'absolute',
          left: '16px',
          bottom: '12px',
          m: 0,
          fontFamily: ATRIUM_TEXT_FONT,
          fontSize: '11px',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: ATRIUM.faint,
          pointerEvents: 'none',
        }}
      >
        Tarik untuk memutar
      </Typography>
    </Box>
  );
}

export default CampusStage;
