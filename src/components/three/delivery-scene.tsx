"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { QualityTier } from "@/lib/motion/capability";

/**
 * Delivery illustration (R3F owns this canvas): a little scooter rides a dotted route
 * from the home kitchen to the customer's house. Its place on the route is `progress`
 * (0–1, written by the section's ScrollTrigger). Procedural geometry only. This is an
 * illustration of how tracking reads — not live data.
 */

const ROUTE = new THREE.CatmullRomCurve3(
  [
    [-3.4, 0, 1.3],
    [-2, 0, 1.6],
    [-0.8, 0, 0.4],
    [0.6, 0, 0.9],
    [1.8, 0, -0.4],
    [3.2, 0, -1.1],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
);

function Mat({ color, rough = 0.55 }: { color: string; rough?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} />;
}

function House({ wall, roof, chimney }: { wall: string; roof: string; chimney?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.4, 0]}><boxGeometry args={[0.9, 0.8, 0.9]} /><Mat color={wall} /></mesh>
      <mesh position={[0, 1.08, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.8, 0.6, 4]} /><Mat color={roof} /></mesh>
      <mesh position={[0, 0.25, 0.46]}><boxGeometry args={[0.24, 0.5, 0.02]} /><Mat color="#2b1850" /></mesh>
      {chimney ? <mesh position={[0.25, 1.2, -0.1]}><boxGeometry args={[0.14, 0.4, 0.14]} /><Mat color="#e0e0ea" /></mesh> : null}
    </group>
  );
}

function Tree({ position }: { position: THREE.Vector3Tuple }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[0.05, 0.06, 0.3, 8]} /><Mat color="#8a5a3b" /></mesh>
      <mesh position={[0, 0.48, 0]}><coneGeometry args={[0.24, 0.55, 12]} /><Mat color="#5fae6a" /></mesh>
    </group>
  );
}

/** Scooter + rider, modelled facing +z (Object3D.lookAt points +z along the route). */
function Scooter() {
  return (
    <group scale={0.9}>
      {[0.36, -0.36].map((z) => (
        <mesh key={z} position={[0, 0.18, z]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.16, 0.07, 10, 24]} />
          <Mat color="#1c1033" rough={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.3, 0]}><boxGeometry args={[0.22, 0.1, 0.66]} /><Mat color="#9b5cf0" rough={0.35} /></mesh>
      <mesh position={[0, 0.56, 0.32]} rotation={[0.3, 0, 0]}><boxGeometry args={[0.12, 0.52, 0.12]} /><Mat color="#9b5cf0" rough={0.35} /></mesh>
      <mesh position={[0, 0.84, 0.4]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.025, 0.025, 0.46, 8]} /><Mat color="#1c1033" /></mesh>
      <mesh position={[0, 0.46, -0.16]}><boxGeometry args={[0.3, 0.22, 0.42]} /><Mat color="#9b5cf0" rough={0.35} /></mesh>
      <mesh position={[0, 0.6, -0.12]}><boxGeometry args={[0.26, 0.06, 0.32]} /><Mat color="#1c1033" /></mesh>
      {/* delivery box */}
      <mesh position={[0, 0.88, -0.32]}><boxGeometry args={[0.44, 0.36, 0.4]} /><Mat color="#f5b23d" rough={0.5} /></mesh>
      <mesh position={[0, 0.88, -0.11]}><boxGeometry args={[0.3, 0.08, 0.01]} /><Mat color="#faf7ff" /></mesh>
      {/* rider */}
      <mesh position={[0, 0.92, 0.02]} rotation={[0.25, 0, 0]}><capsuleGeometry args={[0.13, 0.26, 6, 12]} /><Mat color="#e0442f" /></mesh>
      <mesh position={[0, 1.27, 0.08]}><sphereGeometry args={[0.12, 16, 12]} /><Mat color="#c68642" /></mesh>
      <mesh position={[0, 1.3, 0.08]} scale={[1, 0.85, 1]}>
        <sphereGeometry args={[0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Mat color="#faf7ff" rough={0.3} />
      </mesh>
    </group>
  );
}

function Rider({ progress }: { progress: RefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const tangent = useMemo(() => new THREE.Vector3(), []);
  const shown = useRef(0);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    // Ease towards the scroll position so the ride stays smooth on jumpy wheels.
    shown.current += ((progress.current ?? 0) - shown.current) * 0.08;
    const u = Math.min(1, Math.max(0, shown.current));
    ROUTE.getPointAt(u, pos);
    ROUTE.getTangentAt(u, tangent);
    g.position.set(pos.x, Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.015, pos.z);
    // Heading in the Stage's own (local) space. Object3D.lookAt() takes a WORLD point,
    // and the Stage is rotated and scaled (smaller on phones), so lookAt pointed the
    // scooter off the road. The model faces +z, hence atan2(x, z).
    g.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
  });
  return <group ref={ref}><Scooter /></group>;
}

/** The road itself: a tube along the route, squashed flat into a ribbon. */
function Road() {
  const geometry = useMemo(() => new THREE.TubeGeometry(ROUTE, 160, 0.34, 10, false), []);
  return (
    <mesh geometry={geometry} scale={[1, 0.04, 1]} position={[0, 0.012, 0]}>
      <meshStandardMaterial color="#cdbdf2" roughness={0.9} />
    </mesh>
  );
}

function RouteDots() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = 46;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const d = new THREE.Object3D();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      ROUTE.getPointAt(i / (count - 1), p);
      d.position.set(p.x, 0.03, p.z);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.05, 0.05, 0.02, 12]} />
      <meshStandardMaterial color="#9b5cf0" />
    </instancedMesh>
  );
}

function Stage({ progress }: { progress: RefObject<number> }) {
  const { size } = useThree();
  const k = Math.min(1, Math.max(0.6, size.width / size.height / 1.3));
  return (
    <group scale={k} rotation={[0, -0.15, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[4.6, 64]} />
        <meshStandardMaterial color="#efe7ff" emissive="#e4d8ff" emissiveIntensity={0.55} roughness={0.95} />
      </mesh>
      <Road />
      <RouteDots />
      <group position={[-3.6, 0, 0.6]} rotation={[0, 0.5, 0]}><House wall="#faf7ff" roof="#9b5cf0" chimney /></group>
      <group position={[3.5, 0, -1.9]} rotation={[0, -0.4, 0]}><House wall="#faf7ff" roof="#e879f9" /></group>
      <Tree position={[-1.4, 0, -1.2]} />
      <Tree position={[-0.2, 0, -1.8]} />
      <Tree position={[1.4, 0, 1.8]} />
      <Tree position={[2.6, 0, 1.2]} />
      <Tree position={[-2.6, 0, 2.6]} />
      <Rider progress={progress} />
    </group>
  );
}

export default function DeliveryScene({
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
      camera={{ position: [0, 7.6, 10.4], fov: 36 }}
      gl={{ antialias: tier === "high", alpha: true, powerPreference: "low-power" }}
      frameloop={active ? "always" : "never"}
      onCreated={({ camera }) => {
        camera.lookAt(0, 0, 0);
        onReady();
      }}
      style={{ pointerEvents: "none" }}
    >
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 8, 5]} intensity={2} color="#fff6e8" />
      <directionalLight position={[-5, 3, -4]} intensity={0.7} color="#c4a8ff" />
      <Stage progress={progress} />
    </Canvas>
  );
}
