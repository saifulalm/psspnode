import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Edges, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { ATRIUM } from './atriumTokens';

/**
 * Scene three.js kampus PSSP — model massing arsitektural dari primitif.
 *
 * Tidak ada file GLB: seluruh massa dibentuk dari balok + garis tepi, jadi
 * ringan (tanpa unduhan aset) dan tetap terbaca sebagai kampus: aula
 * utama berkolom, dua sayap, menara perpustakaan, plaza, dan pepohonan.
 */

/** Satu massa bangunan. */
interface BlokProps {
  position: [number, number, number];
  size: [number, number, number];
  /** Warna atap lebih terang agar massa terpisah dari latar. */
  atap?: boolean;
  /** Strip lampu aksen di tepi atas. */
  aksen?: boolean;
}

/** Balok bangunan dengan garis tepi tipis. */
function Blok({ position, size, atap = false, aksen = false }: BlokProps) {
  const [w, h, d] = size;

  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial
          color={atap ? ATRIUM.modelRoof : ATRIUM.modelBase}
          roughness={0.62}
          metalness={0.18}
        />
        <Edges threshold={20} color={ATRIUM.accentLine} />
      </mesh>

      {/* Jendela: satu strip tipis di tiap fasad depan-belakang. */}
      <mesh position={[0, h * 0.12, d / 2 + 0.006]}>
        <planeGeometry args={[w * 0.68, h * 0.34]} />
        <meshStandardMaterial
          color={ATRIUM.accent}
          emissive={ATRIUM.accent}
          emissiveIntensity={0.55}
          transparent
          opacity={0.32}
        />
      </mesh>
      <mesh position={[0, h * 0.12, -d / 2 - 0.006]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w * 0.68, h * 0.34]} />
        <meshStandardMaterial
          color={ATRIUM.accent}
          emissive={ATRIUM.accent}
          emissiveIntensity={0.4}
          transparent
          opacity={0.22}
        />
      </mesh>

      {aksen ? (
        <mesh position={[0, h / 2 + 0.015, 0]}>
          <boxGeometry args={[w * 0.9, 0.018, d * 0.9]} />
          <meshStandardMaterial
            color={ATRIUM.accent}
            emissive={ATRIUM.accent}
            emissiveIntensity={1.4}
          />
        </mesh>
      ) : null}
    </group>
  );
}

/** Deretan kolom serambi aula utama. */
function Serambi() {
  const kolom = useMemo(
    () => Array.from({ length: 7 }, (_, i) => -2.55 + i * 0.62),
    [],
  );

  return (
    <group position={[0, 0.6, 1.22]}>
      {kolom.map((x) => (
        <mesh key={x} position={[x, 0, 0]} castShadow>
          <boxGeometry args={[0.075, 1.2, 0.075]} />
          <meshStandardMaterial color={ATRIUM.modelRoof} roughness={0.5} />
          <Edges threshold={20} color="rgba(125,211,252,0.30)" />
        </mesh>
      ))}
      {/* Balok atap serambi. */}
      <mesh position={[0, 0.63, 0]} castShadow>
        <boxGeometry args={[4.42, 0.06, 0.36]} />
        <meshStandardMaterial color={ATRIUM.modelRoof} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** Pohon bundar sederhana di tepi plaza. */
function Pohon({ position, skala = 1 }: { position: [number, number, number]; skala?: number }) {
  return (
    <group position={position} scale={skala}>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.032, 0.32, 6]} />
        <meshStandardMaterial color="#173F47" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.17, 12, 10]} />
        <meshStandardMaterial color="#1F4F49" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** Cincin lantai plaza. */
function Plaza() {
  const cincin = useMemo(
    () => [1.25, 2.1, 3.0].map((r) => ({ radius: r, points: 96 })),
    [],
  );

  return (
    <group>
      {cincin.map(({ radius, points }) => (
        <mesh
          key={radius}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.012, 2.15]}
        >
          <ringGeometry args={[radius, radius + 0.006, points]} />
          <meshBasicMaterial color={ATRIUM.accent} transparent opacity={0.14} />
        </mesh>
      ))}
    </group>
  );
}

