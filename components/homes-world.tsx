"use client";
/* eslint-disable react-hooks/immutability -- three.js is driven imperatively inside useFrame:
   mutating camera/group/ref state per frame is the idiomatic React Three Fiber pattern. */

/**
 * HomesWorld — the immersive three.js "live homes" hero.
 * A bright blue + gold world: the agent's listings float as glass homes on
 * navy pads in a ring you orbit (drag / swipe) and tap to launch a campaign.
 * Gold light-dust drifts through the scene. Built to run on phones.
 */

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { useMemo, useRef, useState } from "react";
import type { SeedHome } from "@/lib/homes";

export type LabelEls = Record<string, HTMLElement | null>;

export type WorldControl = {
  yaw: number; // current rotation of the world (radians)
  vel: number; // angular velocity from a fling
  pitch: number; // 0..1 camera height blend
  lastInteract: number; // ms timestamp
  dragging: boolean;
};

export function makeControl(): WorldControl {
  return { yaw: 0.35, vel: 0, pitch: 0.5, lastInteract: 0, dragging: false };
}

type Props = {
  homes: SeedHome[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  control: React.MutableRefObject<WorldControl>;
  labelEls: React.MutableRefObject<LabelEls>; // DOM price labels, positioned from the scene each frame
  reduceMotion: boolean;
  isTouch: boolean;
  active: boolean; // false when scrolled out of view → pause the frameloop
};

const NAVY = "#0b2559";
const ROYAL = "#1d4ed8";
const GOLD = "#f5b700";
const GOLD_SOFT = "#ffd454";
const RING_R = 3.7;

export default function HomesWorld({ homes, selectedId, onSelect, control, labelEls, reduceMotion, isTouch, active }: Props) {
  return (
    <Canvas
      dpr={[1, isTouch ? 1.5 : 2]}
      frameloop={active ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 4.6, 16], fov: 34, near: 0.1, far: 80 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.setClearColor(0x000000, 0);
      }}
      onPointerMissed={(e) => {
        if ((e.target as HTMLElement | null)?.tagName === "CANVAS") onSelect(null);
      }}
      style={{ touchAction: "pan-y" }}
    >
      <Responsive />
      <Rig control={control} reduceMotion={reduceMotion} />

      {/* light: bright day, warm key from the gold side */}
      <ambientLight intensity={0.55} color="#eef4ff" />
      <hemisphereLight intensity={0.7} color="#dfe9ff" groundColor="#ffffff" />
      <directionalLight position={[6, 9, 5]} intensity={1.8} color="#fff4d6" />
      <directionalLight position={[-7, 4, -4]} intensity={0.6} color="#bcd3ff" />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} color="#fff7dc" position={[0, 6, -6]} scale={[12, 5, 1]} />
        <Lightformer intensity={1.6} color={GOLD} position={[6, 2, 3]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={1.6} color="#9ec0ff" position={[-6, 1, 3]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={1} color="#ffffff" position={[0, -3, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>

      <World control={control}>
        <Ground />
        {homes.map((h, i) => {
          const a = (i / homes.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <Home
              key={h.id}
              home={h}
              index={i}
              position={[Math.cos(a) * RING_R, 0, Math.sin(a) * RING_R]}
              selected={selectedId === h.id}
              dimmed={selectedId !== null && selectedId !== h.id}
              onSelect={onSelect}
              control={control}
              labelEl={labelEls}
              reduceMotion={reduceMotion}
            />
          );
        })}
        <ContactShadows position={[0, -1.02, 0]} opacity={0.32} scale={20} blur={2.6} far={4.5} resolution={512} color={NAVY} frames={reduceMotion ? 1 : Infinity} />
      </World>

      <Dust count={isTouch ? 650 : 1400} reduceMotion={reduceMotion} />
    </Canvas>
  );
}

/** Frame the ring for the viewport: farther back on phones; offset right of the text panel on wide screens. */
function framing(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.85) return { fov: 46, z: 23, tx: 0, ty: -3.1, yLo: 6, yHi: 10, label: 0.78 }; // phone portrait
  if (aspect < 1.3) return { fov: 40, z: 19.5, tx: -0.6, ty: -1.4, yLo: 3.5, yHi: 7.5, label: 0.9 }; // tablet
  return { fov: 34, z: 16.5, tx: -2.9, ty: -0.9, yLo: 3.5, yHi: 7.5, label: 1 }; // desktop
}

function Responsive() {
  const size = useThree((s) => s.size);
  const applied = useRef("");
  useFrame((state) => {
    const key = `${size.width}x${size.height}`;
    if (applied.current === key) return;
    applied.current = key;
    const cam = state.camera as THREE.PerspectiveCamera;
    const f = framing(size.width, size.height);
    cam.fov = f.fov;
    cam.position.z = f.z;
    cam.updateProjectionMatrix();
  });
  return null;
}

/** Camera rig: gentle height change from vertical drag, always looks at the ring. */
function Rig({ control, reduceMotion }: { control: React.MutableRefObject<WorldControl>; reduceMotion: boolean }) {
  const target = useMemo(() => new THREE.Vector3(0, -0.9, 0), []);
  useFrame((state) => {
    const { camera } = state;
    const c = control.current;
    const f = framing(state.size.width, state.size.height);
    target.set(f.tx, f.ty, 0);
    const y = THREE.MathUtils.lerp(f.yLo, f.yHi, c.pitch);
    camera.position.y += (y - camera.position.y) * 0.08;
    if (!reduceMotion) {
      // whisper of parallax from the pointer when idle
      const idle = performance.now() - c.lastInteract > 1500;
      const px = idle ? state.pointer.x * 0.25 : 0;
      camera.position.x += (px - camera.position.x) * 0.03;
    }
    camera.lookAt(target);
  });
  return null;
}

/** The rotating world group — drag yaw + fling momentum + slow auto-orbit when idle. */
function World({ control, children }: { control: React.MutableRefObject<WorldControl>; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const c = control.current;
    const d = Math.min(dt, 0.05);
    if (!c.dragging) {
      c.yaw += c.vel * d;
      c.vel *= Math.pow(0.12, d); // friction
      const idleFor = performance.now() - c.lastInteract;
      if (idleFor > 2600) c.yaw += 0.09 * d * Math.min(1, (idleFor - 2600) / 2000);
    }
    if (ref.current) ref.current.rotation.y = c.yaw;
  });
  return <group ref={ref}>{children}</group>;
}

