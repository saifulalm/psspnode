import { Suspense, useEffect, useMemo, useState } from 'react';
import { Box, IconButton, Slider, Tooltip, Typography } from '@mui/material';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import { MODERN, MODERN_SHADOW } from '../../../theme/modernTokens';
import type { HasilPivot } from '../reportData';

/**
 * Chart 4D Waktu Report Center (R28) — three.js lewat React Three Fiber.
 *
 * Bentuk 4D di sini: matriks pivot `baris × kolom` dibaca sebagai volume
 * 3D yang bergerak sepanjang waktu.
 * - sumbu X = entitas (label baris pivot),
 * - sumbu Y = nilai metrik (tinggi batang),
 * - sumbu Z = periode (nilai kolom pivot).
 *
 * Kolom pivot diperlakukan sebagai sumbu waktu HANYA bila kolomnya bertipe
 * `tahun`/`tanggal`. Kolom kategori biasa diperlakukan sebagai "waktu"
 * diskret juga, tapi labelnya ditampilkan apa adanya — tidak ada asumsi
 * kronologis.
 *
 * Server tetap mengirim angka final; client HANYA memformat dan memvisual.
 * Sel `null` = tak ada baris ⇒ batang tak digambar (bukan tinggi 0).
 */

/** Data satu batang 4D. */
export interface Batang4D {
  /** Label entitas (sumbu X). */
  entitas: string;
  /** Label periode (sumbu Z). */
  periode: string;
  /** Indeks kolom pivot. */
  indeksKolom: number;
  /** Indeks baris pivot. */
  indeksBaris: number;
  /** Nilai metrik. */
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
 * Ubah matriks pivot menjadi daftar batang 4D.
 *
 * Hanya sel yang punya angka (bukan `null`) yang jadi batang — `null`
 * berarti tak ada baris, bukan nilai nol.
 *
 * @param hasil Hasil pivot dari server.
 */
export function batangDariPivot(hasil: HasilPivot): Batang4D[] {
  const labelKolom = hasil.kolom[0]?.nilai ?? [];
  // Tanpa dimensi kolom, `sel[0]` berisi agregat per baris — bukan
  // matriks waktu. Tak ada sumbu Z ⇒ tak ada batang 4D.
  if (labelKolom.length === 0) return [];
  const batang: Batang4D[] = [];
  hasil.baris.forEach((baris, indeksBaris) => {
    baris.sel[0]?.forEach((nilai, indeksKolom) => {
      if (nilai === null || nilai === undefined) return;
      batang.push({
        entitas: baris.nilai.join(' · '),
        periode: labelKolom[indeksKolom] ?? String(indeksKolom + 1),
        indeksKolom,
        indeksBaris,
        nilai,
      });
    });
  });
  return batang;
}

/**
 * Scene 4D — volume batang yang bergerak sepanjang waktu.
 *
 * @param batang       Daftar batang.
 * @param labelKolom   Label tiap kolom pivot.
 * @param frame        Indeks kolom yang sedang aktif (sorotan).
 * @param warna        Warna batang.
 * @param format       Pemformat angka untuk tooltip.
 * @param onHover      Dipanggil saat baris di-hover.
 */
function SceneWaktu({
  batang,
  labelKolom,
  frame,
  warna,
  format,
  onHover,
}: {
  batang: Batang4D[];
  labelKolom: string[];
  frame: number;
  warna: string;
  format: (nilai: number) => string;
  onHover: (info: { label: string; nilai: number } | null) => void;
}) {
  /** Nilai terbesar — penskalaan tinggi batang. */
  const maks = useMemo(
    () => Math.max(1, ...batang.map((item) => Math.abs(item.nilai))),
    [batang],
  );

  /** Jarak antar entitas (sumbu X). */
  const jarakX = 1.15;

  /** Jarak antar periode (sumbu Z). */
  const jarakZ = 1.15;

  /** Jumlah entitas unik. */
  const jumlahEntitas = useMemo(
    () => new Set(batang.map((item) => item.indeksBaris)).size,
    [batang],
  );

  /** Warna batang aktif (frame) — diglorakan. */
  const warnaAktif = useMemo(() => new THREE.Color(warna), [warna]);

  /** Warna batang bukan-frame — diredupkan. */
  const warnaRedup = useMemo(
    () => new THREE.Color(warna).lerp(new THREE.Color(MODERN.surface), 0.55),
    [warna],
  );

  return (
    <group>
      {batang.map((item) => {
        const tinggi = (Math.abs(item.nilai) / maks) * 4 + 0.05;
        const x = (item.indeksBaris - (jumlahEntitas - 1) / 2) * jarakX;
        const z = (item.indeksKolom - (labelKolom.length - 1) / 2) * jarakZ;
        const aktif = item.indeksKolom === frame;
        const warna = aktif ? warnaAktif : warnaRedup;

        return (
          <group key={`${item.indeksBaris}-${item.indeksKolom}`} position={[x, 0, z]}>
            <mesh
              position={[0, tinggi / 2, 0]}
              onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onHover({ label: `${item.entitas} · ${item.periode}`, nilai: item.nilai });
              }}
              onPointerOut={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onHover(null);
              }}
            >
              <boxGeometry args={[0.8, tinggi, 0.8]} />
              <meshStandardMaterial
                color={warna}
                roughness={0.35}
                metalness={0.15}
                emissive={warnaAktif}
                emissiveIntensity={aktif ? 0.28 : 0.05}
              />
            </mesh>
            {/* Label entitas di bawah batang pada sumbu X */}
            <Text
              position={[0, -0.3, 0.55]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.2}
              color={MODERN.textMuted}
              anchorX="center"
              anchorY="top"
              maxWidth={1.5}
            >
              {item.entitas.length > 16 ? `${item.entitas.slice(0, 15)}…` : item.entitas}
            </Text>
            {/* Label periode pada sumbu Z */}
            <Text
              position={[0.95, 0.02, 0]}
              rotation={[0, Math.PI / 2, 0]}
              fontSize={0.2}
              color={aktif ? MODERN.text : MODERN.textMuted}
              anchorX="center"
              anchorY="middle"
            >
              {item.periode}
            </Text>
            {aktif ? (
              <Html position={[0, tinggi + 0.12, 0]} center distanceFactor={8}>
                <Box
                  sx={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: MODERN.text,
                    background: 'rgba(255,255,255,0.92)',
                    border: `1px solid ${MODERN.border}`,
                    borderRadius: '4px',
                    px: '5px',
                    py: '1px',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                  }}
                >
                  {format(item.nilai)}
                </Box>
              </Html>
            ) : null}
          </group>
        );
      })}

      {/* Lantai panggung — penanda frame aktif (garis Z) */}
      <mesh
        position={[
          0,
          -0.03,
          (frame - (labelKolom.length - 1) / 2) * jarakZ,
        ]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[jumlahEntitas * jarakX + 2, 1.1]} />
        <meshBasicMaterial color={MODERN.primary} transparent opacity={0.12} />
      </mesh>

      <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry
          args={[jumlahEntitas * jarakX + 2, labelKolom.length * jarakZ + 2]}
        />
        <meshStandardMaterial color={MODERN.surface} roughness={0.9} />
      </mesh>

      <OrbitControls
        enablePan={false}
        minDistance={4}
        maxDistance={26}
        maxPolarAngle={Math.PI / 2.05}
      />
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 8, 6]} intensity={1.1} />
      <directionalLight position={[-5, 4, -4]} intensity={0.4} />
    </group>
  );
}

