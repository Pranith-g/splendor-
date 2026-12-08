import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls } from './drei';
import * as THREE from 'three';
import {
  GEMS,
  canAfford,
  points,
  qualifiesForPatron,
  type GameView,
  type Tier,
  type TokenColor,
} from '@gemcrest/engine';
import { useStore } from '../store';
import { TOKEN_ORDER } from '../theme';
import {
  areaCardPos,
  areaFor,
  areaLabelPos,
  areaPatronPos,
  areaReservedPos,
  areaTokenPos,
  bankPos,
  CARD_T,
  deckPos,
  marketPos,
  patronPos,
  type Area,
  type Vec3,
} from './layout';
import { Mover } from './Mover';
import { prefersReducedMotion } from './motion';
import { Card3D, Chip, Deck3D, Patron3D, TokenPile } from './pieces';
import { matTexture, woodTexture } from './textures';

const TARGET: Vec3 = [1.4, 0, -0.1];
const CINE_TARGET: Vec3 = [1.6, 0, -0.4];

function CameraRig({ cinematic }: { cinematic: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as {
    target: THREE.Vector3;
    update: () => void;
    addEventListener: (type: string, fn: () => void) => void;
    removeEventListener: (type: string, fn: () => void) => void;
  } | null;
  const resetKey = useStore((s) => s.cameraResetKey);
  const target = cinematic ? CINE_TARGET : TARGET;

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    // World units that must fit. On portrait screens frame the market and bank tightly;
    // opponents' details live in the HUD panels there anyway.
    const portrait = aspect < 0.8;
    const width = portrait ? 12.5 : 20.5;
    const depth = portrait ? 16 : 16.5;
    const dW = width / 2 / Math.tan(hHalf);
    const dH = (depth * 0.86) / 2 / Math.tan(vHalf);
    // Cinematic: lower and closer, framing the market rather than the whole table.
    const d = Math.max(dW, dH) * (cinematic ? 0.88 : 1.02);
    const elev = THREE.MathUtils.degToRad(cinematic ? (portrait ? 52 : 40) : portrait ? 66 : 57);
    camera.position.set(target[0], target[1] + d * Math.sin(elev), target[2] + d * Math.cos(elev));
    camera.lookAt(...target);
    if (controls) {
      controls.target.set(...target);
      controls.update();
    }
  }, [resetKey, size.width, size.height, camera, controls, cinematic, target]);

  // Cinematic drift: a slow sway around the table that pauses while you drag the camera.
  const lastTouch = useRef(-Infinity);
  const sway = useRef(0);
  useEffect(() => {
    if (!controls) return;
    const touch = () => (lastTouch.current = performance.now());
    controls.addEventListener('start', touch);
    controls.addEventListener('end', touch);
    return () => {
      controls.removeEventListener('start', touch);
      controls.removeEventListener('end', touch);
    };
  }, [controls]);
  const axis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const offset = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    if (!cinematic || !controls || prefersReducedMotion()) return;
    if (performance.now() - lastTouch.current < 4000) return;
    const want = Math.sin(clock.elapsedTime * 0.11) * 0.16;
    const delta = want - sway.current;
    sway.current = want;
    offset.copy(camera.position).sub(controls.target).applyAxisAngle(axis, delta);
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
  });

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.12}
      minPolarAngle={0.12}
      maxPolarAngle={1.1}
      minAzimuthAngle={-0.75}
      maxAzimuthAngle={0.75}
      minDistance={7}
      maxDistance={48}
      target={target}
    />
  );
}

function TableSurface() {
  const wood = useMemo(() => {
    const t = woodTexture().clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.needsUpdate = true;
    return t;
  }, []);
  const mat = matTexture();
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[60, 44]} />
        <meshStandardMaterial map={wood} roughness={0.7} metalness={0.05} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[1.05, -0.008, -1.55]} receiveShadow>
        <planeGeometry args={[11.6, 9.6]} />
        <meshStandardMaterial map={mat} roughness={0.95} />
      </mesh>
    </group>
  );
}

