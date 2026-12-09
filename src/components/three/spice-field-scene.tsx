"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import type { QualityTier } from "@/lib/motion/capability";

/**
 * Ambient "floating spices" layer for marketplace page headers (R3F owns this canvas).
 * Procedural instanced geometry only — peppercorns, cardamom pods, coriander seeds —
 * no textures or network assets. Slow drift + soft pointer parallax.
 */

type Kind = { geometry: THREE.BufferGeometry; colors: string[]; scale: [number, number] };

function useKinds(): Kind[] {
  return useMemo(
    () => [
      { geometry: new THREE.IcosahedronGeometry(0.11, 1), colors: ["#3b2a20", "#5a3a26", "#7a4127"], scale: [0.7, 1.2] }, // peppercorn
      { geometry: new THREE.CapsuleGeometry(0.07, 0.16, 4, 10), colors: ["#a8c08a", "#8fae6e", "#b9cf9c"], scale: [0.8, 1.3] }, // cardamom
      { geometry: new THREE.SphereGeometry(0.09, 12, 10), colors: ["#ebb353", "#dd9c39", "#e39a4a"], scale: [0.6, 1.1] }, // coriander / lentil
      { geometry: new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), colors: ["#9a5a32", "#a94c2e"], scale: [0.7, 1.1] }, // cinnamon shard
    ],
    [],
  );
}

interface Seed {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  speed: number;
  phase: number;
  scale: number;
}

function rand(seed: number) {
  // Deterministic PRNG so every visit looks the same (no layout flicker between renders).
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function SpiceKind({ kind, count, seed }: { kind: Kind; count: number; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo<Seed[]>(() => {
    const r = rand(seed);
    return Array.from({ length: count }, () => ({
      pos: new THREE.Vector3((r() - 0.5) * 14, (r() - 0.5) * 6, -r() * 4),
      rot: new THREE.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI),
      spin: new THREE.Vector3((r() - 0.5) * 0.6, (r() - 0.5) * 0.6, (r() - 0.5) * 0.4),
      speed: 0.12 + r() * 0.18,
      phase: r() * Math.PI * 2,
      scale: kind.scale[0] + r() * (kind.scale[1] - kind.scale[0]),
    }));
  }, [count, seed, kind.scale]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const r = rand(seed + 7);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      mesh.setColorAt(i, color.set(kind.colors[Math.floor(r() * kind.colors.length)]));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, seed, kind.colors]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    seeds.forEach((s, i) => {
      const y = ((s.pos.y + t * s.speed + 3) % 6) - 3; // rise slowly, wrap around
      dummy.position.set(s.pos.x + Math.sin(t * 0.4 + s.phase) * 0.25, y, s.pos.z);
      dummy.rotation.set(s.rot.x + t * s.spin.x, s.rot.y + t * s.spin.y, s.rot.z + t * s.spin.z);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[kind.geometry, undefined, count]}>
      <meshStandardMaterial roughness={0.55} metalness={0.05} />
    </instancedMesh>
  );
}

function PointerParallax() {
  useFrame(({ camera, pointer }) => {
    camera.position.x += (pointer.x * 0.6 - camera.position.x) * 0.04;
    camera.position.y += (pointer.y * 0.35 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, -2);
  });
  return null;
}

export default function SpiceFieldScene({
  tier,
  active,
  onReady,
}: {
  tier: Exclude<QualityTier, "static">;
  active: boolean;
  onReady: () => void;
}) {
  const kinds = useKinds();
  const per = tier === "high" ? 12 : 6;
  return (
    <Canvas
      dpr={tier === "high" ? [1, 1.75] : [1, 1.25]}
      camera={{ position: [0, 0, 6], fov: 45 }}
      gl={{ antialias: tier === "high", alpha: true, powerPreference: "low-power" }}
      frameloop={active ? "always" : "never"}
      onCreated={() => onReady()}
      style={{ pointerEvents: "none" }}
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} />
      <directionalLight position={[-4, -2, 2]} intensity={0.5} color="#ebb353" />
      {kinds.map((k, i) => (
        <SpiceKind key={i} kind={k} count={per} seed={101 + i * 37} />
      ))}
      <PointerParallax />
    </Canvas>
  );
}