/** Scene kampus lengkap. */
export function CampusScene({ autoRotate }: { autoRotate: boolean }) {
  const grup = useRef<THREE.Group>(null);
  const { gl } = useThree();

  useMemo(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
  }, [gl]);

  // Napas vertikal sangat halus pada grup panggung (≤1 cm dunia).
  useFrame((state) => {
    if (!grup.current || !autoRotate) return;
    grup.current.position.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.012;
  });

  return (
    <>
      <color attach="background" args={[ATRIUM.stage]} />
      <fogExp2 attach="fog" args={[ATRIUM.stage, 0.055]} />

      <ambientLight intensity={0.55} color="#C9DCD8" />
      <directionalLight
        position={[6, 9, 5]}
        intensity={1.5}
        color="#F3EDE0"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-5, 3, -3]} intensity={18} color={ATRIUM.accent} distance={14} />
      <pointLight position={[4, 1.2, 4]} intensity={8} color="#7FD1DE" distance={9} />

      <group ref={grup}>
        {/* Panggung / tapak bangunan. */}
        <mesh position={[0, -0.14, 0]} receiveShadow>
          <boxGeometry args={[11, 0.28, 7.6]} />
          <meshStandardMaterial color="#0B3038" roughness={0.9} />
          <Edges threshold={20} color={ATRIUM.borderStrong} />
        </mesh>

        {/* Lawn gelap. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
          <planeGeometry args={[10.6, 7.2]} />
          <meshStandardMaterial color={ATRIUM.modelLawn} roughness={1} />
        </mesh>

        {/* Jalan masuk. */}
        <mesh position={[0, 0.02, 2.35]} receiveShadow>
          <boxGeometry args={[0.7, 0.02, 2.5]} />
          <meshStandardMaterial color="#124750" roughness={0.8} />
        </mesh>

        {/* Aula utama + serambi. */}
        <Blok position={[0, 0.78, -0.35]} size={[3.5, 1.56, 2.1]} atap aksen />
        <Serambi />

        {/* Sayap kiri (perpustakaan) & kanan (laboratorium). */}
        <Blok position={[-3.45, 0.46, -0.75]} size={[2.3, 0.92, 1.7]} />
        <Blok position={[3.3, 0.5, -0.95]} size={[2.1, 1.0, 1.8]} atap />
        <Blok position={[-3.45, 1.0, -0.75]} size={[1.3, 0.16, 1.0]} atap aksen />
        <Blok position={[3.3, 1.08, -0.95]} size={[1.1, 0.14, 0.9]} atap />

        {/* Menara. */}
        <Blok position={[2.2, 1.75, 0.55]} size={[0.82, 3.1, 0.82]} atap aksen />

        {/* Kios informasi di plaza. */}
        <Blok position={[-1.5, 0.32, 2.05]} size={[0.9, 0.62, 0.9]} atap />

        <Plaza />

        <Pohon position={[-4.55, 0, 1.85]} />
        <Pohon position={[-4.0, 0, 2.5]} skala={0.8} />
        <Pohon position={[4.55, 0, 1.7]} skala={0.9} />
        <Pohon position={[4.95, 0, 2.4]} skala={1.1} />
        <Pohon position={[-2.4, 0, 3.0]} skala={0.75} />
      </group>

      <ContactShadows
        position={[0, 0.02, 0]}
        opacity={0.55}
        scale={16}
        blur={2.6}
        far={3}
        color="#000000"
      />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        enableDamping
        dampingFactor={0.06}
        autoRotate={autoRotate}
        autoRotateSpeed={0.45}
        minPolarAngle={0.62}
        maxPolarAngle={1.36}
        target={[0, 0.85, 0]}
      />
    </>
  );
}
