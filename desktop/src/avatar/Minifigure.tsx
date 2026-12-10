import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { AvatarTraits } from '@brickwinter/shared';
import { drawFace, drawNameplate, effectiveSkinHex } from './faceCanvas';
import { PlasticMaterial } from '../scene/Decor';

const YELLOW = '#f7d21e';

export function useFaceTexture(traits: AvatarTraits): THREE.CanvasTexture {
  return useMemo(() => {
    const tex = new THREE.CanvasTexture(drawFace(traits));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [traits]);
}

export function useNameplateTexture(name: string): THREE.CanvasTexture {
  return useMemo(() => {
    const tex = new THREE.CanvasTexture(drawNameplate(name));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [name]);
}

/** Face texture remembers which traits produced it, so identity changes re-draw. */
export function FaceMaterial({ traits }: { traits: AvatarTraits }) {
  const texture = useFaceTexture(traits);
  return (
    <meshStandardMaterial map={texture} transparent roughness={0.3} metalness={0} />
  );
}

interface HairProps {
  traits: AvatarTraits;
  /** y of the head top (stud base). */
  topY: number;
}

/** Modular hairpieces that snap onto the head stud. */
export function HairPiece({ traits, topY }: HairProps) {
  const color = traits.hairColorHex;
  switch (traits.hairStyle) {
    case 'buzz':
      return (
        <mesh position={[0, topY + 0.02, 0]}>
          <sphereGeometry args={[0.44, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
          <PlasticMaterial color={color} roughness={0.55} />
        </mesh>
      );
    case 'short':
      return (
        <group>
          <mesh position={[0, topY + 0.03, 0]}>
            <sphereGeometry args={[0.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <PlasticMaterial color={color} />
          </mesh>
          <mesh position={[0, topY + 0.1, -0.28]} rotation={[0.5, 0, 0]}>
            <boxGeometry args={[0.78, 0.22, 0.2]} />
            <PlasticMaterial color={color} />
          </mesh>
        </group>
      );
    case 'bob':
      return (
        <group>
          <mesh position={[0, topY + 0.04, 0]}>
            <sphereGeometry args={[0.47, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <PlasticMaterial color={color} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.4, topY - 0.12, 0.02]}>
              <boxGeometry args={[0.14, 0.42, 0.72]} />
              <PlasticMaterial color={color} />
            </mesh>
          ))}
          <mesh position={[0, topY + 0.12, -0.3]} rotation={[0.45, 0, 0]}>
            <boxGeometry args={[0.8, 0.26, 0.22]} />
            <PlasticMaterial color={color} />
          </mesh>
        </group>
      );
    case 'curly': {
      const puffs: Array<[number, number, number]> = [];
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        puffs.push([Math.cos(a) * 0.3, topY + 0.22, Math.sin(a) * 0.3 - 0.05]);
      }
      return (
        <group>
          <mesh position={[0, topY + 0.12, -0.05]}>
            <sphereGeometry args={[0.4, 16, 12]} />
            <PlasticMaterial color={color} />
          </mesh>
          {puffs.map((p, i) => (
            <mesh key={i} position={p}>
              <sphereGeometry args={[0.16, 12, 10]} />
              <PlasticMaterial color={color} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'ponytail':
      return (
        <group>
          <mesh position={[0, topY + 0.04, 0]}>
            <sphereGeometry args={[0.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <PlasticMaterial color={color} />
          </mesh>
          <mesh position={[0, topY - 0.05, -0.42]} rotation={[0.9, 0, 0]}>
            <capsuleGeometry args={[0.1, 0.5, 6, 12]} />
            <PlasticMaterial color={color} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

/** Modular holiday hats that snap onto the head stud. */
export function HolidayHat({ kind, topY }: { kind: AvatarTraits['holidayHat']; topY: number }) {
  switch (kind) {
    case 'santa':
      return (
        <group position={[0, topY + 0.06, 0]}>
          <mesh position={[0, 0.16, 0.02]} rotation={[0.35, 0, 0.15]}>
            <coneGeometry args={[0.36, 0.55, 20]} />
            <PlasticMaterial color="#d33a2f" />
          </mesh>
          <mesh position={[0, -0.04, 0.02]} rotation={[0.35, 0, 0.15]}>
            <torusGeometry args={[0.3, 0.09, 12, 24]} />
            <PlasticMaterial color="#f5f0e6" />
          </mesh>
          <mesh position={[0.14, 0.42, 0.14]}>
            <sphereGeometry args={[0.1, 12, 12]} />
            <PlasticMaterial color="#f5f0e6" />
          </mesh>
        </group>
      );
    case 'elf':
      return (
        <group position={[0, topY + 0.06, 0]}>
          <mesh position={[0, 0.2, 0]} rotation={[0, 0, 0.5]}>
            <coneGeometry args={[0.32, 0.55, 20]} />
            <PlasticMaterial color="#2e9e57" />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <torusGeometry args={[0.28, 0.07, 12, 24]} />
            <PlasticMaterial color="#e0b83e" />
          </mesh>
          <mesh position={[0.22, 0.42, 0]}>
            <sphereGeometry args={[0.08, 10, 10]} />
            <PlasticMaterial color="#e0b83e" />
          </mesh>
        </group>
      );
    case 'beanie':
      return (
        <group position={[0, topY + 0.04, 0]}>
          <mesh position={[0, 0.1, 0]}>
            <sphereGeometry args={[0.42, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <PlasticMaterial color="#3b6ea5" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.38, 0.07, 12, 24]} />
            <PlasticMaterial color="#e6e6e6" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <sphereGeometry args={[0.09, 10, 10]} />
            <PlasticMaterial color="#e6e6e6" roughness={0.7} />
          </mesh>
        </group>
      );
    case 'antlers':
      return (
        <group position={[0, topY + 0.04, 0]}>
          <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.36, 0.05, 10, 24]} />
            <PlasticMaterial color="#6b4423" />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.3, 0.14, 0]}>
              <mesh position={[0, 0.1, 0]} rotation={[0, 0, s * 0.3]}>
                <cylinderGeometry args={[0.04, 0.05, 0.3, 8]} />
                <PlasticMaterial color="#8a5a2b" />
              </mesh>
              <mesh position={[s * 0.08, 0.26, 0]} rotation={[0, 0, s * 0.9]}>
                <cylinderGeometry args={[0.03, 0.04, 0.18, 8]} />
                <PlasticMaterial color="#8a5a2b" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.06, 0.36]}>
            <sphereGeometry args={[0.09, 12, 12]} />
            <PlasticMaterial color="#d33a2f" />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

export interface MinifigureProps {
  traits: AvatarTraits;
  /** Overall scale; 1 ≈ one minifigure height unit of ~2.2. */
  scale?: number;
  showNameplate?: boolean;
  autoRotate?: boolean;
}

/**
 * A glossy brick minifigure built from primitives: legs, hips, torso, arms,
 * hands, and a cylindrical head wearing the canvas-drawn face texture, with
 * modular hair and holiday hats snapped onto the head stud.
 */
export function Minifigure({ traits, scale = 1, showNameplate = false, autoRotate = false }: MinifigureProps) {
  const group = useRef<THREE.Group>(null);
  const faceTex = useFaceTexture(traits);
  const plateTex = useNameplateTexture(traits.displayName);
  const skin = traits.skinMode === 'classic-yellow' ? YELLOW : effectiveSkinHex(traits);

  useFrame((_, delta) => {
    if (autoRotate && group.current) group.current.rotation.y += delta * 0.7;
  });

  const headTopY = 1.72 + 0.28;

  return (
    <group ref={group} scale={scale}>
      {showNameplate && (
        <sprite position={[0, 2.75, 0]} scale={[1.4, 0.35, 1]}>
          <spriteMaterial map={plateTex} transparent depthTest={false} />
        </sprite>
      )}
      {/* legs */}
      {[-0.19, 0.19].map((x) => (
        <group key={x} position={[x, 0.35, 0]}>
          <RoundedBox args={[0.34, 0.7, 0.42]} radius={0.05} smoothness={3}>
            <PlasticMaterial color={traits.jacketColorHex} />
          </RoundedBox>
        </group>
      ))}
      {/* hips */}
      <RoundedBox args={[0.72, 0.28, 0.46]} radius={0.05} smoothness={3} position={[0, 0.82, 0]}>
        <PlasticMaterial color="#2f3a4a" />
      </RoundedBox>
      {/* torso */}
      <RoundedBox args={[0.82, 0.86, 0.46]} radius={0.07} smoothness={4} position={[0, 1.38, 0]}>
        <PlasticMaterial color={traits.jacketColorHex} />
      </RoundedBox>
      {/* scarf detail on torso */}
      <mesh position={[0, 1.72, 0]}>
        <torusGeometry args={[0.3, 0.07, 10, 24]} />
        <PlasticMaterial color="#b3242c" />
      </mesh>
      {/* arms */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.53, 1.6, 0]} rotation={[0, 0, s * 0.5]}>
          <RoundedBox args={[0.24, 0.62, 0.3]} radius={0.06} smoothness={3} position={[0, -0.2, 0]}>
            <PlasticMaterial color={traits.jacketColorHex} />
          </RoundedBox>
          <mesh position={[0, -0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.24, 14]} />
            <PlasticMaterial color={skin} />
          </mesh>
        </group>
      ))}
      {/* neck */}
      <mesh position={[0, 1.85, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.12, 12]} />
        <PlasticMaterial color={skin} />
      </mesh>
      {/* head: cylindrical, face texture on the side surface */}
      <mesh position={[0, 2.12, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.56, 32]} />
        <meshPhysicalMaterial
          attach="material-0"
          map={faceTex}
          transparent
          roughness={0.26}
          metalness={0}
          clearcoat={0.8}
          clearcoatRoughness={0.2}
        />
        <meshStandardMaterial attach="material-1" color={skin} roughness={0.3} metalness={0} />
        <meshStandardMaterial attach="material-2" color={skin} roughness={0.3} metalness={0} />
      </mesh>
      {/* head stud */}
      <mesh position={[0, headTopY + 0.04, 0]}>
        <cylinderGeometry args={[0.19, 0.19, 0.08, 20]} />
        <PlasticMaterial color={skin} />
      </mesh>
      <HairPiece traits={traits} topY={headTopY + 0.08} />
      <HolidayHat kind={traits.holidayHat} topY={headTopY + 0.08} />
    </group>
  );
}