function Ground() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uColor: { value: new THREE.Color("#ffffff") }, uEdge: { value: new THREE.Color("#8fb3ff") } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv; uniform vec3 uColor; uniform vec3 uEdge;
          void main(){
            float d = distance(vUv, vec2(0.5));
            float a = smoothstep(0.5, 0.12, d);
            vec3 col = mix(uEdge, uColor, smoothstep(0.5, 0.0, d));
            gl_FragColor = vec4(col, a * 0.85);
          }`,
      }),
    []
  );
  return (
    <group position={[0, -1.03, 0]}>
      <mesh rotation-x={-Math.PI / 2} material={mat}>
        <circleGeometry args={[15, 64]} />
      </mesh>
      {/* faint gold orbit ring the homes sit on */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]}>
        <ringGeometry args={[RING_R - 0.02, RING_R + 0.02, 128]} />
        <meshBasicMaterial color={GOLD} transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

/* ----------------------------- a single home ----------------------------- */

function Home({
  home,
  index,
  position,
  selected,
  dimmed,
  onSelect,
  control,
  labelEl,
  reduceMotion,
}: {
  home: SeedHome;
  index: number;
  position: [number, number, number];
  selected: boolean;
  dimmed: boolean;
  onSelect: (id: string | null) => void;
  control: React.MutableRefObject<WorldControl>;
  labelEl: React.MutableRefObject<LabelEls>;
  reduceMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const anchor = useMemo(() => new THREE.Vector3(), []);
  const labelY = home.kind === "mixed" ? 2.75 : home.kind === "single" ? 2.2 : 2.45;
  const body = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  const lift = useRef(0);
  const phase = index * 1.7;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const want = selected ? 1 : hover ? 0.6 : 0;
    lift.current += (want - lift.current) * 0.1;
    if (group.current) {
      const bob = reduceMotion ? 0 : Math.sin(t * 0.9 + phase) * 0.08;
      group.current.position.y = bob + lift.current * 0.25;
      // the whole home faces outward from the ring; counter-rotate so labels read
      group.current.rotation.y = -control.current.yaw + (reduceMotion ? 0 : Math.sin(t * 0.3 + phase) * 0.06);
    }
    if (body.current) {
      const s = 1 + lift.current * 0.08;
      body.current.scale.setScalar(s);
    }
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.15 + lift.current * 0.55;
      glow.current.scale.setScalar(1 + lift.current * 0.12 + (reduceMotion ? 0 : Math.sin(t * 2 + phase) * 0.02));
    }
    // project the label anchor to the DOM layer
    const el = labelEl.current[home.id];
    if (el && group.current) {
      anchor.set(0, labelY, 0);
      group.current.localToWorld(anchor);
      const dist = anchor.distanceTo(state.camera.position);
      anchor.project(state.camera);
      const behind = anchor.z > 1;
      const x = (anchor.x * 0.5 + 0.5) * state.size.width;
      const y = (-anchor.y * 0.5 + 0.5) * state.size.height;
      const sc = THREE.MathUtils.clamp(15 / dist, 0.72, 1.12) * framing(state.size.width, state.size.height).label * (1 + lift.current * 0.06);
      el.style.display = behind ? "none" : "";
      el.style.transform = `translate(-50%, -100%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      el.style.zIndex = String(Math.round((1 - anchor.z) * 1e5));
      el.style.opacity = String(dimmed ? 0.6 : 1);
    }
  });

  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6 || control.current.dragging) return; // it was a drag, not a tap
    onSelect(selected ? null : home.id);
  };

  const opacity = dimmed ? 0.55 : 1;

  return (
    <group position={position}>
      <group ref={group}>
        {/* floating navy pad with gold rim */}
        <mesh position={[0, -0.95, 0]} receiveShadow>
          <cylinderGeometry args={[1.45, 1.6, 0.16, 48]} />
          <meshStandardMaterial color={NAVY} roughness={0.35} metalness={0.2} transparent opacity={opacity} />
        </mesh>
        <mesh position={[0, -0.86, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.38, 1.45, 64]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.9 * opacity} />
        </mesh>
        {/* selection glow disc */}
        <mesh ref={glow} position={[0, -0.85, 0]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[1.38, 48]} />
          <meshBasicMaterial color={GOLD_SOFT} transparent opacity={0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>

        <group
          ref={body}
          position={[0, -0.87, 0]}
          onClick={pick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHover(false);
            document.body.style.cursor = "";
          }}
        >
          <HouseShape kind={home.kind} opacity={opacity} />
        </group>

      </group>
    </group>
  );
}

