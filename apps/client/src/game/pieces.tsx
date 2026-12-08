import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from './drei';
import * as THREE from 'three';
import type { Card, Patron, Tier, TokenColor } from '@gemcrest/engine';
import { GEM_STYLE, TIER_STYLE } from '../theme';
import { CARD_H, CARD_T, CARD_W, CHIP_H, CHIP_R, PATRON_S } from './layout';
import { cardBackTexture, cardFaceTexture, patronTexture } from './textures';
import { useStore } from '../store';

// ---------------------------------------------------------------------------
// Shared geometry & materials
// ---------------------------------------------------------------------------

const chipGeo = new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 48);
const chipRimGeo = new THREE.TorusGeometry(CHIP_R * 0.78, 0.022, 8, 48);
const gemGeo = new THREE.OctahedronGeometry(0.2, 0);
const cardGeo = new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H);
const faceGeo = new THREE.PlaneGeometry(CARD_W * 0.985, CARD_H * 0.99);
const glowGeo = new THREE.PlaneGeometry(CARD_W + 0.22, CARD_H + 0.22);
const patronGeo = new THREE.BoxGeometry(PATRON_S, 0.06, PATRON_S);
const patronFaceGeo = new THREE.PlaneGeometry(PATRON_S * 0.985, PATRON_S * 0.985);

const chipMats = new Map<TokenColor, THREE.MeshStandardMaterial>();
const gemMats = new Map<TokenColor, THREE.MeshPhysicalMaterial>();
const rimMat = new THREE.MeshStandardMaterial({ color: '#f6ead0', roughness: 0.4, metalness: 0.2 });
const cardEdgeMat = new THREE.MeshStandardMaterial({ color: '#d8c49a', roughness: 0.8 });

function chipMat(c: TokenColor) {
  let m = chipMats.get(c);
  if (!m) {
    const s = GEM_STYLE[c];
    m = new THREE.MeshStandardMaterial({
      color: s.base,
      roughness: c === 'gold' ? 0.28 : 0.45,
      metalness: c === 'gold' ? 0.85 : 0.08,
    });
    chipMats.set(c, m);
  }
  return m;
}

function gemMat(c: TokenColor) {
  let m = gemMats.get(c);
  if (!m) {
    const s = GEM_STYLE[c];
    m = new THREE.MeshPhysicalMaterial({
      color: s.light,
      emissive: s.base,
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1,
      flatShading: true,
      reflectivity: 0.9,
    });
    gemMats.set(c, m);
  }
  return m;
}

