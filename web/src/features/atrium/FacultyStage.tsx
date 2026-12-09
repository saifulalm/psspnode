import { Suspense, lazy, useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { ATRIUM, ATRIUM_TEXT_FONT } from './atriumTokens';
import type { AtriumKampus } from './FacultyAtrium';

/**
 * Panggung atrium fakultas (Jurusan).
 *
 * three.js dimuat lazy; tanpa WebGL panggung diganti ilustrasi SVG dua
 * dimensi yang tetap menampilkan susunan menara fakultas.
 */

const FacultyAtrium = lazy(() =>
  import('./FacultyAtrium').then((mod) => ({ default: mod.FacultyAtrium })),
);

/** Props panggung. */
export interface FacultyStageProps {
  kampus: AtriumKampus[];
  jurusanTerpilih: number | null;
  onPilih: (kampus: AtriumKampus, jurusan: { id: number; jurusan: string }) => void;
  tinggi?: string | number;
}

/** Cek dukungan WebGL. */
function dukungWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Fallback 2D: menara dari batang aksen. */
function PosterAtrium({ kampus }: { kampus: AtriumKampus[] }) {
  const tampil = kampus.slice(0, 7);

  return (
    <Box
      component="svg"
      viewBox="0 0 420 260"
      role="img"
      aria-label="Ilustrasi atrium fakultas PSSP"
      sx={{ width: '100%', height: '100%', display: 'block' }}
    >
      <rect width="420" height="260" fill={ATRIUM.stage} />
      {[70, 130, 190].map((y) => (
        <ellipse
          key={y}
          cx="210"
          cy={y + 110}
          rx={40 + y}
          ry={10 + y / 6}
          fill="none"
          stroke={ATRIUM.accent}
          strokeOpacity="0.12"
        />
      ))}
      {tampil.map((item, i) => {
        const tinggi = 16 + Math.min(item.jurusan.length, 8) * 12;
        const x = 70 + i * 46;
        const y = 210 - tinggi;
        return (
          <g key={item.id}>
            <rect
              x={x}
              y={y}
              width="26"
              height={tinggi}
              fill="#134450"
              stroke={ATRIUM.accentLine}
            />
            <rect x={x + 5} y={y + 6} width="16" height="2" fill={ATRIUM.accent} opacity="0.7" />
            <rect x={x + 5} y={y + 14} width="16" height="2" fill={ATRIUM.accent} opacity="0.35" />
          </g>
        );
      })}
      <text
        x="210"
        y="246"
        textAnchor="middle"
        fill={ATRIUM.faint}
        fontFamily={ATRIUM_TEXT_FONT}
        fontSize="9"
        letterSpacing="2"
      >
        MODE 2D — WEBGL TIDAK TERSEDIA
      </text>
    </Box>
  );
}

/**
 * Panggung atrium interaktif.
 *
 * @param props Props panggung.
 */
export function FacultyStage({ kampus, jurusanTerpilih, onPilih, tinggi = 420 }: FacultyStageProps) {
  const [webgl, setWebgl] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setWebgl(dukungWebGL());
    if (typeof window.matchMedia === 'function') {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  return (
    <Box
      sx={{
        position: 'relative',
        height: tinggi,
        borderRadius: '8px',
        overflow: 'hidden',
        border: `1px solid ${ATRIUM.border}`,
        bgcolor: ATRIUM.stage,
      }}
    >
      {kampus.length === 0 ? (
        <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', px: '24px' }}>
          <Typography
            sx={{ m: 0, textAlign: 'center', fontSize: '13px', color: ATRIUM.muted, maxWidth: '30ch' }}
          >
            Atrium akan terisi setelah universitas punya data jurusan.
          </Typography>
        </Box>
      ) : webgl ? (
        <Suspense
          fallback={
            <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', color: ATRIUM.muted, fontSize: '13px' }}>
              Menyiapkan atrium…
            </Box>
          }
        >
          <FacultyAtrium
            kampus={kampus}
            jurusanTerpilih={jurusanTerpilih}
            onPilih={onPilih}
            autoRotate={!reducedMotion}
          />
        </Suspense>
      ) : (
        <PosterAtrium kampus={kampus} />
      )}

      <Typography
        component="p"
        sx={{
          position: 'absolute',
          left: '14px',
          bottom: '10px',
          m: 0,
          fontSize: '10.5px',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: ATRIUM.faint,
          fontFamily: ATRIUM_TEXT_FONT,
          pointerEvents: 'none',
        }}
      >
        Klik balok untuk detail
      </Typography>
    </Box>
  );
}