function HouseShape({ kind, opacity }: { kind: SeedHome["kind"]; opacity: number }) {
  const glass = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#e3edff",
        roughness: 0.1,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.86 * opacity,
        envMapIntensity: 1.3,
      }),
    [opacity]
  );
  const gold = useMemo(
    () => new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.28, metalness: 0.65, emissive: new THREE.Color("#8a6200"), emissiveIntensity: 0.18, transparent: true, opacity }),
    [opacity]
  );
  const navy = useMemo(() => new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.5, transparent: true, opacity }), [opacity]);
  const royal = useMemo(() => new THREE.MeshStandardMaterial({ color: ROYAL, roughness: 0.4, metalness: 0.1, transparent: true, opacity }), [opacity]);
  const lamp = useMemo(() => new THREE.MeshBasicMaterial({ color: GOLD_SOFT, transparent: true, opacity: 0.95 * opacity }), [opacity]);

  // dimensions per kind: [w, h, d]
  const dims: Record<SeedHome["kind"], [number, number, number]> = {
    row: [1.15, 1.75, 1.25],
    single: [1.7, 1.15, 1.35],
    mixed: [1.3, 2.25, 1.25],
  };
  const [w, h, d] = dims[kind];
  const zf = d / 2 + 0.006; // front face

  const windows: [number, number][] = [];
  if (kind === "row") windows.push([-0.28, 1.25], [0.28, 1.25], [0.28, 0.72]);
  if (kind === "single") windows.push([-0.5, 0.62], [0.5, 0.62]);
  if (kind === "mixed") windows.push([-0.33, 1.95], [0.33, 1.95], [-0.33, 1.4], [0.33, 1.4]);

  return (
    <group>
      {/* body */}
      <mesh position={[0, h / 2, 0]} material={glass} castShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* door */}
      <mesh position={[kind === "row" ? -0.28 : 0, 0.33, zf]} material={navy}>
        <planeGeometry args={[0.3, 0.66]} />
      </mesh>
      <mesh position={[kind === "row" ? -0.28 : 0, 0.69, zf + 0.001]} material={gold}>
        <planeGeometry args={[0.34, 0.05]} />
      </mesh>
      {/* windows */}
      {windows.map(([x, y], i) => (
        <mesh key={i} position={[x, y, zf]} material={lamp}>
          <planeGeometry args={[0.26, 0.3]} />
        </mesh>
      ))}
      {/* roof per kind */}
      {kind === "single" && (
        <mesh position={[0, h + 0.36, 0]} rotation-y={Math.PI / 4} material={gold} castShadow>
          <coneGeometry args={[Math.max(w, d) * 0.78, 0.74, 4]} />
        </mesh>
      )}
      {kind === "row" && (
        <>
          <mesh position={[0, h + 0.05, 0]} material={gold}>
            <boxGeometry args={[w + 0.12, 0.1, d + 0.12]} />
          </mesh>
          <mesh position={[0, h + 0.18, -0.3]} material={navy}>
            <boxGeometry args={[0.18, 0.26, 0.18]} />
          </mesh>
        </>
      )}
      {kind === "mixed" && (
        <>
          {/* storefront band */}
          <mesh position={[0, 0.5, 0]} material={royal}>
            <boxGeometry args={[w + 0.04, 1.0, d + 0.04]} />
          </mesh>
          <mesh position={[0, 1.02, 0]} material={gold}>
            <boxGeometry args={[w + 0.16, 0.08, d + 0.16]} />
          </mesh>
          <mesh position={[0, h + 0.05, 0]} material={gold}>
            <boxGeometry args={[w + 0.1, 0.1, d + 0.1]} />
          </mesh>
          <mesh position={[0, 0.5, zf + 0.03]} material={lamp}>
            <planeGeometry args={[w * 0.72, 0.62]} />
          </mesh>
        </>
      )}
    </group>
  );
}

