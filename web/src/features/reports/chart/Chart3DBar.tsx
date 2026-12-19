import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import { MODERN, MODERN_SHADOW } from '../../../theme/modernTokens';

/**
 * Chart 3D Report Center — three.js lewat React Three Fiber.
 *
 * Sifat penting:
 * - Interaktif: bisa dirotasi (drag), di-zoom (scroll), dan tiap bar punya
 *   hover tooltip.
 * - Tanpa WebGL ⇒ fallback 2D, sama seperti `GlobeCanvas`.
 * - Angka TIDAK dihitung di client — server sudah mengirim nilai final.
 */

/** Data satu batang 3D. */
export interface Batang3D {
  label: string;
  nilai: number;
}

/**
 * Deteksi dukungan WebGL.
 *
 * @returns true bila browser bisa membuat konteks WebGL.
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
 * Scene 3D — batang dengan tinggi sesuai nilai.
 *
 * R30 — redesign:
 * - Pencahayaan studio (key/fill/rim) supaya bentuk batang terbaca.
 * - Garis grid lantai sebagai penanda skala.
 * - Batang diberi gradasi vertikal: terang di atas, pekat di bawah.
 *
 * @param data      Data batang.
 * @param warna     Warna batang.
 * @param format    Pemformat angka untuk tooltip.
 * @param onHover   Dipanggil saat baris di-hover (label + nilai).
 */
function SceneBatang({
  data,
  warna,
  format,
  onHover,
}: {
  data: Batang3D[];
  warna: string;
  format: (nilai: number) => string;
  onHover: (info: { label: string; nilai: number } | null) => void;
}) {
  /** Nilai tertinggi — dipakai untuk penskalaan tinggi batang. */
  const maks = useMemo(
    () => Math.max(1, ...data.map((item) => Math.abs(item.nilai))),
    [data],
  );

  /** Jarak antar batang. */
  const jarak = 1.15;

  /** Warna batang. */
  const warnaBatang = useMemo(() => new THREE.Color(warna), [warna]);

  /** Referensi mesh untuk animasi masuk (naik dari 0). */
  const grup = useRef<THREE.Group>(null);

  /** Garis grid lantai (sumbu Referensi). */
  const garisGrid = useMemo(() => {
    const batas = Math.max(2, Math.ceil(Math.sqrt(data.length)) + 1);
    const garis: number[] = [];
    for (let i = -batas; i <= batas; i += 1) garis.push(i * 1.15);
    return garis;
  }, [data.length]);

  return (
    <group ref={grup}>
      {data.map((item, index) => {
        const tinggi = (Math.abs(item.nilai) / maks) * 4 + 0.05;
        const x = (index - (data.length - 1) / 2) * jarak;

        return (
          <group key={item.label} position={[x, 0, 0]}>
            <mesh
              position={[0, tinggi / 2, 0]}
              onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onHover({ label: item.label, nilai: item.nilai });
              }}
              onPointerOut={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onHover(null);
              }}
            >
              <boxGeometry args={[0.82, tinggi, 0.82]} />
              <meshStandardMaterial
                color={warnaBatang}
                roughness={0.42}
                metalness={0.08}
                emissive={warnaBatang}
                emissiveIntensity={0.12}
              />
            </mesh>
            {/* Puncak batang lebih terang — memberi kesan gradasi vertikal. */}
            <mesh position={[0, tinggi - 0.02, 0]}>
              <boxGeometry args={[0.84, 0.06, 0.84]} />
              <meshStandardMaterial
                color="#ffffff"
                roughness={0.3}
                metalness={0.1}
                emissive={warnaBatang}
                emissiveIntensity={0.5}
                transparent
                opacity={0.85}
              />
            </mesh>
            {/* Label kategori di bawah batang */}
            <Text
              position={[0, -0.28, 0.55]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.24}
              color={MODERN.textMuted}
              anchorX="center"
              anchorY="top"
              maxWidth={1.6}
            >
              {item.label.length > 18 ? `${item.label.slice(0, 17)}…` : item.label}
            </Text>
            {/* Nilai di atas batang — selalu menghadap kamera */}
            <Html position={[0, tinggi + 0.14, 0]} center distanceFactor={8}>
              <Box
                sx={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: MODERN.text,
                  background: 'rgba(255,255,255,0.94)',
                  border: `1px solid ${MODERN.border}`,
                  borderRadius: '6px',
                  boxShadow: MODERN_SHADOW.sm,
                  px: '6px',
                  py: '2px',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                }}
              >
                {format(item.nilai)}
              </Box>
            </Html>
          </group>
        );
      })}

      {/* Lantai panggung */}
      <mesh position={[0, -0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[data.length * jarak + 3, 5]} />
        <meshStandardMaterial color={MODERN.surface} roughness={0.95} />
      </mesh>

      {/* Garis bantu lantai — penanda skala tanpa sumbu 3D yang ramai. */}
      {garisGrid.map((offset) => (
        <mesh
          key={`g-${offset}`}
          position={[offset, -0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.012, 5]} />
          <meshBasicMaterial color={MODERN.border} />
        </mesh>
      ))}

      <OrbitControls
        enablePan={false}
        minDistance={4}
        maxDistance={22}
        maxPolarAngle={Math.PI / 2.05}
        autoRotate={false}
      />
      {/* Pencahayaan studio: key + fill + rim + ambient lembut. */}
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#E2E8F0', 0.6]} />
      <directionalLight position={[4, 8, 6]} intensity={1.35} />
      <directionalLight position={[-5, 4, -4]} intensity={0.45} />
      <directionalLight position={[0, 3, -8]} intensity={0.3} />
    </group>
  );
}

