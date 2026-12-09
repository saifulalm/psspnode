import { Canvas } from '@react-three/fiber';
import { CampusScene } from './CampusScene';

/**
 * Kanvas R3F panggung kampus.
 *
 * Modul ini (dan three.js di dalamnya) hanya dimuat lewat `lazy()` di
 * `CampusStage`, sehingga rute lain tidak mengunduh renderer 3D.
 */

/** Props kanvas kampus. */
export interface CampusCanvasProps {
  /** Label aksesibilitas kanvas. */
  label: string;
  /** Rotasi kamera otomatis. */
  autoRotate: boolean;
  /** Kontrol render loop (`never` saat di luar layar). */
  frameloop: 'always' | 'never';
}

/**
 * Kanvas kampus 3D.
 *
 * @param props Props kanvas.
 */
export function CampusCanvas({ label, autoRotate, frameloop }: CampusCanvasProps) {
  return (
    <div role="img" aria-label={label} style={{ height: '100%', width: '100%' }}>
      <Canvas
        shadows
        frameloop={frameloop}
        dpr={[1, 1.75]}
        camera={{ position: [8.2, 6.2, 9.4], fov: 34, near: 0.1, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        style={{ touchAction: 'pan-y' }}
      >
        <CampusScene autoRotate={autoRotate} />
      </Canvas>
    </div>
  );
}
