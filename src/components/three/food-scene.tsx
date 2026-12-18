"use client";

import { useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { QualityTier } from "@/lib/motion/capability";

/**
 * Cinematic hero food (R3F owns this canvas): a chicken burger, a pizza and sushi
 * float around the headline. They pop in on load, bob and turn on their own, lean
 * towards the pointer (each at its own depth), and spin + drift apart as the hero is
 * scrolled (`progress` 0–1 from GSAP ScrollTrigger). Procedural geometry only — no
 * models, textures or network assets.
 */

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function Mat({ color, rough = 0.55 }: { color: string; rough?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} />;
}

/* ---------- Chicken burger ---------- */
function Burger() {
  const seeds = useMemo(() => {
    const r = rand(3);
    return Array.from({ length: 16 }, () => {
      const a = r() * Math.PI * 2;
      const d = 0.15 + r() * 0.45;
      const y = Math.sqrt(Math.max(0, 1 - (d / 0.72) ** 2)) * 0.72 * 0.62;
      return { p: [Math.cos(a) * d, 0.46 + y, Math.sin(a) * d] as THREE.Vector3Tuple, a };
    });
  }, []);
  return (
    <group>
      <mesh position={[0, 0, 0]}><cylinderGeometry args={[0.7, 0.66, 0.22, 40]} /><Mat color="#d9953f" /></mesh>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.76, 0.76, 0.2, 40]} /><Mat color="#8a4b26" rough={0.8} /></mesh>
      <mesh position={[0, 0.32, 0]} rotation={[0, Math.PI / 4, 0]}><boxGeometry args={[1.3, 0.04, 1.3]} /><Mat color="#f5c542" rough={0.4} /></mesh>
      <mesh position={[0, 0.37, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.7, 0.07, 10, 40]} /><Mat color="#5cb04a" /></mesh>
      <mesh position={[0, 0.42, 0]}><cylinderGeometry args={[0.62, 0.62, 0.07, 32]} /><Mat color="#e0442f" rough={0.4} /></mesh>
      <mesh position={[0, 0.46, 0]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[0.72, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Mat color="#e0a24f" rough={0.45} />
      </mesh>
      {seeds.map((s, i) => (
        <mesh key={i} position={s.p} rotation={[0, s.a, 0]} scale={[0.05, 0.02, 0.025]}>
          <sphereGeometry args={[1, 8, 6]} />
          <Mat color="#fff4dc" />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- Pizza ---------- */
function Pizza() {
  const toppings = useMemo(() => {
    const r = rand(9);
    return Array.from({ length: 18 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const d = 0.15 + r() * 0.75;
      return { p: [Math.cos(a) * d, 0.06, Math.sin(a) * d] as THREE.Vector3Tuple, kind: i % 3, rot: r() * Math.PI };
    });
  }, []);
  return (
    <group>
      <mesh><cylinderGeometry args={[1.1, 1.1, 0.08, 48]} /><Mat color="#f3c06b" rough={0.5} /></mesh>
      <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.1, 0.11, 14, 56]} /><Mat color="#d58a3a" rough={0.7} /></mesh>
      {toppings.map((t, i) =>
        t.kind === 0 ? (
          <mesh key={i} position={t.p}><cylinderGeometry args={[0.15, 0.15, 0.03, 20]} /><Mat color="#d8322a" rough={0.4} /></mesh>
        ) : t.kind === 1 ? (
          <mesh key={i} position={t.p} rotation={[0, t.rot, 0]} scale={[0.14, 0.02, 0.07]}><sphereGeometry args={[1, 12, 8]} /><Mat color="#3f9b3a" /></mesh>
        ) : (
          <mesh key={i} position={t.p} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.06, 0.025, 8, 16]} /><Mat color="#241c1c" rough={0.3} /></mesh>
        ),
      )}
    </group>
  );
}

/* ---------- Sushi ---------- */
function Nigiri() {
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.75]}><capsuleGeometry args={[0.24, 0.5, 8, 16]} /><Mat color="#f7f3ea" rough={0.8} /></mesh>
      <mesh position={[0, 0.25, 0]}><boxGeometry args={[1.05, 0.12, 0.5]} /><Mat color="#f2804a" rough={0.35} /></mesh>
      {[-0.3, -0.1, 0.1, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.315, 0]} rotation={[0, 0.5, 0]}><boxGeometry args={[0.04, 0.01, 0.52]} /><Mat color="#ffd2b8" /></mesh>
      ))}
    </group>
  );
}

