"use client";

import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import type { QualityTier } from "@/lib/motion/capability";

/**
 * Ingredients orbiting the hero dish (R3F owns this canvas): cucumber and tomato slices,
 * herb leaves, chillies, pepper rings, peppercorns. `progress` is the hero's continuous
 * dish position (0 … dishes − 1, from GSAP): between two dishes the ring bursts outward
 * and spins on, then settles around the next dish. Procedural geometry only.
 */

type Kind = "cucumber" | "tomato" | "leaf" | "chilli" | "pepper" | "corn";
const KINDS: Kind[] = ["leaf", "tomato", "chilli", "cucumber", "corn", "leaf", "pepper", "corn"];

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function Slice({ side, face, radius }: { side: string; face: string; radius: number }) {
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: side, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: face, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: face, roughness: 0.6 }),
    ],
    [side, face],
  );
  return <mesh material={mats}><cylinderGeometry args={[radius, radius, 0.05, 24]} /></mesh>;
}

function Ingredient({ kind }: { kind: Kind }) {
  switch (kind) {
    case "cucumber":
      return <Slice side="#2f7d32" face="#d9f2b4" radius={0.22} />;
    case "tomato":
      return <Slice side="#d8322a" face="#f26b5b" radius={0.24} />;
    case "leaf":
      return <mesh scale={[0.22, 0.03, 0.11]}><sphereGeometry args={[1, 14, 10]} /><meshStandardMaterial color="#3f9b3a" roughness={0.5} /></mesh>;
    case "chilli":
      return <mesh rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.05, 0.36, 6, 10]} /><meshStandardMaterial color="#d8322a" roughness={0.35} /></mesh>;
    case "pepper":
      return <mesh><torusGeometry args={[0.2, 0.04, 8, 24, Math.PI * 1.4]} /><meshStandardMaterial color="#e3c94a" roughness={0.35} /></mesh>;
    case "corn":
      return <mesh><icosahedronGeometry args={[0.07, 1]} /><meshStandardMaterial color="#4a2e1f" roughness={0.7} /></mesh>;
  }
}

function Ring({ progress, count }: { progress: RefObject<number>; count: number }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const items = useMemo(() => {
    const r = rand(21);
    return Array.from({ length: count }, (_, i) => ({
      kind: KINDS[i % KINDS.length],
      angle: (i / count) * Math.PI * 2 + r() * 0.3,
      radius: 1.3 + r() * 0.55, // dish frame ≈ 0.95 units: always outside it
      y: (r() - 0.5) * 0.9,
      spin: new THREE.Vector3((r() - 0.5) * 1.2, (r() - 0.5) * 1.2, (r() - 0.5) * 0.8),
      phase: r() * Math.PI * 2,
      fling: 0.35 + r() * 0.8,
    }));
  }, [count]);
  const shown = useRef(0);

  useFrame(({ clock, pointer }) => {
    const t = clock.elapsedTime;
    shown.current += ((progress.current ?? 0) - shown.current) * 0.1;
    const x = shown.current;
    const burst = Math.sin(Math.PI * (x - Math.floor(x))); // 0 on a dish, 1 halfway between
    items.forEach((it, i) => {
      const g = refs.current[i];
      if (!g) return;
      const a = it.angle + t * 0.12 + x * 1.1;
      const rad = it.radius + burst * it.fling;
      // Orbit in the screen plane around the photo (the canvas sits over it).
      g.position.set(
        Math.cos(a) * rad + pointer.x * 0.2,
        Math.sin(a) * rad + Math.sin(t * 0.8 + it.phase) * 0.06 + pointer.y * 0.12,
        it.y,
      );
      g.rotation.set(t * it.spin.x + x * 2, t * it.spin.y, t * it.spin.z + x);
    });
  });

  return (
    <>
      {items.map((it, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }}>
          <Ingredient kind={it.kind} />
        </group>
      ))}
    </>
  );
}

export default function IngredientScene({
  tier,
  active,
  progress,
  onReady,
}: {
  tier: Exclude<QualityTier, "static">;
  active: boolean;
  progress: RefObject<number>;
  onReady: () => void;
}) {
  return (
    <Canvas
      dpr={tier === "high" ? [1, 1.75] : [1, 1.25]}
      camera={{ position: [0, 0, 9], fov: 35 }}
      gl={{ antialias: tier === "high", alpha: true, powerPreference: "low-power" }}
      frameloop={active ? "always" : "never"}
      onCreated={() => onReady()}
      style={{ pointerEvents: "none" }}
      // The canvas never takes clicks; it reads the pointer from the page for the parallax.
      eventSource={document.body}
      eventPrefix="client"
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 5, 6]} intensity={2} color="#fff6e8" />
      <directionalLight position={[-5, -2, 2]} intensity={0.7} color="#c4a8ff" />
      <Ring progress={progress} count={tier === "high" ? 26 : 16} />
    </Canvas>
  );
}