/** Chips that fly between the bank and players after each move. */
interface Flight {
  key: string;
  color: TokenColor;
  from: Vec3;
  to: Vec3;
  delay: number;
  scaleFrom: number;
  scaleTo: number;
}

function FlyingChip({ f, onDone }: { f: Flight; onDone: (key: string) => void }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(-f.delay);
  const from = useMemo(() => new THREE.Vector3(...f.from), [f]);
  const to = useMemo(() => new THREE.Vector3(...f.to), [f]);
  const done = useRef(false);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    t.current += dt / 0.6;
    const k = Math.max(0, Math.min(1, t.current));
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    g.visible = t.current > 0;
    g.position.lerpVectors(from, to, e);
    g.position.y += Math.sin(Math.PI * e) * (1.2 + from.distanceTo(to) * 0.08) + 0.6;
    g.rotation.x = e * Math.PI * 2;
    g.scale.setScalar(f.scaleFrom + (f.scaleTo - f.scaleFrom) * e);
    if (k >= 1 && !done.current) {
      done.current = true;
      onDone(f.key);
    }
  });
  return (
    <group ref={ref} visible={false}>
      <Chip color={f.color} />
    </group>
  );
}

function FlyLayer({ view, areas }: { view: GameView; areas: Map<string, Area> }) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const lastSeq = useRef(view.seq);

  useEffect(() => {
    if (view.seq === lastSeq.current) return;
    lastSeq.current = view.seq;
    const next: Flight[] = [];
    let n = 0;
    const add = (playerId: string, tokens: Partial<Record<TokenColor, number>>, toPlayer: boolean) => {
      const area = areas.get(playerId);
      if (!area) return;
      for (const c of TOKEN_ORDER) {
        for (let i = 0; i < (tokens[c] ?? 0); i++) {
          const bank = bankPos(c);
          const mine = areaTokenPos(area, c);
          next.push({
            key: `${view.seq}-${n}`,
            color: c,
            from: toPlayer ? bank : mine,
            to: toPlayer ? mine : bank,
            delay: n * 0.08,
            scaleFrom: toPlayer ? 1 : area.scale,
            scaleTo: toPlayer ? area.scale : 1,
          });
          n++;
        }
      }
    };
    for (const e of view.events) {
      if (e.kind === 'take') add(e.playerId, e.tokens, true);
      else if (e.kind === 'discard') add(e.playerId, e.tokens, false);
      else if (e.kind === 'buy') add(e.playerId, e.paid, false);
      else if (e.kind === 'reserve' && e.gold) add(e.playerId, { gold: 1 }, true);
    }
    if (next.length && !prefersReducedMotion()) setFlights((f) => [...f, ...next]);
  }, [view, areas]);

  const remove = (key: string) => setFlights((f) => f.filter((x) => x.key !== key));
  return (
    <>
      {flights.map((f) => (
        <FlyingChip key={f.key} f={f} onDone={remove} />
      ))}
    </>
  );
}

