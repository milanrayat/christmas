import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { AvatarTraits } from '@brickwinter/shared';
import { Snowfall } from './Snowfall';
import { BrickTree, Present, StringLights } from './Decor';
import { Snowman, SnowSplat, SPLAT_DURATION, TIER_RADII, SNOWMAN_TIER_COUNT } from './Snowman';
import { Minifigure } from '../avatar/Minifigure';
import type { MultiplayerSession } from '../multiplayer/useMultiplayer';

export const GROUND_Y = -2.4;
const BANK = { minX: -20, maxX: 20, minZ: -7.5, maxZ: 3 };
const THROW_SPEED_MAX = 13;
const THROW_VY = 4.4;
const GRAVITY = -12;
const HIT_RADIUS = 0.95;

interface Ball {
  id: number;
  r: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3 | null;
  rootId: number | null;
}

interface SnowmanEntity {
  id: number;
  x: number;
  z: number;
  born: number;
}

interface Splat {
  id: number;
  pos: THREE.Vector3;
  born: number;
}

let nextId = 1;

function planePoint(e: ThreeEvent<PointerEvent>, y: number): THREE.Vector3 | null {
  const dir = e.ray.direction;
  if (Math.abs(dir.y) < 1e-4) return null;
  const t = (y - e.ray.origin.y) / dir.y;
  if (t < 0) return null;
  return e.ray.origin.clone().addScaledVector(dir, t);
}

function clampToBank(v: THREE.Vector3): THREE.Vector3 {
  v.x = THREE.MathUtils.clamp(v.x, BANK.minX, BANK.maxX);
  v.z = THREE.MathUtils.clamp(v.z, BANK.minZ, BANK.maxZ);
  return v;
}

interface SceneProps {
  avatar: AvatarTraits;
  fullSky: boolean;
  multiplayer: MultiplayerSession;
  onHoverChange: (hovering: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}

interface DragState {
  kind: 'ball' | 'player';
  ball?: Ball;
  grabOffset: THREE.Vector3;
  lastPos: THREE.Vector3;
  lastTime: number;
  velocity: THREE.Vector3;
}

/**
 * The full holiday overlay scene: snowbank, decor, instanced snowfall,
 * click-to-pack snowballs, drag-to-stack brick snowmen, slingshot throws and
 * walking minifigure players. All motion is integrated in useFrame; the
 * FrameDriver's demand loop decides how often that runs.
 */
export function Scene({ avatar, fullSky, multiplayer, onHoverChange, onBusyChange }: SceneProps) {
  const { clock } = useThree();

  const ballsRef = useRef<Ball[]>([]);
  const snowmenRef = useRef<SnowmanEntity[]>([]);
  const splatsRef = useRef<Splat[]>([]);
  const [, forceRender] = useState(0);
  const bump = useCallback(() => forceRender((n) => n + 1), []);

  const dragRef = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);

  const localPos = useRef({ x: 0, z: 0.5, hitAt: -10 });
  const peerAnims = useRef(new Map<string, { x: number; z: number; hitAt: number }>());

  const enter = useCallback(() => onHoverChange(true), [onHoverChange]);
  const leave = useCallback(() => onHoverChange(false), [onHoverChange]);

  useEffect(() => {
    const offThrow = multiplayer.onPeerThrow(({ from, to }) => {
      const fromV = new THREE.Vector3(from.x, GROUND_Y + 0.5, from.z);
      const toV = new THREE.Vector3(to.x, GROUND_Y + 1.4, to.z);
      const vel = toV.sub(fromV);
      vel.y = 0;
      const dist = vel.length();
      vel.normalize().multiplyScalar(Math.min(dist * 1.4, THROW_SPEED_MAX));
      vel.y = THROW_VY;
      const ball: Ball = { id: nextId++, r: 0.32, pos: fromV, vel, rootId: null };
      ballsRef.current.push(ball);
      bump();
    });
    const offSnowman = multiplayer.onPeerSnowman(({ x, z }) => {
      snowmenRef.current.push({ id: nextId++, x, z, born: clock.elapsedTime });
      bump();
    });
    return () => {
      offThrow();
      offSnowman();
    };
  }, [multiplayer, clock, bump]);

