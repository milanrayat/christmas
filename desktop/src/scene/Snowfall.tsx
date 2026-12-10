import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const COUNT = 420;
const AREA_W = 46;
const AREA_H = 20;
const AREA_D = 16;

interface Flake {
  x: number;
  y: number;
  z: number;
  speed: number;
  drift: number;
  phase: number;
  scale: number;
  spin: number;
}

/**
 * Brick snowfall: one InstancedMesh of tiny glossy cubes tumbling down.
 * Matrix updates only run when the FrameDriver invalidates, so the 30 FPS
 * idle cap applies here for free.
 */
export function Snowfall({ groundY }: { groundY: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const flakes = useMemo<Flake[]>(
    () =>
      Array.from({ length: COUNT }, () => ({
        x: (Math.random() - 0.5) * AREA_W,
        y: Math.random() * AREA_H,
        z: (Math.random() - 0.5) * AREA_D - 4,
        speed: 1.6 + Math.random() * 2.4,
        drift: 0.4 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        scale: 0.05 + Math.random() * 0.07,
        spin: (Math.random() - 0.5) * 2,
      })),
    [],
  );

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < flakes.length; i += 1) {
      const f = flakes[i] as Flake;
      let y = f.y - f.speed * t;
      const span = AREA_H;
      y = ((y % span) + span) % span;
      dummy.position.set(f.x + Math.sin(t * f.drift + f.phase) * 1.2, y + groundY - 1, f.z);
      dummy.rotation.set(t * f.spin + f.phase, t * f.spin * 0.7 + f.phase, t * f.spin * 0.5);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#ffffff" roughness={0.35} emissive="#b9d7ff" emissiveIntensity={0.08} />
    </instancedMesh>
  );
}