function PlayerArea({ view, playerId, area, interactive }: { view: GameView; playerId: string; area: Area; interactive: boolean }) {
  const p = view.players.find((x) => x.id === playerId)!;
  const selected = useStore((s) => s.selected);
  const select = useStore((s) => s.select);
  const isTurn = view.players[view.current]?.id === p.id && view.phase !== 'finished';
  const winner = view.phase === 'finished' && view.winners.includes(p.id);

  const byColor = GEMS.map((g) => p.cards.filter((c) => c.bonus === g));

  return (
    <group>
      {TOKEN_ORDER.map((c) => (
        <group key={c} position={areaTokenPos(area, c)} scale={area.scale}>
          <TokenPile color={c} count={p.tokens[c]} label={p.tokens[c] > 0} maxVisible={area.isYou ? 7 : 5} />
        </group>
      ))}

      {byColor.map((cards) =>
        cards.map((card, n) => {
          const pos = areaCardPos(area, card.bonus, n, cards.length);
          return (
            <Mover key={card.id} id={card.id} to={[pos[0], pos[1] + n * (CARD_T + 0.004), pos[2]]} scale={area.scale}>
              <Card3D card={card} tier={card.tier} />
            </Mover>
          );
        }),
      )}

      {p.reserved.map((r, i) => {
        const id = r.card?.id ?? `hidden-${p.id}-${i}`;
        const canBuy = interactive && !!r.card && canAfford(p, r.card);
        const isSel = selected?.kind === 'reserved' && selected.index === i;
        return (
          <Mover key={id} id={id} to={areaReservedPos(area, i)} scale={area.scale} from={deckPos(r.tier)}>
            <Card3D
              card={r.card}
              tier={r.tier}
              glow={canBuy}
              selected={isSel}
              onClick={interactive && r.card ? () => select({ kind: 'reserved', index: i, card: r.card! }) : undefined}
            />
          </Mover>
        );
      })}

      {p.patrons.map((pt, i) => (
        <Mover key={pt.id} id={pt.id} to={areaPatronPos(area, i)} scale={area.scale * 0.8}>
          <Patron3D patron={pt} />
        </Mover>
      ))}

      <Html position={areaLabelPos(area)} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`seat-label${isTurn ? ' turn' : ''}${area.isYou ? ' you' : ''}${winner ? ' winner' : ''}`}>
          <span className="seat-label-name">
            {winner && '♛ '}
            {area.isYou && view.viewerId ? 'You' : p.name}
          </span>
          <span className="seat-label-pts">{points(p)}</span>
        </div>
      </Html>
    </group>
  );
}

/** Tone-mapping exposure follows the view mode (the Canvas only reads its gl props once). */
function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMappingExposure = value;
  }, [gl, value]);
  return null;
}

/** A warm spotlight pooled on the market, a cool rim from behind and a candle by the bank. */
function CinematicLights() {
  const spot = useRef<THREE.SpotLight>(null);
  const candle = useRef<THREE.PointLight>(null);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const s = spot.current;
    if (!s) return;
    s.target.position.set(0.6, 0, -0.8);
    scene.add(s.target);
    return () => {
      scene.remove(s.target);
    };
  }, [scene]);
  useFrame(({ clock }) => {
    // a gentle candle flicker
    if (candle.current && !prefersReducedMotion()) {
      candle.current.intensity = 9 + Math.sin(clock.elapsedTime * 7.3) * 0.8 + Math.sin(clock.elapsedTime * 13.1) * 0.5;
    }
  });
  return (
    <>
      <spotLight
        ref={spot}
        position={[1.5, 14, 6]}
        angle={0.5}
        penumbra={0.7}
        intensity={420}
        decay={2}
        distance={40}
        color="#ffe2b8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-4, 6, -14]} intensity={0.9} color="#9fb8ff" />
      <pointLight ref={candle} position={[8.2, 2.2, -5.2]} intensity={9} color="#ff9a4a" distance={14} decay={1.6} />
    </>
  );
}

