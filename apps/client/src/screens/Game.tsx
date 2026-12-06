import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { Table3D } from '../game/Table3D';
import { Board2D } from '../game/Board2D';
import { Hud } from '../game/Hud';
import { useStore } from '../store';
import { TableBoundary } from '../ui/TableBoundary';

export function Game() {
  const select = useStore((s) => s.select);
  const viewMode = useStore((s) => s.viewMode);
  const flat = viewMode === '2d';
  return (
    <div className={`game view-${viewMode}`}>
      {/*
        The 3D canvas stays mounted in 2D mode, hidden and paused. Unmounting it would tear down
        drei's <Html> seat labels mid-render (React throws on that), and keeping it makes switching
        back instant.
      */}
      <div className="stage3d" style={flat ? { visibility: 'hidden', pointerEvents: 'none' } : undefined} aria-hidden={flat}>
        <TableBoundary>
          <Canvas
            shadows
            dpr={[1, 2]}
            frameloop={flat ? 'never' : 'always'}
            camera={{ fov: 40, near: 0.5, far: 200, position: [0, 18, 12] }}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
            onPointerMissed={() => select(null)}
          >
            <Suspense fallback={null}>
              <Table3D cinematic={viewMode === 'cinematic'} />
            </Suspense>
          </Canvas>
        </TableBoundary>
      </div>
      {flat && <Board2D />}
      <Hud />
    </div>
  );
}
