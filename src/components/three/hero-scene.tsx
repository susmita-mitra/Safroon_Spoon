"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, type ThreeElements } from "@react-three/fiber";
import { Environment, Float, Lightformer } from "@react-three/drei";
import type { QualityTier } from "@/lib/motion/capability";

/**
 * Floating-ingredients hero (R3F owns this canvas exclusively).
 * Everything is procedural low-poly geometry — no textures, no network assets —
 * so the chunk stays small and renders fast. Colours come from the brand palette.
 */

const C = {
  chili: "#b8452b",
  chiliStem: "#4f7a3a",
  tomato: "#c9472f",
  leaf: "#3f7a4a",
  leafDark: "#2c5a37",
  anise: "#7a4127",
  cinnamon: "#9a5a32",
  cardamom: "#a8c08a",
  lentil: "#e39a4a",
  saffron: "#ebb353",
} as const;

function Chili(props: ThreeElements["group"]) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, 0.15, 0),
      new THREE.Vector3(-0.3, 0.0, 0.05),
      new THREE.Vector3(0.3, -0.15, 0),
      new THREE.Vector3(0.85, -0.55, -0.05),
    ]);
    return new THREE.TubeGeometry(curve, 48, 0.16, 14, false);
  }, []);
  return (
    <group {...props}>
      <mesh geometry={geo}>
        <meshPhysicalMaterial color={C.chili} roughness={0.25} clearcoat={0.8} clearcoatRoughness={0.2} />
      </mesh>
      <mesh position={[-0.98, 0.2, 0]} rotation={[0, 0, Math.PI / 2.6]}>
        <cylinderGeometry args={[0.05, 0.08, 0.32, 10]} />
        <meshStandardMaterial color={C.chiliStem} roughness={0.6} />
      </mesh>
      <mesh position={[0.86, -0.56, -0.05]}>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshPhysicalMaterial color={C.chili} roughness={0.25} clearcoat={0.8} />
      </mesh>
    </group>
  );
}

function Tomato(props: ThreeElements["group"]) {
  return (
    <group {...props}>
      <mesh scale={[1, 0.86, 1]}>
        <sphereGeometry args={[0.55, 32, 24]} />
        <meshPhysicalMaterial color={C.tomato} roughness={0.2} clearcoat={1} clearcoatRoughness={0.15} />
      </mesh>
      <mesh position={[0, 0.47, 0]} rotation={[0, 0, 0]}>
        <coneGeometry args={[0.22, 0.08, 5]} />
        <meshStandardMaterial color={C.chiliStem} roughness={0.7} flatShading />
      </mesh>
    </group>
  );
}

function StarAnise(props: ThreeElements["mesh"]) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    const points = 8;
    for (let i = 0; i <= points * 2; i++) {
      const r = i % 2 === 0 ? 0.55 : 0.16;
      const a = (i / (points * 2)) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
  }, []);
  return (
    <mesh geometry={geo} {...props}>
      <meshStandardMaterial color={C.anise} roughness={0.75} />
    </mesh>
  );
}

function Cinnamon(props: ThreeElements["group"]) {
  return (
    <group {...props}>
      <mesh>
        <cylinderGeometry args={[0.16, 0.16, 1.5, 20, 1, true, 0, Math.PI * 1.7]} />
        <meshStandardMaterial color={C.cinnamon} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.1, 0.1, 1.5, 16, 1, true, Math.PI, Math.PI * 1.6]} />
        <meshStandardMaterial color={C.cinnamon} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Leaf({ color = C.leaf, ...props }: ThreeElements["mesh"] & { color?: string }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.7);
    s.quadraticCurveTo(0.42, -0.1, 0, 0.75);
    s.quadraticCurveTo(-0.42, -0.1, 0, -0.7);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    // Gentle curl along the length.
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setZ(i, pos.getZ(i) + 0.18 * y * y);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} {...props}>
      <meshStandardMaterial color={color} roughness={0.5} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Cardamom(props: ThreeElements["mesh"]) {
  return (
    <mesh {...props}>
      <capsuleGeometry args={[0.13, 0.26, 6, 12]} />
      <meshStandardMaterial color={C.cardamom} roughness={0.7} />
    </mesh>
  );
}