export function Table3D({ cinematic = false }: { cinematic?: boolean }) {
  const view = useStore((s) => s.view)!;
  const room = useStore((s) => s.room)!;
  const picked = useStore((s) => s.picked);
  const selected = useStore((s) => s.selected);
  const pick = useStore((s) => s.pick);
  const select = useStore((s) => s.select);

  const youId = room.youId;
  const me = view.players.find((p) => p.id === youId) ?? null;
  const myTurn = !!me && view.phase === 'turn' && view.players[view.current]?.id === youId;

  // Seat players around the table starting with you.
  const areas = useMemo(() => {
    const ids = view.players.map((p) => p.id);
    const start = Math.max(0, ids.indexOf(youId ?? ''));
    const ordered = [...ids.slice(start), ...ids.slice(0, start)];
    const map = new Map<string, Area>();
    ordered.forEach((id, i) => map.set(id, areaFor(i, ordered.length - 1)));
    return map;
  }, [view.players.map((p) => p.id).join(','), youId]);

  const pickedCount = (c: TokenColor) => picked.filter((g) => g === c).length;

  return (
    <>
      <CameraRig cinematic={cinematic} />
      <Exposure value={cinematic ? 0.92 : 1.05} />
      <color attach="background" args={[cinematic ? '#0b0604' : '#140c07']} />
      <fog attach="fog" args={cinematic ? ['#0b0604', 16, 42] : ['#140c07', 32, 70]} />
      <ambientLight intensity={cinematic ? 0.16 : 0.45} />
      <hemisphereLight args={['#ffe9c8', '#2a160b', cinematic ? 0.2 : 0.45]} />
      <directionalLight
        position={[6, 16, 9]}
        intensity={cinematic ? 0.55 : 1.7}
        color="#fff1dc"
        castShadow={!cinematic}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0004}
      />
      {cinematic && <CinematicLights />}
      <pointLight position={[-8, 6, 4]} intensity={cinematic ? 10 : 18} color="#ffb36b" distance={30} />
      <Environment resolution={128} environmentIntensity={0.55}>
        <Lightformer intensity={2.2} position={[0, 6, -6]} scale={[12, 5, 1]} color="#fff3d6" />
        <Lightformer intensity={1.2} position={[-7, 4, 2]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} color="#ffd9b0" />
        <Lightformer intensity={1.2} position={[7, 4, 2]} rotation-y={-Math.PI / 2} scale={[8, 4, 1]} color="#d8e6ff" />
        <Lightformer intensity={0.8} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>

      <TableSurface />

      {/* patrons */}
      {view.patrons.map((pt, i) => (
        <Mover key={pt.id} id={pt.id} to={patronPos(i, view.patrons.length)}>
          <Patron3D patron={pt} glow={!!me && qualifiesForPatron(me, pt)} />
        </Mover>
      ))}

      {/* decks and market */}
      {([1, 2, 3] as Tier[]).map((tier) => (
        <group key={tier}>
          <group position={deckPos(tier)}>
            <Deck3D
              tier={tier}
              count={view.decks[tier - 1]}
              selected={selected?.kind === 'deck' && selected.tier === tier}
              onClick={myTurn ? () => select({ kind: 'deck', tier }) : undefined}
            />
          </group>
          {view.market[tier - 1].map((card, slot) =>
            card ? (
              <Mover key={card.id} id={card.id} to={marketPos(tier, slot)} from={deckPos(tier)}>
                <Card3D
                  card={card}
                  tier={tier}
                  glow={myTurn && !!me && canAfford(me, card)}
                  selected={selected?.kind === 'market' && selected.tier === tier && selected.slot === slot}
                  onClick={myTurn ? () => select({ kind: 'market', tier, slot, card }) : undefined}
                />
              </Mover>
            ) : null,
          )}
        </group>
      ))}

      {/* bank */}
      {TOKEN_ORDER.map((c) => (
        <group key={c} position={bankPos(c)}>
          <TokenPile color={c} count={view.bank[c]} picked={pickedCount(c)} onClick={myTurn && c !== 'gold' ? () => pick(c) : undefined} />
        </group>
      ))}

      {view.players.map((p) => (
        <PlayerArea key={p.id} view={view} playerId={p.id} area={areas.get(p.id)!} interactive={myTurn && p.id === youId} />
      ))}

      <FlyLayer view={view} areas={areas} />
      {/* subtle marker under the bank */}
      <mesh rotation-x={-Math.PI / 2} position={[5.75, -0.006, -1.43]}>
        <planeGeometry args={[1.3, 7.3]} />
        <meshStandardMaterial color="#1c0f08" roughness={0.9} transparent opacity={0.55} />
      </mesh>
    </>
  );
}
