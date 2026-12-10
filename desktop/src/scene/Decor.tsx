import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

interface PlasticProps {
  color: string;
  roughness?: number;
}

/** Glossy ABS-brick plastic material: clearcoat shine, no metalness. */
export function PlasticMaterial({ color, roughness = 0.28 }: PlasticProps) {
  return (
    <meshPhysicalMaterial
      color={color}
      roughness={roughness}
      metalness={0}
      clearcoat={1}
      clearcoatRoughness={0.18}
      reflectivity={0.55}
    />
  );
}

interface BrickStudsProps {
  radius: number;
  count?: number;
  y: number;
  studRadius?: number;
  color: string;
}

/** A ring of cylindrical brick studs on a tier rim. */
export function BrickStuds({ radius, count = 10, y, studRadius = 0.07, color }: BrickStudsProps) {
  const positions = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, y, Math.sin(a) * radius] as const;
  });
  return (
    <group>
      {positions.map((p, i) => (
        <mesh key={i} position={[p[0], p[1], p[2]]}>
          <cylinderGeometry args={[studRadius, studRadius, 0.06, 16]} />
          <PlasticMaterial color={color} />
        </mesh>
      ))}
    </group>
  );
}

export interface TreeProps {
  position: [number, number, number];
  scale?: number;
}

/** Glossy brick Christmas tree: three stacked green tiers with studs + star. */
export function BrickTree({ position, scale = 1 }: TreeProps) {
  const tiers: Array<[number, number]> = [
    [1.05, 0.95],
    [0.8, 0.8],
    [0.55, 0.7],
  ];
  let baseY = 0;
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.16, 0.2, 0.5, 12]} />
        <PlasticMaterial color="#6b4423" />
      </mesh>
      {tiers.map(([radius, height], i) => {
        const y = 0.5 + baseY + height / 2;
        baseY += height;
        return (
          <group key={i}>
            <mesh position={[0, y, 0]}>
              <cylinderGeometry args={[radius, radius + 0.08, height, 24]} />
              <PlasticMaterial color="#1f7a3d" roughness={0.3} />
            </mesh>
            <BrickStuds radius={radius} count={8} y={y + height / 2 + 0.03} color="#1f7a3d" />
          </group>
        );
      })}
      <mesh position={[0, 0.5 + baseY + 0.16, 0]}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial color="#ffd23e" emissive="#ffb700" emissiveIntensity={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

export interface PresentProps {
  position: [number, number, number];
  boxColor: string;
  ribbonColor: string;
  size?: number;
}

/** Wrapped present: brick box with cross ribbon and a bow stud. */
export function Present({ position, boxColor, ribbonColor, size = 0.7 }: PresentProps) {
  return (
    <group position={position}>
      <RoundedBox args={[size, size * 0.75, size]} radius={0.04} smoothness={3}>
        <PlasticMaterial color={boxColor} />
      </RoundedBox>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[size * 0.16, size * 0.76, size + 0.01]} />
        <PlasticMaterial color={ribbonColor} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[size + 0.01, size * 0.76, size * 0.16]} />
        <PlasticMaterial color={ribbonColor} roughness={0.2} />
      </mesh>
      <mesh position={[0, size * 0.42, 0]}>
        <sphereGeometry args={[size * 0.09, 12, 12]} />
        <PlasticMaterial color={ribbonColor} roughness={0.2} />
      </mesh>
    </group>
  );
}

interface StringLightsProps {
  from: [number, number, number];
  to: [number, number, number];
  sag?: number;
  count?: number;
}

const LIGHT_COLORS = ['#ff5b5b', '#ffd23e', '#5bd6a9', '#6aa9ff'];

/** Glowing string lights along a sagging curve between two anchor points. */
export function StringLights({ from, to, sag = 0.8, count = 14 }: StringLightsProps) {
  const bulbs = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const x = from[0] + (to[0] - from[0]) * t;
    const z = from[2] + (to[2] - from[2]) * t;
    const yTop = from[1] + (to[1] - from[1]) * t;
    const y = yTop - Math.sin(t * Math.PI) * sag;
    return { x, y, z, color: LIGHT_COLORS[i % LIGHT_COLORS.length] as string };
  });
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...from),
    new THREE.Vector3((from[0] + to[0]) / 2, Math.min(from[1], to[1]) - sag * 2, (from[2] + to[2]) / 2),
    new THREE.Vector3(...to),
  );
  return (
    <group>
      <line>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[new Float32Array(curve.getPoints(40).flatMap((p) => [p.x, p.y, p.z])), 3]}
          />
        </bufferGeometry>
        <lineBasicMaterial color="#2b2b2b" />
      </line>
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, b.y - 0.08, b.z]}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshStandardMaterial
            color={b.color}
            emissive={b.color}
            emissiveIntensity={1.4}
            roughness={0.3}
          />
        </mesh>
      ))}
    </group>
  );
}