/** Scattered masoor-dal lentils: one draw call via InstancedMesh. */
function Lentils({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Object3D();
    // Deterministic pseudo-random so SSR/CSR and reloads look identical.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const r = 1.6 + rnd() * 2.2;
      const a = rnd() * Math.PI * 2;
      m.position.set(Math.cos(a) * r, (rnd() - 0.5) * 3.4, Math.sin(a) * r * 0.5 - 0.6);
      m.rotation.set(rnd() * Math.PI, rnd() * Math.PI, 0);
      const s = 0.06 + rnd() * 0.05;
      m.scale.set(s, s * 0.45, s);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshStandardMaterial color={C.lentil} roughness={0.55} />
    </instancedMesh>
  );
}

/** Whole composition gently follows the pointer (inside the canvas only). */
function Rig({ children, interactive }: { children: React.ReactNode; interactive: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const tx = interactive ? state.pointer.y * 0.12 : 0;
    const ty = interactive ? state.pointer.x * 0.22 : 0;
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, tx, 3, delta);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, ty + state.clock.elapsedTime * 0.04, 3, delta);
  });
  return <group ref={group}>{children}</group>;
}

export default function HeroScene({
  tier,
  active,
  onReady,
}: {
  tier: Exclude<QualityTier, "static">;
  active: boolean;
  onReady?: () => void;
}) {
  const high = tier === "high";
  const floatProps = { speed: 1.4, rotationIntensity: 0.6, floatIntensity: 0.9 };
  return (
    <Canvas
      dpr={high ? [1, 1.75] : 1}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 7], fov: 38 }}
      gl={{ antialias: high, alpha: true, powerPreference: high ? "high-performance" : "low-power" }}
      aria-hidden
      onCreated={() => requestAnimationFrame(() => onReady?.())}
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 5]} intensity={2.2} color="#fff4e0" />
      <directionalLight position={[-5, -2, 2]} intensity={0.6} color={C.saffron} />
      {high ? (
        <Environment resolution={64} frames={1}>
          <Lightformer intensity={2} position={[0, 4, 4]} scale={[8, 3, 1]} color="#fff6e8" />
          <Lightformer intensity={1} position={[-5, 0, 2]} scale={[3, 6, 1]} color={C.saffron} />
        </Environment>
      ) : null}

      <Rig interactive={high}>
        <Float {...floatProps}>
          <Chili position={[1.25, 1.15, 0.2]} rotation={[0.2, 0.3, 0.35]} scale={0.95} />
        </Float>
        <Float {...floatProps} speed={1.1}>
          <Tomato position={[-1.2, -0.45, 0.5]} />
        </Float>
        <Float {...floatProps} speed={1.7}>
          <StarAnise position={[0.9, -1.05, 0.9]} rotation={[0.9, 0.2, 0]} scale={0.85} />
        </Float>
        <Float {...floatProps} speed={1.2}>
          <Cinnamon position={[-1.45, 1.35, -0.4]} rotation={[0.3, 0, 1.1]} />
        </Float>
        <Float {...floatProps} speed={1.5}>
          <Leaf position={[0.1, 0.25, 1.1]} rotation={[0.5, 0.4, -0.7]} scale={0.9} />
        </Float>
        {high ? (
          <Float {...floatProps} speed={1.9}>
            <Leaf color={C.leafDark} position={[2.0, -0.2, -0.8]} rotation={[0.2, -0.5, 0.9]} scale={0.7} />
          </Float>
        ) : null}
        <Float {...floatProps} speed={2}>
          <Cardamom position={[-0.3, -1.6, 0.2]} rotation={[0.3, 0, 1.2]} />
        </Float>
        <Float {...floatProps} speed={1.6}>
          <Cardamom position={[-2.1, 0.4, 0.2]} rotation={[1, 0.4, 0.2]} scale={0.8} />
        </Float>
        <Lentils count={high ? 48 : 18} />
      </Rig>
    </Canvas>
  );
}