/**
 * Chart 4D Waktu Report Center.
 *
 * @param hasil         Hasil pivot dari server.
 * @param format        Pemformat angka.
 * @param tinggi        Tinggi area canvas (px).
 * @param labelBahasa  Label bahasa aktif (untuk teks bantuan).
 */
export function ChartWaktu4D({
  hasil,
  format,
  tinggi = 340,
}: {
  hasil: HasilPivot;
  format: (nilai: number) => string;
  tinggi?: number;
  labelBahasa?: 'id' | 'en';
}) {
  /** Teks tooltip aktif. */
  const [hover, setHover] = useState<{ label: string; nilai: number } | null>(null);

  /** WebGL tersedia? */
  const [webgl, setWebgl] = useState(true);

  /** Frame (indeks kolom) yang sedang aktif. */
  const [frame, setFrame] = useState(0);

  /** Animasi berjalan? */
  const [main, setMain] = useState(false);

  /** Label kolom pivot (sumbu waktu). */
  const labelKolom = useMemo(() => hasil.kolom[0]?.nilai ?? [], [hasil]);

  /** Batang 4D dari matriks pivot. */
  const batang = useMemo(() => batangDariPivot(hasil), [hasil]);

  // Deteksi WebGL sekali saat mount.
  useEffect(() => {
    setWebgl(dukungWebGL());
  }, []);

  // Animasi waktu: majukan frame tiap detik saat `main` aktif.
  useEffect(() => {
    if (!main || labelKolom.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setFrame((sekarang) => (sekarang + 1) % labelKolom.length);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [main, labelKolom.length]);

  // Data berubah ⇒ frame kembali ke awal.
  useEffect(() => {
    setFrame(0);
  }, [hasil]);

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
        WebGL tidak tersedia — chart 4D tak dapat ditampilkan.
      </Box>
    );
  }

  if (labelKolom.length === 0) return null;

  const bisaMain = labelKolom.length > 1;

  return (
    <Box>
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
        <Canvas camera={{ position: [0, 5, 9], fov: 45 }} dpr={[1, 2]}>
          <Suspense fallback={null}>
            <SceneWaktu
              batang={batang}
              labelKolom={labelKolom}
              frame={frame}
              warna={MODERN.primary}
              format={format}
              onHover={setHover}
            />
          </Suspense>
        </Canvas>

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
              sx={{
                fontSize: 11.5,
                fontWeight: 600,
                color: MODERN.text,
                lineHeight: 1.35,
              }}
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

      {/* Kontrol waktu: slider + tombol play/pause */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          mt: 1,
          px: 0.5,
        }}
      >
        <Tooltip title={main ? 'Jeda animasi' : 'Putar animasi waktu'}>
          <span>
            <IconButton
              size="small"
              disabled={!bisaMain}
              onClick={() => setMain((v) => !v)}
              aria-label={main ? 'Jeda animasi' : 'Putar animasi waktu'}
            >
              {main ? '❚❚' : '▶'}
            </IconButton>
          </span>
        </Tooltip>
        <Slider
          size="small"
          min={0}
          max={Math.max(0, labelKolom.length - 1)}
          value={Math.min(frame, labelKolom.length - 1)}
          onChange={(_event, nilai) => {
            setMain(false);
            setFrame(nilai as number);
          }}
          valueLabelDisplay="auto"
          valueLabelFormat={(nilai) => labelKolom[nilai] ?? String(nilai)}
          aria-label="Sumbu waktu"
          sx={{ maxWidth: 320 }}
        />
        <Typography sx={{ fontSize: 12, color: MODERN.text, minWidth: 72 }}>
          {labelKolom[Math.min(frame, labelKolom.length - 1)] ?? '—'}
        </Typography>
      </Box>
    </Box>
  );
}