/* ------------------------------ gold dust -------------------------------- */

function Dust({ count, reduceMotion }: { count: number; reduceMotion: boolean }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const { positions, seeds } = useMemo(() => buildDust(count), [count]);

  useFrame((state) => {
    if (mat.current && !reduceMotion) mat.current.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-seed" args={[seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={{
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio : 1, 2) },
          uGold: { value: new THREE.Color(GOLD_SOFT) },
          uBlue: { value: new THREE.Color("#9ec0ff") },
        }}
        vertexShader={`
          attribute float seed;
          uniform float uTime; uniform float uPixelRatio;
          varying float vSeed; varying float vFade;
          void main(){
            vSeed = seed;
            vec3 p = position;
            float t = uTime * (0.18 + seed * 0.25);
            p.y = mod(p.y + t, 8.0) - 1.0;
            p.x += sin(uTime * 0.4 + seed * 20.0) * 0.25;
            p.z += cos(uTime * 0.33 + seed * 17.0) * 0.25;
            vFade = smoothstep(-1.0, 0.0, p.y) * (1.0 - smoothstep(5.5, 7.0, p.y));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (6.0 + seed * 14.0) * uPixelRatio / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uGold; uniform vec3 uBlue;
          varying float vSeed; varying float vFade;
          void main(){
            float d = distance(gl_PointCoord, vec2(0.5));
            float a = smoothstep(0.5, 0.05, d);
            vec3 col = mix(uBlue, uGold, step(0.35, vSeed));
            gl_FragColor = vec4(col, a * vFade * (0.45 + vSeed * 0.45));
          }`}
      />
    </points>
  );
}

/** Seeded, deterministic particle field (mulberry32) so every visit looks the same. */
function buildDust(count: number) {
  let t = 0x9e3779b9 ^ count;
  const rnd = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(rnd()) * 9;
    const a = rnd() * Math.PI * 2;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = rnd() * 7 - 1;
    positions[i * 3 + 2] = Math.sin(a) * r;
    seeds[i] = rnd();
  }
  return { positions, seeds };
}