function Maki() {
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: "#1f3a2a", roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: "#f7f3ea", roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: "#f7f3ea", roughness: 0.8 }),
    ],
    [],
  );
  return (
    <group>
      <mesh material={mats}><cylinderGeometry args={[0.34, 0.34, 0.4, 32]} /></mesh>
      <mesh><cylinderGeometry args={[0.12, 0.12, 0.41, 16]} /><Mat color="#f2804a" rough={0.35} /></mesh>
      <mesh position={[0.05, 0, 0.04]}><cylinderGeometry args={[0.05, 0.05, 0.415, 10]} /><Mat color="#5cb04a" /></mesh>
    </group>
  );
}

/* ---------- Motion ---------- */
interface Spot {
  node: ReactNode;
  pos: THREE.Vector3Tuple;
  scale: number;
  tilt: THREE.Vector3Tuple;
  depth: number; // pointer parallax strength
  drift: THREE.Vector3Tuple; // where scrolling pushes it
  spin: number; // turns per hero scroll
  delay: number;
}

const SPOTS: Spot[] = [
  { node: <Burger />, pos: [-3.3, 0.2, 0], scale: 1.15, tilt: [0.35, 0.4, -0.12], depth: 0.5, drift: [-1.6, 1.4, 0], spin: 1, delay: 0 },
  { node: <Pizza />, pos: [3.4, 0.4, -0.6], scale: 1, tilt: [0.95, 0, 0.25], depth: 0.35, drift: [1.6, 1.6, 0], spin: -0.6, delay: 0.12 },
  { node: <Nigiri />, pos: [1.9, -1.75, 0.6], scale: 0.95, tilt: [0.5, -0.5, 0.1], depth: 0.7, drift: [1.2, -0.8, 0.6], spin: 1.2, delay: 0.24 },
  { node: <Maki />, pos: [-0.15, -2.0, 0.9], scale: 1, tilt: [1.0, 0, 0.3], depth: 0.8, drift: [-0.6, -1, 0.6], spin: -1.4, delay: 0.32 },
  { node: <Maki />, pos: [4.3, -1.6, -0.8], scale: 0.7, tilt: [0.6, 0.3, -0.4], depth: 0.25, drift: [1.4, -0.4, 0], spin: 1, delay: 0.4 },
];

function Floating({ spot, index, progress }: { spot: Spot; index: number; progress: RefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  useFrame(({ clock, pointer }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime;
    if (t0.current === null) t0.current = t;
    const p = progress.current ?? 0;
    const pop = ease((t - t0.current - spot.delay) / 1.1);
    const [x, y, z] = spot.pos;
    // Pointer: each item slides a little towards the cursor, by its depth.
    g.position.set(
      x + spot.drift[0] * p + pointer.x * spot.depth * 0.6,
      y + spot.drift[1] * p + Math.sin(t * 0.8 + index) * 0.12 + pointer.y * spot.depth * 0.35,
      z + spot.drift[2] * p,
    );
    g.rotation.set(
      spot.tilt[0] + Math.sin(t * 0.5 + index) * 0.08 - pointer.y * 0.2,
      spot.tilt[1] + t * 0.18 * Math.sign(spot.spin) + p * Math.PI * 2 * spot.spin + pointer.x * 0.3,
      spot.tilt[2],
    );
    g.scale.setScalar(spot.scale * pop * (1 + p * 0.15));
  });
  return <group ref={ref} scale={0}>{spot.node}</group>;
}

// Portrait phones: a smaller set in the gap between the headline and the card.
const PORTRAIT_POS: THREE.Vector3Tuple[] = [[-0.8, 0.55, 0], [0.85, 0.7, -0.4], [0.6, -0.15, 0.4], [-0.45, -0.2, 0.6]];

function Stage({ progress }: { progress: RefObject<number> }) {
  const { size } = useThree();
  const portrait = size.width < size.height;
  const spots = portrait
    ? SPOTS.slice(0, PORTRAIT_POS.length).map((sp, i) => ({
        ...sp,
        pos: PORTRAIT_POS[i],
        scale: sp.scale * 0.42,
        depth: sp.depth * 0.4,
        drift: sp.drift.map((d) => d * 0.4) as THREE.Vector3Tuple,
      }))
    : SPOTS;
  return (
    <group>
      {spots.map((sp, i) => <Floating key={i} spot={sp} index={i} progress={progress} />)}
    </group>
  );
}

export default function FoodScene({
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
    >
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 6, 6]} intensity={2.1} color="#fff6e8" />
      <directionalLight position={[-6, 2, -2]} intensity={1} color="#c4a8ff" />
      <pointLight position={[0, -3, 3]} intensity={5} distance={9} color="#f0abfc" />
      <Stage progress={progress} />
    </Canvas>
  );
}
