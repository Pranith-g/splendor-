import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Table3D } from '../game/Table3D';
import { Hud } from '../game/Hud';
import { useStore } from '../store';
import { TableBoundary } from '../ui/TableBoundary';

export function Game() {
  const select = useStore((s) => s.select);
  return (
    <div className="game">
      <TableBoundary>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ fov: 40, near: 0.5, far: 200, position: [0, 18, 12] }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          onPointerMissed={() => select(null)}
        >
          <Suspense fallback={null}>
            <Table3D />
          </Suspense>
        </Canvas>
      </TableBoundary>
      <Hud />
    </div>
  );
}
