import { PlasticMaterial, BrickStuds } from './Decor';

export interface SnowmanProps {
  position: [number, number, number];
  /** Spawn animation progress 0..1. */
  pop?: number;
}

/** 3-tier glossy brick snowman: base → torso → head with carrot, coal, scarf, top hat. */
export function Snowman({ position, pop = 1 }: SnowmanProps) {
  const eased = 1 - Math.pow(1 - pop, 3);
  const tier = (r: number, y: number) => (
    <group>
      <mesh position={[0, y, 0]}>
        <dodecahedronGeometry args={[r, 1]} />
        <meshPhysicalMaterial color="#f4f8ff" roughness={0.5} clearcoat={0.6} flatShading />
      </mesh>
      <BrickStuds radius={r * 0.75} count={7} y={y + r * 0.78} studRadius={r * 0.12} color="#e8f0fa" />
    </group>
  );
  return (
    <group position={position} scale={Math.max(0.01, eased)}>
      {tier(0.62, 0.52)}
      {tier(0.46, 1.5)}
      {tier(0.34, 2.26)}
      {/* carrot nose */}
      <mesh position={[0, 2.3, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.07, 0.34, 10]} />
        <PlasticMaterial color="#e8762d" />
      </mesh>
      {/* coal eyes + buttons */}
      {[
        [-0.1, 2.4, 0.29],
        [0.1, 2.4, 0.29],
        [0, 1.62, 0.42],
        [0, 1.42, 0.44],
      ].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshStandardMaterial color="#1c1c22" roughness={0.4} />
        </mesh>
      ))}
      {/* scarf */}
      <mesh position={[0, 1.96, 0]}>
        <torusGeometry args={[0.24, 0.08, 10, 22]} />
        <PlasticMaterial color="#b3242c" />
      </mesh>
      <mesh position={[0.14, 1.78, 0.16]} rotation={[0, 0, 0.4]}>
        <boxGeometry args={[0.14, 0.4, 0.08]} />
        <PlasticMaterial color="#b3242c" />
      </mesh>
      {/* top hat */}
      <group position={[0, 2.62, 0]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.4, 0.4, 0.05, 24]} />
          <PlasticMaterial color="#23232b" />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.26, 0.26, 0.32, 24]} />
          <PlasticMaterial color="#23232b" />
        </mesh>
        <mesh position={[0, 0.09, 0]}>
          <cylinderGeometry args={[0.27, 0.27, 0.06, 24]} />
          <PlasticMaterial color="#b3242c" />
        </mesh>
      </group>
    </group>
  );
}

/** Expanding snow-splat burst of small brick cubes. */
export function SnowSplat({ position, progress }: { position: [number, number, number]; progress: number }) {
  const particles = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const d = progress * 0.9;
    const y = position[1] + progress * 0.6 - progress * progress * 0.8 + Math.abs(Math.sin(a)) * 0.2 * (1 - progress);
    return {
      p: [position[0] + Math.cos(a) * d, y, position[2] + Math.sin(a) * d] as [number, number, number],
      s: 0.07 * (1 - progress * 0.5),
    };
  });
  const opacity = 1 - progress;
  return (
    <group>
      {particles.map((pt, i) => (
        <mesh key={i} position={pt.p} scale={Math.max(0.001, pt.s)}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={opacity} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export const SPLAT_DURATION = 0.7;

/** Radii of the three snowball tiers, ground ball first. */
export const TIER_RADII = [0.4, 0.32, 0.26] as const;

export const SNOWMAN_TIER_COUNT = 3;