function useHoverCursor(enabled: boolean) {
  const [hover, setHover] = useState(false);
  return {
    hover: enabled && hover,
    bind: {
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      },
      onPointerOut: () => {
        setHover(false);
        document.body.style.cursor = '';
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Token chips
// ---------------------------------------------------------------------------

export function Chip({ color }: { color: TokenColor }) {
  return (
    <group>
      <mesh geometry={chipGeo} material={chipMat(color)} castShadow receiveShadow />
      <mesh geometry={chipRimGeo} material={rimMat} rotation-x={Math.PI / 2} position-y={CHIP_H / 2 + 0.002} />
    </group>
  );
}

function GemOrnament({ color, spin }: { color: TokenColor; spin: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current && spin) ref.current.rotation.y += dt * 1.6;
  });
  return <mesh ref={ref} geometry={gemGeo} material={gemMat(color)} scale={[1, 0.62, 1]} castShadow />;
}

interface PileProps {
  color: TokenColor;
  count: number;
  /** Chips currently picked from this pile (shown floating above it). */
  picked?: number;
  onClick?: () => void;
  label?: boolean;
  dim?: boolean;
  maxVisible?: number;
}

export function TokenPile({ color, count, picked = 0, onClick, label = true, dim = false, maxVisible = 7 }: PileProps) {
  const { hover, bind } = useHoverCursor(!!onClick);
  const visible = Math.min(count - picked, maxVisible);
  const lift = hover ? 0.12 : 0;
  return (
    <group
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      {...bind}
    >
      {/* invisible hit area so empty piles stay clickable */}
      <mesh position-y={0.3} visible={false}>
        <cylinderGeometry args={[CHIP_R * 1.05, CHIP_R * 1.05, 0.8, 16]} />
      </mesh>
      {count === 0 && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
          <ringGeometry args={[CHIP_R * 0.85, CHIP_R, 40]} />
          <meshBasicMaterial color={GEM_STYLE[color].base} transparent opacity={0.35} />
        </mesh>
      )}
      <group position-y={lift}>
        {Array.from({ length: Math.max(0, visible) }, (_, i) => (
          <group key={i} position-y={CHIP_H / 2 + i * (CHIP_H + 0.004)} rotation-y={i * 0.7}>
            <Chip color={color} />
          </group>
        ))}
        {visible > 0 && (
          <group position-y={visible * (CHIP_H + 0.004) + 0.1}>
            <GemOrnament color={color} spin={hover} />
          </group>
        )}
      </group>
      {picked > 0 && (
        <group position-y={1.0 + Math.max(0, visible) * 0.05}>
          {Array.from({ length: picked }, (_, i) => (
            <group key={i} position-y={i * (CHIP_H + 0.02)}>
              <Chip color={color} />
            </group>
          ))}
          <mesh position-y={picked * (CHIP_H + 0.02) + 0.1} geometry={gemGeo} material={gemMat(color)} scale={[1, 0.62, 1]} />
        </group>
      )}
      {label && (
        <Html position={[CHIP_R + 0.12, 0.15, CHIP_R * 0.6]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`pile-count${dim ? ' dim' : ''}`} style={{ borderColor: GEM_STYLE[color].base }}>
            {count - picked}
          </div>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

interface CardProps {
  card: Card | null;
  tier: Tier;
  onClick?: () => void;
  /** Gold glow: you can afford it. */
  glow?: boolean;
  selected?: boolean;
  dim?: boolean;
}

export function Card3D({ card, tier, onClick, glow = false, selected = false, dim = false }: CardProps) {
  const { hover, bind } = useHoverCursor(!!onClick);
  const setHovered = useStore((s) => s.setHovered);
  const glowRef = useRef<THREE.MeshBasicMaterial>(null);
  const tex = card ? cardFaceTexture(card) : cardBackTexture(tier);
  // Any face-up card, yours or not, can be previewed enlarged in the HUD.
  const onPointerOver = (e: ThreeEvent<PointerEvent>) => {
    bind.onPointerOver(e);
    if (card) {
      e.stopPropagation();
      setHovered(card);
    }
  };
  const onPointerOut = () => {
    bind.onPointerOut();
    if (card && useStore.getState().hovered?.id === card.id) setHovered(null);
  };
  const faceMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0 }),
    [tex],
  );
  faceMat.color.set(dim ? '#9a9a9a' : '#ffffff');
  const lift = selected ? 0.35 : hover ? 0.16 : 0;

  useFrame(({ clock }) => {
    if (glowRef.current) {
      const base = selected ? 0.85 : 0.45;
      glowRef.current.opacity = base + Math.sin(clock.elapsedTime * 3) * 0.15;
    }
  });

  return (
    <group
      position-y={lift}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
    >
      <mesh geometry={cardGeo} material={cardEdgeMat} position-y={CARD_T / 2} castShadow receiveShadow />
      <mesh geometry={faceGeo} material={faceMat} rotation-x={-Math.PI / 2} position-y={CARD_T + 0.001} receiveShadow />
      {(glow || selected) && (
        <mesh geometry={glowGeo} rotation-x={-Math.PI / 2} position-y={0.004}>
          <meshBasicMaterial
            ref={glowRef}
            color={selected ? '#fff2b0' : '#f3c64a'}
            transparent
            opacity={0.5}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

export function Deck3D({ tier, count, onClick, selected }: { tier: Tier; count: number; onClick?: () => void; selected?: boolean }) {
  const { hover, bind } = useHoverCursor(!!onClick && count > 0);
  const layers = Math.min(14, Math.ceil(count / 3));
  const top = cardBackTexture(tier);
  const topMat = useMemo(() => new THREE.MeshStandardMaterial({ map: top, roughness: 0.6 }), [top]);
  if (count === 0) {
    return (
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshBasicMaterial color={TIER_STYLE[tier].frame} transparent opacity={0.25} />
      </mesh>
    );
  }
  const h = layers * CARD_T;
  return (
    <group
      position-y={selected ? 0.3 : hover ? 0.12 : 0}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      {...bind}
    >
      <mesh position-y={h / 2} castShadow receiveShadow>
        <boxGeometry args={[CARD_W, h, CARD_H]} />
        <meshStandardMaterial color="#cdb68a" roughness={0.85} />
      </mesh>
      <mesh geometry={faceGeo} material={topMat} rotation-x={-Math.PI / 2} position-y={h + 0.001} />
      {selected && (
        <mesh geometry={glowGeo} rotation-x={-Math.PI / 2} position-y={0.004}>
          <meshBasicMaterial color="#fff2b0" transparent opacity={0.8} depthWrite={false} />
        </mesh>
      )}
      <Html position={[0, h + 0.05, CARD_H / 2 + 0.22]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className="deck-count">{count}</div>
      </Html>
    </group>
  );
}

export function Patron3D({ patron, glow = false }: { patron: Patron; glow?: boolean }) {
  const tex = patronTexture(patron);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), [tex]);
  return (
    <group>
      <mesh geometry={patronGeo} position-y={0.03} castShadow receiveShadow>
        <meshStandardMaterial color="#6b4a1f" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh geometry={patronFaceGeo} material={mat} rotation-x={-Math.PI / 2} position-y={0.061} />
      {glow && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.003}>
          <planeGeometry args={[PATRON_S + 0.25, PATRON_S + 0.25]} />
          <meshBasicMaterial color="#9ef0c0" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