/**
 * Chart 3D Report Center.
 *
 * @param data    Data batang.
 * @param warna   Warna batang.
 * @param format  Pemformat angka.
 * @param tinggi  Tinggi area (px).
 */
export function Chart3DBar({
  data,
  warna = MODERN.primary,
  format,
  tinggi = 340,
}: {
  data: Batang3D[];
  warna?: string;
  format: (nilai: number) => string;
  tinggi?: number;
}) {
  /** Teks tooltip aktif. */
  const [hover, setHover] = useState<{ label: string; nilai: number } | null>(null);

  /** WebGL tersedia? */
  const [webgl, setWebgl] = useState(true);

  // Deteksi WebGL sekali saat mount.
  useEffect(() => {
    setWebgl(dukungWebGL());
  }, []);

  if (!webgl) {
    return (
      <Box
        sx={{
          height: tinggi,
          display: 'grid',
          placeItems: 'center',
          border: `1px solid ${MODERN.border}`,
          borderRadius: '10px',
          background: MODERN.surfaceMuted,
          color: MODERN.textMuted,
          fontSize: 12.5,
          textAlign: 'center',
          px: 3,
        }}
      >
        WebGL tidak tersedia — chart 3D tak dapat ditampilkan.
      </Box>
    );
  }

  return (
    <Box
      sx={{
        position: 'relative',
        height: tinggi,
        border: `1px solid ${MODERN.border}`,
        borderRadius: '10px',
        overflow: 'hidden',
        background: MODERN.surfaceMuted,
      }}
    >
      <Canvas camera={{ position: [0, 4.5, 8], fov: 45 }} dpr={[1, 2]}>
        <Suspense fallback={null}>
          <SceneBatang data={data} warna={warna} format={format} onHover={setHover} />
        </Suspense>
      </Canvas>

      {/* Tooltip hover — dirender sebagai HTML di atas canvas (bukan di
          dalam scene) supaya teksnya tajam di semua DPI. */}
      {hover ? (
        <Box
          sx={{
            position: 'absolute',
            top: 10,
            left: 10,
            bgcolor: MODERN.surface,
            border: `1px solid ${MODERN.border}`,
            borderRadius: '8px',
            boxShadow: MODERN_SHADOW.md,
            px: '10px',
            py: '6px',
            pointerEvents: 'none',
          }}
        >
          <Typography
            sx={{ fontSize: 11.5, fontWeight: 600, color: MODERN.text, lineHeight: 1.35 }}
          >
            {hover.label}
          </Typography>
          <Typography
            sx={{
              fontSize: 14,
              fontWeight: 700,
              color: MODERN.text,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1.3,
            }}
          >
            {format(hover.nilai)}
          </Typography>
        </Box>
      ) : (
        <Typography
          sx={{
            position: 'absolute',
            bottom: 8,
            right: 10,
            fontSize: 10.5,
            color: MODERN.textMuted,
            background: 'rgba(255,255,255,0.78)',
            borderRadius: '6px',
            px: '6px',
            py: '2px',
            pointerEvents: 'none',
          }}
        >
          Seret untuk memutar · scroll untuk zoom
        </Typography>
      )}
    </Box>
  );
}