  const spawnBall = useCallback(
    (point: THREE.Vector3) => {
      const pos = clampToBank(point.clone());
      pos.y = GROUND_Y + TIER_RADII[0];
      ballsRef.current.push({ id: nextId++, r: TIER_RADII[0], pos, vel: null, rootId: null });
      bump();
    },
    [bump],
  );

  const chainLength = useCallback((ball: Ball): number => {
    let len = 1;
    let cur = ball;
    while (cur.rootId !== null) {
      const root = ballsRef.current.find((b) => b.id === cur.rootId);
      if (!root) break;
      cur = root;
      len += 1;
    }
    return len;
  }, []);

  const completeSnowman = useCallback(
    (root: Ball) => {
      snowmenRef.current.push({ id: nextId++, x: root.pos.x, z: root.pos.z, born: clock.elapsedTime });
      splatsRef.current.push({ id: nextId++, pos: root.pos.clone().setY(GROUND_Y + 1.2), born: clock.elapsedTime });
      const stackIds = new Set<number>([root.id]);
      for (const b of ballsRef.current) if (b.rootId === root.id) stackIds.add(b.id);
      ballsRef.current = ballsRef.current.filter((b) => !stackIds.has(b.id));
      multiplayer.sendSnowman({ x: root.pos.x, z: root.pos.z });
      bump();
    },
    [clock, multiplayer, bump],
  );

  const settleDrop = useCallback(
    (dragged: Ball) => {
      let nearest: Ball | null = null;
      let nearestDist = 0.85;
      for (const other of ballsRef.current) {
        if (other.id === dragged.id) continue;
        if (chainLength(other) >= SNOWMAN_TIER_COUNT) continue;
        const d = Math.hypot(other.pos.x - dragged.pos.x, other.pos.z - dragged.pos.z);
        if (d < nearestDist && other.pos.y < dragged.pos.y + 0.1) {
          nearest = other;
          nearestDist = d;
        }
      }
      if (!nearest) return;
      const bottom = nearest.rootId === null ? nearest : (ballsRef.current.find((b) => b.id === nearest?.rootId) ?? null);
      if (!bottom) return;
      const stackSize = chainLength(bottom);
      dragged.rootId = bottom.id;
      dragged.r = TIER_RADII[stackSize] ?? TIER_RADII[0];
      dragged.pos.set(bottom.pos.x, bottom.pos.y + (bottom.r + dragged.r) * 0.85, bottom.pos.z);
      dragged.vel = null;
      if (stackSize + 1 >= SNOWMAN_TIER_COUNT) completeSnowman(bottom);
    },
    [chainLength, completeSnowman],
  );

  const detach = useCallback((dragged: Ball) => {
    if (dragged.rootId === null) return;
    dragged.rootId = null;
    dragged.r = TIER_RADII[0];
    dragged.pos.y = GROUND_Y + dragged.r;
  }, []);

  const onBallPointerDown = useCallback(
    (ball: Ball) => (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      (e.target as Element).setPointerCapture(e.pointerId);
      const grab = planePoint(e, ball.pos.y) ?? ball.pos.clone();
      detach(ball);
      dragRef.current = {
        kind: 'ball',
        ball,
        grabOffset: ball.pos.clone().sub(grab),
        lastPos: ball.pos.clone(),
        lastTime: performance.now(),
        velocity: new THREE.Vector3(),
      };
      setDragging(true);
    },
    [detach],
  );

