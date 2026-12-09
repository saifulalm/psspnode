import { useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Edges, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { ATRIUM } from './atriumTokens';

/**
 * Scene "atrium fakultas" — setiap universitas menjadi satu menara:
 * podium + satu slab per jurusan. Slab terpilih menyala dan terangkat
 * sedikit, sehingga katalog di sebelahnya punya padanan visual langsung.
 * Semua data berasal dari API; tidak ada aset 3D yang diunduh.
 */

/** Universitas beserta jurusannya (bentuk ringkas dari API). */
export interface AtriumKampus {
  id: number;
  nama: string;
  jurusan: { id: number; jurusan: string }[];
}

/** Props scene. */
export interface FacultyAtriumSceneProps {
  kampus: AtriumKampus[];
  jurusanTerpilih: number | null;
  onPilih: (kampus: AtriumKampus, jurusan: { id: number; jurusan: string }) => void;
  autoRotate: boolean;
}

const MAKS_SLAB = 8;

/** Satu menara universitas. */
function Menara({
  grup,
  posisi,
  jurusanTerpilih,
  onPilih,
  terpilih,
}: {
  grup: AtriumKampus;
  posisi: [number, number, number];
  jurusanTerpilih: number | null;
  onPilih: FacultyAtriumSceneProps['onPilih'];
  terpilih: boolean;
}) {
  const [hover, setHover] = useState(false);
  const slabs = grup.jurusan.slice(0, MAKS_SLAB);

  return (
    <group position={posisi}>
      {/* Podium. */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[1.32, 0.12, 1.32]} />
        <meshStandardMaterial color="#0B3038" roughness={0.9} />
        <Edges threshold={20} color={terpilih ? ATRIUM.accent : ATRIUM.borderStrong} />
      </mesh>

      {/* Tiang inti. */}
      <mesh position={[0, 0.2 + slabs.length * 0.09, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.4 + slabs.length * 0.18, 8]} />
        <meshStandardMaterial
          color={ATRIUM.accent}
          emissive={ATRIUM.accent}
          emissiveIntensity={terpilih || hover ? 1.2 : 0.45}
        />
      </mesh>

      {/* Slab per jurusan. */}
      {slabs.map((item, i) => {
        const aktif = item.id === jurusanTerpilih;
        return (
          <mesh
            key={item.id}
            position={[0, 0.16 + i * 0.18 + (aktif ? 0.06 : 0), 0]}
            castShadow
            onClick={(event) => {
              event.stopPropagation();
              onPilih(grup, item);
            }}
            onPointerOver={(event) => {
              event.stopPropagation();
              setHover(true);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHover(false);
              document.body.style.cursor = '';
            }}
          >
            <boxGeometry args={[0.98 - i * 0.02, 0.07, 0.98 - i * 0.02]} />
            <meshStandardMaterial
              color={aktif ? ATRIUM.accent : hover ? '#1B5560' : '#134450'}
              emissive={ATRIUM.accent}
              emissiveIntensity={aktif ? 0.9 : 0}
              roughness={0.5}
              metalness={0.3}
            />
            <Edges threshold={20} color={aktif ? '#F3EDE0' : ATRIUM.accentLine} />
          </mesh>
        );
      })}

      {/* Penanda jumlah jurusan yang tidak muat. */}
      {grup.jurusan.length > MAKS_SLAB ? (
        <mesh position={[0, 0.18 + MAKS_SLAB * 0.18, 0]}>
          <boxGeometry args={[0.4, 0.03, 0.4]} />
          <meshStandardMaterial color={ATRIUM.faint} />
        </mesh>
      ) : null}
    </group>
  );
}

/** Scene lengkap. */
function AtriumScene({ kampus, jurusanTerpilih, onPilih, autoRotate }: FacultyAtriumSceneProps) {
  const grup = useRef<THREE.Group>(null);

  const posisi = useMemo(() => {
    const total = Math.max(kampus.length, 1);
    const rentang = Math.PI * 0.92;
    const mulai = -rentang / 2;

    return kampus.map((_, i) => {
      const sudut = total === 1 ? 0 : mulai + (rentang * i) / (total - 1);
      const radius = 3.35;
      return [
        Math.sin(sudut) * radius,
        0,
        Math.cos(sudut) * radius - 1.2,
      ] as [number, number, number];
    });
  }, [kampus]);

  const kampusTerpilih = useMemo(() => {
    if (jurusanTerpilih === null) return null;
    return kampus.find((k) => k.jurusan.some((j) => j.id === jurusanTerpilih))?.id ?? null;
  }, [kampus, jurusanTerpilih]);

  return (
    <>
      <color attach="background" args={[ATRIUM.stage]} />
      <fogExp2 attach="fog" args={[ATRIUM.stage, 0.05]} />

      <ambientLight intensity={0.6} color="#C9DCD8" />
      <directionalLight position={[5, 8, 6]} intensity={1.4} color="#F3EDE0" />
      <pointLight position={[0, 3, -4]} intensity={16} color={ATRIUM.accent} distance={12} />

      <group ref={grup}>
        {/* Cincin lantai atrium. */}
        {[2.2, 3.4, 4.6].map((radius) => (
          <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, -0.6]}>
            <ringGeometry args={[radius, radius + 0.008, 96]} />
            <meshBasicMaterial color={ATRIUM.accent} transparent opacity={0.13} />
          </mesh>
        ))}

        {kampus.map((item, i) => (
          <Menara
            key={item.id}
            grup={item}
            posisi={posisi[i]}
            jurusanTerpilih={jurusanTerpilih}
            onPilih={onPilih}
            terpilih={kampusTerpilih === item.id}
          />
        ))}
      </group>

      <ContactShadows
        position={[0, 0.01, 0]}
        opacity={0.5}
        scale={14}
        blur={2.4}
        far={3}
        color="#000000"
      />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        enableDamping
        dampingFactor={0.08}
        autoRotate={autoRotate}
        autoRotateSpeed={0.35}
        minPolarAngle={0.75}
        maxPolarAngle={1.32}
        target={[0, 0.85, -0.4]}
      />
    </>
  );
}

/**
 * Kanvas atrium fakultas.
 *
 * @param props Props scene.
 */
export function FacultyAtrium(props: FacultyAtriumSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.6]}
      camera={{ position: [0, 3.6, 8.9], fov: 38, near: 0.1, far: 40 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ touchAction: 'pan-y' }}
    >
      <AtriumScene {...props} />
    </Canvas>
  );
}
