import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { prefersReducedMotion } from './motion';
import * as THREE from 'three';
import type { Vec3 } from './layout';

/**
 * Remembers where every keyed piece was last drawn. When a piece unmounts in one place
 * (a market slot) and mounts in another (your tableau) with the same key, the new one
 * starts where the old one was and flies over: card movement animates for free.
 */
const lastPos = new Map<string, THREE.Vector3>();
const lastScale = new Map<string, number>();

export function rememberPosition(id: string, pos: Vec3, scale = 1) {
  lastPos.set(id, new THREE.Vector3(...pos));
  lastScale.set(id, scale);
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const DURATION = 0.7;

interface MoverProps {
  id: string;
  to: Vec3;
  scale?: number;
  /** Where to start if this id has never been seen (e.g. a refill comes from the deck). */
  from?: Vec3;
  lift?: number;
  rotationY?: number;
  children: ReactNode;
}

export function Mover({ id, to, scale = 1, from, lift = 0, rotationY = 0, children }: MoverProps) {
  const ref = useRef<THREE.Group>(null);
  const anim = useRef({
    start: new THREE.Vector3(),
    end: new THREE.Vector3(),
    startScale: 1,
    endScale: 1,
    t: 1,
    arc: 0,
  });

  // Initial placement (before first paint).
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    const prev = lastPos.get(id);
    const startPos = prev ?? (from ? new THREE.Vector3(...from) : new THREE.Vector3(...to));
    const startScale = lastScale.get(id) ?? scale;
    g.position.copy(startPos);
    g.scale.setScalar(startScale);
    const a = anim.current;
    a.start.copy(startPos);
    a.end.set(...to);
    a.startScale = startScale;
    a.endScale = scale;
    const dist = a.start.distanceTo(a.end);
    a.t = dist < 0.001 && startScale === scale ? 1 : 0;
    a.arc = Math.min(2.2, 0.5 + dist * 0.18);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Retarget when the destination changes.
  useLayoutEffect(() => {
    const g = ref.current;
    const a = anim.current;
    if (!g) return;
    const target = new THREE.Vector3(...to);
    if (target.distanceTo(a.end) < 0.0001 && a.endScale === scale) return;
    a.start.copy(g.position);
    a.startScale = g.scale.x;
    a.end.copy(target);
    a.endScale = scale;
    const dist = a.start.distanceTo(a.end);
    a.arc = Math.min(1.6, 0.25 + dist * 0.15);
    a.t = 0;
  }, [to[0], to[1], to[2], scale]);

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const a = anim.current;
    if (a.t < 1) {
      // With reduced motion, pieces jump straight to their new place.
      a.t = prefersReducedMotion() ? 1 : Math.min(1, a.t + dt / DURATION);
      const k = ease(a.t);
      g.position.lerpVectors(a.start, a.end, k);
      g.position.y += Math.sin(Math.PI * k) * a.arc;
      g.scale.setScalar(a.startScale + (a.endScale - a.startScale) * k);
    }
    // Hover/selection lift is applied smoothly on top of the resting position.
    const restY = a.t < 1 ? g.position.y : a.end.y + lift;
    if (a.t >= 1) g.position.y += (restY - g.position.y) * Math.min(1, dt * 14);
    let p = lastPos.get(id);
    if (!p) {
      p = new THREE.Vector3();
      lastPos.set(id, p);
    }
    p.set(g.position.x, a.t >= 1 ? a.end.y : g.position.y, g.position.z);
    lastScale.set(id, g.scale.x);
  });

  return (
    <group ref={ref} rotation-y={rotationY}>
      {children}
    </group>
  );
}
