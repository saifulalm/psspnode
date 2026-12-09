import { useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { PETA } from '../../../theme/petaTenang';
import { lonLatToVector3, type GeoProvince } from './geo';
import type { ProvinceMarker } from './markers';

/**
 * Scene globe 3D Indonesia — panggung kertas "Peta Tenang".
 *
 * Komponen ini HANYA dirender di browser sungguhan (WebGL tersedia). Di
 * lingkungan test, `GlobeCanvas` memakai fallback 2D.
 *
 * Lapisan visual (dari belakang): bola kertas, garis lintang/bujur, outline
 * provinsi, lalu pilar data yang bisa diklik. Panggungnya sengaja tanpa
 * bintang — globe ini dibaca sebagai maket kertas, sama seperti peta datar
 * Sebaran Siswa, bukan sebagai outer space.
 */

/** Props IndonesiaGlobe. */
export interface IndonesiaGlobeProps {
  /** Outline provinsi (dari GeoJSON). */
  provinces: GeoProvince[];
  /** Marker data per provinsi. */
  markers: ProvinceMarker[];
  /** Nama provinsi yang sedang dipilih (diberi sorotan). */
  selected: string;
  /** Dipanggil saat marker diklik. */
  onSelect: (nama: string) => void;
  /** Auto-rotate aktif? */
  autoRotate: boolean;
}

/** Radius bola globe. */
const RADIUS = 1;

/** Warna panggung globe — seluruhnya dari token "Peta Tenang". */
const PANGGUNG = {
  latar: PETA.mapSea,
  bola: PETA.mapLand,
  kisi: PETA.mapGrid,
  ekuator: PETA.mapEquator,
  pilarMati: PETA.borderStrong,
  garis: PETA.accent,
  garisAktif: PETA.accentDark,
} as const;

/**
 * Posisi kamera awal.
 *
 * Globe radius 1 dengan kamera di z = 2.6 → sudut pandang terlalu jauh,
 * Indonesia (yang hanya mencakup ~20° lintang) tampil sangat kecil.
 * Kamera Closer + fov lebih sempit membuat Indonesia terbaca jelas.
 */
const KAMERA_POSISI: [number, number, number] = [1.1, 0.85, 2.1];

/** Garis lintang & bujur tipis sebagai acuan bola. */
function Kisi() {
  const lintang = useMemo(
    () =>
      [-60, -30, 0, 30, 60].map((lat) => {
        const radius = Math.cos((lat * Math.PI) / 180) * RADIUS * 1.001;
        const y = Math.sin((lat * Math.PI) / 180) * RADIUS * 1.001;
        return Array.from({ length: 97 }, (_, i) => {
          const sudut = (i / 96) * Math.PI * 2;
          return [Math.cos(sudut) * radius, y, Math.sin(sudut) * radius] as [number, number, number];
        });
      }),
    [],
  );

  const bujur = useMemo(
    () =>
      Array.from({ length: 12 }, (_, k) => {
        const sudut = (k / 12) * Math.PI * 2;
        return Array.from({ length: 49 }, (_, i) => {
          const phi = -Math.PI / 2 + (i / 48) * Math.PI;
          const r = Math.cos(phi) * RADIUS * 1.001;
          return [Math.cos(sudut) * r, Math.sin(phi) * RADIUS * 1.001, Math.sin(sudut) * r] as [
            number,
            number,
            number,
          ];
        });
      }),
    [],
  );

  return (
    <group>
      {lintang.map((garis, i) => {
        // Ekuator sedikit lebih tegas — acuan membaca posisi Indonesia.
        const ekuator = i === 2;
        return (
          <Line
            key={`lat-${i}`}
            points={garis}
            color={ekuator ? PANGGUNG.ekuator : PANGGUNG.kisi}
            lineWidth={ekuator ? 0.9 : 0.6}
            transparent
            opacity={ekuator ? 0.9 : 0.75}
          />
        );
      })}
      {bujur.map((garis, i) => (
        <Line
          key={`lon-${i}`}
          points={garis}
          color={PANGGUNG.kisi}
          lineWidth={0.6}
          transparent
          opacity={0.6}
        />
      ))}
    </group>
  );
}

/** Pilar data per provinsi. */
function PilarData({
  markers,
  selected,
  onSelect,
}: {
  markers: ProvinceMarker[];
  selected: string;
  onSelect: (nama: string) => void;
}) {
  const [hover, setHover] = useState('');
  const maksTinggi = markers.reduce((maks, marker) => Math.max(maks, marker.tinggi), 0);

  return (
    <group>
      {markers.map((marker) => {
        const aktif = marker.nama === selected;
        const disorot = hover === marker.nama;
        // Skala relatif terhadap PENERIMA TERBANYAK: pilar tertinggi tepat
        // 0,20 × radius bumi, sisanya mengecil proporsional. Sebelumnya semua
        // pilar nyaris sama tinggi (lantai 0,045) sehingga keunggulan provinsi
        // teratas tidak terbaca di globe.
        const rasio = maksTinggi > 0 ? marker.tinggi / maksTinggi : 0;
        const tinggi = RADIUS * (0.03 + 0.17 * rasio);
        const teratas = marker.tinggi > 0 && marker.tinggi === maksTinggi;
        const arah = new THREE.Vector3(...marker.position).normalize();
        const tengah = arah.clone().multiplyScalar(RADIUS + tinggi / 2);
        const ujung = arah.clone().multiplyScalar(RADIUS + tinggi);

        return (
          <group key={marker.nama}>
            {/* Pilar menjulur keluar dari permukaan bola. */}
            <mesh
              position={tengah}
              quaternion={new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, 1, 0),
                arah,
              )}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(marker.nama);
              }}
              onPointerOver={(event) => {
                event.stopPropagation();
                setHover(marker.nama);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHover('');
                document.body.style.cursor = '';
              }}
            >
              <cylinderGeometry args={[0.007 + 0.004 * rasio, 0.01 + 0.005 * rasio, tinggi, 10]} />
              <meshStandardMaterial
                color={aktif || disorot ? marker.warna : PANGGUNG.pilarMati}
                roughness={0.6}
                metalness={0}
              />
            </mesh>

            {/* Kepala pilar — sasaran klik yang lebih besar. */}
            <mesh
              position={ujung}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(marker.nama);
              }}
              onPointerOver={(event) => {
                event.stopPropagation();
                setHover(marker.nama);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHover('');
                document.body.style.cursor = '';
              }}
            >
              <sphereGeometry
                args={[aktif ? 0.042 : disorot ? 0.036 : teratas ? 0.034 : 0.03, 18, 18]}
              />
              <meshStandardMaterial
                color={marker.warna}
                roughness={aktif ? 0.35 : 0.55}
                metalness={0}
              />
            </mesh>

            {/* Penanda penerima terbanyak (dan provinsi terpilih): label
                numerik melayang supaya angka teratas langsung terbaca, bukan
                hanya dari tinggi pilar. */}
            {teratas || aktif ? (
              <Html
                position={ujung.clone().multiplyScalar(1.16)}
                center
                distanceFactor={6}
                zIndexRange={[30, 0]}
                style={{ pointerEvents: 'none' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 9px',
                    borderRadius: 999,
                    background: PETA.surface,
                    border: `1px solid ${PETA.borderStrong}`,
                    boxShadow: '0 6px 18px rgba(27,26,23,0.16)',
                    color: PETA.text,
                    fontSize: 11,
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{marker.nama}</span>
                  <strong style={{ color: PETA.accentDark }}>
                    {new Intl.NumberFormat('id-ID').format(marker.nilai)}
                  </strong>
                  {teratas ? (
                    <span
                      style={{
                        fontSize: 8.5,
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: PETA.accentDark,
                      }}
                    >
                      terbanyak
                    </span>
                  ) : null}
                </div>
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Warna dirender apa adanya.
 *
 * ACES tone mapping mencuci palet kertas menjadi abu-abu pucat; tanpa tone
 * mapping, warna globe sama persis dengan token peta.
 */
function WarnaApaAdanya() {
  const { gl } = useThree();
  useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
  }, [gl]);
  return null;
}

/**
 * Scene globe 3D Indonesia.
 *
 * @param props Props komponen.
 */
export function IndonesiaGlobe({
  provinces,
  markers,
  selected,
  onSelect,
  autoRotate,
}: IndonesiaGlobeProps) {
  // Garis outline tiap provinsi — dikonversi ke koordinat 3D.
  // `Line` dari drei menerima satu array titik datar (bukan array bersarang),
  // jadi setiap ring diratakan lalu digabung.
  const garisProvinsi = useMemo(
    () =>
      provinces.map((provinsi) => ({
        name: provinsi.name,
        points: provinsi.rings.flatMap((polygon) =>
          polygon.flatMap((ring) =>
            ring.map((titik) => lonLatToVector3(titik[0], titik[1], RADIUS * 1.003)),
          ),
        ),
      })),
    [provinces],
  );

  return (
    <Canvas camera={{ position: KAMERA_POSISI, fov: 50 }} dpr={[1, 2]}>
      <color attach="background" args={[PANGGUNG.latar]} />
      <WarnaApaAdanya />

      {/* Cahaya rata seperti kertas di bawah lampu meja, bukan sorotan panggung. */}
      <ambientLight intensity={1.35} color="#FFFFFF" />
      <directionalLight position={[2.4, 3, 2.2]} intensity={0.35} color="#FFFFFF" />
      <directionalLight position={[-2, -1, -1.4]} intensity={0.12} color="#E8DFCB" />

      {/* Bola kertas sebagai badan globe. */}
      <mesh>
        <sphereGeometry args={[RADIUS, 64, 64]} />
        <meshStandardMaterial color={PANGGUNG.bola} roughness={1} metalness={0} />
      </mesh>

      <Kisi />

      {/* Outline provinsi Indonesia. */}
      {garisProvinsi.map((garis) => (
        <Line
          key={garis.name}
          points={garis.points}
          color={selected === garis.name ? PANGGUNG.garisAktif : PANGGUNG.garis}
          lineWidth={selected === garis.name ? 1.6 : 0.9}
          transparent
          opacity={selected === garis.name ? 1 : 0.6}
        />
      ))}

      <PilarData markers={markers} selected={selected} onSelect={onSelect} />

      <OrbitControls
        enablePan={false}
        enableDamping
        autoRotate={autoRotate}
        autoRotateSpeed={0.45}
        minDistance={1.5}
        maxDistance={4.2}
        minPolarAngle={0.45}
        maxPolarAngle={2.1}
      />
    </Canvas>
  );
}