  const onBallPointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'ball' || !drag.ball) return;
    const ball = drag.ball;
    const point = planePoint(e, ball.pos.y);
    if (!point) return;
    ball.pos.copy(clampToBank(point.add(drag.grabOffset)));
    ball.pos.y = GROUND_Y + ball.r;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime) / 1000;
    drag.velocity.copy(ball.pos).sub(drag.lastPos).divideScalar(dt);
    drag.lastPos.copy(ball.pos);
    drag.lastTime = now;
  }, []);

  const onBallPointerUp = useCallback(
    (ball: Ball) => (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      const drag = dragRef.current;
      if (!drag || drag.ball !== ball) return;
      dragRef.current = null;
      setDragging(false);
      const speed = drag.velocity.length();
      if (speed > 4.5) {
        const vel = drag.velocity.clone().setY(0);
        vel.clampLength(3, THROW_SPEED_MAX);
        vel.y = THROW_VY;
        ball.vel = vel;
      } else {
        settleDrop(ball);
        if (multiplayer.status === 'online') {
          multiplayer.notifyPosition(localPos.current.x, localPos.current.z);
        }
      }
      bump();
    },
    [settleDrop, bump, multiplayer],
  );

  const onBankPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (dragging) return;
      spawnBall(e.point);
    },
    [dragging, spawnBall],
  );

  const onPlayerPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      (e.target as Element).setPointerCapture(e.pointerId);
      const grab = planePoint(e, GROUND_Y) ?? new THREE.Vector3(localPos.current.x, GROUND_Y, localPos.current.z);
      dragRef.current = {
        kind: 'player',
        grabOffset: new THREE.Vector3(localPos.current.x - grab.x, 0, localPos.current.z - grab.z),
        lastPos: new THREE.Vector3(),
        lastTime: performance.now(),
        velocity: new THREE.Vector3(),
      };
      setDragging(true);
    },
    [],
  );

  const onPlayerPointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'player') return;
    const point = planePoint(e, GROUND_Y);
    if (!point) return;
    localPos.current.x = clampToBank(point).x + drag.grabOffset.x;
    localPos.current.z = clampToBank(point).z + drag.grabOffset.z;
  }, []);

  const onPlayerPointerUp = useCallback((e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    dragRef.current = null;
    setDragging(false);
  }, []);

  const busy = dragging || ballsRef.current.some((b) => b.vel !== null);

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = state.clock.elapsedTime;

    for (const ball of ballsRef.current) {
      if (!ball.vel) continue;
      ball.vel.y += GRAVITY * dt;
      ball.pos.addScaledVector(ball.vel, dt);
      if (ball.pos.y <= GROUND_Y + ball.r && ball.vel.y < 0) {
        ball.vel = null;
        ball.pos.y = GROUND_Y + ball.r;
        ball.r = TIER_RADII[0];
        continue;
      }
      const targets: Array<{ x: number; z: number; hit: () => void }> = [
        {
          x: localPos.current.x,
          z: localPos.current.z,
          hit: () => {
            localPos.current.hitAt = now;
          },
        },
        ...multiplayer.peers.map((p) => ({
          x: p.x,
          z: p.z,
          hit: () => {
            const anim = peerAnims.current.get(p.id) ?? { x: p.x, z: p.z, hitAt: -10 };
            anim.hitAt = now;
            peerAnims.current.set(p.id, anim);
          },
        })),
      ];
      for (const t of targets) {
        if (
          Math.hypot(t.x - ball.pos.x, t.z - ball.pos.z) < HIT_RADIUS &&
          ball.pos.y > GROUND_Y &&
          ball.pos.y < GROUND_Y + 3.6
        ) {
          t.hit();
          splatsRef.current.push({ id: nextId++, pos: ball.pos.clone(), born: now });
          ballsRef.current = ballsRef.current.filter((b) => b.id !== ball.id);
          bump();
          return;
        }
      }
    }

    splatsRef.current = splatsRef.current.filter((s) => now - s.born < SPLAT_DURATION);
    if (dragging && multiplayer.status === 'online') {
      multiplayer.notifyPosition(localPos.current.x, localPos.current.z);
    }
  });

  const trees = useMemo(
    () =>
      [
        { x: -13.5, s: 1.15 },
        { x: -5.2, s: 0.85 },
        { x: 9.4, s: 1.0 },
        { x: 16.2, s: 1.3 },
      ] as const,
    [],
  );

  return (
    <group>
      {/* snowbank */}
      <group
        onPointerOver={enter}
        onPointerOut={leave}
        onPointerDown={onBankPointerDown}
        onPointerMove={dragging ? onBallPointerMove : undefined}
      >
        <RoundedBox args={[46, 1.6, 15]} radius={0.16} smoothness={3} position={[0, GROUND_Y - 0.8, -2.5]}>
          <meshPhysicalMaterial color="#f2f7ff" roughness={0.55} clearcoat={0.35} clearcoatRoughness={0.5} />
        </RoundedBox>
        <RoundedBox args={[47, 0.7, 15.8]} radius={0.2} smoothness={3} position={[0, GROUND_Y - 1.7, -2.5]}>
          <meshPhysicalMaterial color="#dde9f7" roughness={0.6} />
        </RoundedBox>
      </group>

      {/* decor */}
      <group onPointerOver={enter} onPointerOut={leave}>
        {trees.map((t) => (
          <BrickTree key={t.x} position={[t.x, GROUND_Y, -5.6]} scale={t.s} />
        ))}
        <Present position={[-11.2, GROUND_Y + 0.32, -1.2]} boxColor="#2b5ea7" ribbonColor="#ffd23e" />
        <Present position={[-10.1, GROUND_Y + 0.26, -1.9]} boxColor="#c8102e" ribbonColor="#f5f0e6" size={0.55} />
        <Present position={[12.6, GROUND_Y + 0.3, -1.4]} boxColor="#1f6f43" ribbonColor="#d33a2f" size={0.66} />
        <StringLights from={[-13.5, GROUND_Y + 2.6, -5.6]} to={[-5.2, GROUND_Y + 2.0, -5.6]} />
        <StringLights from={[-5.2, GROUND_Y + 1.9, -5.6]} to={[9.4, GROUND_Y + 2.3, -5.6]} />
        <StringLights from={[9.4, GROUND_Y + 2.3, -5.6]} to={[16.2, GROUND_Y + 2.9, -5.6]} />
      </group>

      {/* snowmen */}
      <group onPointerOver={enter} onPointerOut={leave}>
        {snowmenRef.current.map((s) => (
          <SnowmanView key={s.id} entity={s} />
        ))}
      </group>

      {/* snowballs */}
      <group onPointerOver={enter} onPointerOut={leave}>
        {ballsRef.current.map((ball) => (
          <BallView
            key={ball.id}
            ball={ball}
            onPointerDown={onBallPointerDown(ball)}
            onPointerMove={onBallPointerMove}
            onPointerUp={onBallPointerUp(ball)}
          />
        ))}
        {splatsRef.current.map((s) => (
          <SplatView key={s.id} splat={s} />
        ))}
      </group>

      {/* local player */}
      <group
        onPointerOver={enter}
        onPointerOut={leave}
        onPointerDown={onPlayerPointerDown}
        onPointerMove={dragging ? onPlayerPointerMove : undefined}
        onPointerUp={onPlayerPointerUp}
      >
        <PlayerView getPos={() => localPos.current} hitRef={localPos} traits={avatar} nameplate />
      </group>

      {/* remote players */}
      {multiplayer.peers.map((p) => (
        <PeerView key={p.id} peer={p} anims={peerAnims} onHover={enter} offHover={leave} />
      ))}

      <Snowfall groundY={GROUND_Y} />

      {fullSky && (
        <group>
          <mesh position={[0, 6, -14]}>
            <sphereGeometry args={[30, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#12395f" side={THREE.BackSide} />
          </mesh>
        </group>
      )}
      {/* busy is reported to OverlayScene via onBusyChange above */}
    </group>
  );
}

interface BallViewProps {
  ball: Ball;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (e: ThreeEvent<PointerEvent>) => void;
}

function BallView({ ball, onPointerDown, onPointerMove, onPointerUp }: BallViewProps) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    group.current?.position.copy(ball.pos);
  });
  return (
    <group ref={group} position={ball.pos.toArray()} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
      <mesh>
        <dodecahedronGeometry args={[ball.r, 1]} />
        <meshPhysicalMaterial color="#fbfdff" roughness={0.42} clearcoat={0.5} flatShading />
      </mesh>
    </group>
  );
}

function SnowmanView({ entity }: { entity: SnowmanEntity }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!group.current) return;
    const pop = THREE.MathUtils.clamp((state.clock.elapsedTime - entity.born) / 0.45, 0, 1);
    const eased = 1 - Math.pow(1 - pop, 3);
    group.current.scale.setScalar(0.01 + eased * 0.99);
  });
  return (
    <group ref={group} position={[entity.x, GROUND_Y, entity.z]} scale={0.01}>
      <Snowman position={[0, 0, 0]} />
    </group>
  );
}

function SplatView({ splat }: { splat: Splat }) {
  const [progress, setProgress] = useState(0);
  useFrame((state) => {
    setProgress(THREE.MathUtils.clamp((state.clock.elapsedTime - splat.born) / SPLAT_DURATION, 0, 1));
  });
  return <SnowSplat position={splat.pos.toArray()} progress={progress} />;
}

interface PlayerViewProps {
  getPos: () => { x: number; z: number; hitAt: number };
  hitRef: { current: { hitAt: number } };
  traits: AvatarTraits;
  nameplate?: boolean;
}

function PlayerView({ getPos, hitRef, traits, nameplate = false }: PlayerViewProps) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const p = getPos();
    g.position.set(p.x, GROUND_Y, p.z);
    const t = state.clock.elapsedTime;
    const bob = Math.sin(t * 2.1) * 0.03;
    const sinceHit = t - hitRef.current.hitAt;
    const squash = sinceHit < 0.45 ? 1 - Math.sin((sinceHit / 0.45) * Math.PI) * 0.18 : 1;
    g.scale.set(1, squash + bob * 0.3, 1);
    g.position.y = GROUND_Y + bob;
  });
  return (
    <group ref={group}>
      <Minifigure traits={traits} scale={0.85} showNameplate={nameplate} />
    </group>
  );
}

function PeerView({
  peer,
  anims,
  onHover,
  offHover,
}: {
  peer: { id: string; avatar: AvatarTraits; x: number; z: number };
  anims: MutableRefObject<Map<string, { x: number; z: number; hitAt: number }>>;
  onHover: () => void;
  offHover: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const anim = anims.current.get(peer.id) ?? { x: peer.x, z: peer.z, hitAt: -10 };
    anims.current.set(peer.id, anim);
    anim.x = THREE.MathUtils.damp(anim.x, peer.x, 6, delta);
    anim.z = THREE.MathUtils.damp(anim.z, peer.z, 6, delta);
    const t = state.clock.elapsedTime;
    const bob = Math.sin(t * 2 + peer.id.length) * 0.03;
    const sinceHit = t - anim.hitAt;
    const squash = sinceHit < 0.45 ? 1 - Math.sin((sinceHit / 0.45) * Math.PI) * 0.18 : 1;
    g.position.set(anim.x, GROUND_Y + bob, anim.z);
    g.scale.set(1, squash, 1);
  });
  return (
    <group ref={group} onPointerOver={onHover} onPointerOut={offHover}>
      <Minifigure traits={peer.avatar} scale={0.85} showNameplate />
    </group>
  );
}
