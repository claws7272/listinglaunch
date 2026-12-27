"use client";
/* eslint-disable react-hooks/immutability -- three.js is driven imperatively inside useFrame:
   mutating camera/group/ref state per frame is the idiomatic React Three Fiber pattern. */

/**
 * HomesWorld — a sunny, stylised Philadelphia boulevard you glide through.
 * The agent's listings hang over the street as real-photo glass cards with gold
 * frames; swipe/drag to travel to the next one, tap the focused card to launch its
 * campaign. Gold light-dust drifts through the air (the Getaway touch). Built to
 * run on phones: instanced buildings with a tiny custom shader, few draw calls.
 */

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SeedHome } from "@/lib/homes";

export type LabelEls = Record<string, HTMLElement | null>;

export type WorldControl = {
  travel: number; // how far down the boulevard the world has slid (world units)
  dragDz: number; // live drag offset while the finger is down
  dragging: boolean;
  lastInteract: number; // ms timestamp
  focusRect: { l: number; r: number; t: number; b: number }; // focused card on screen (px), so other labels keep clear of it
};

export function makeControl(): WorldControl {
  return { travel: 0, dragDz: 0, dragging: false, lastInteract: 0, focusRect: { l: 0, r: 0, t: 0, b: 0 } };
}

export const CARD_GAP = 15; // distance between listings along the street
const CARD_START = 9; // z of the first card (negative, ahead of the camera)
export const cardZ = (i: number) => -(CARD_START + i * CARD_GAP);

type Props = {
  homes: SeedHome[];
  index: number; // focused listing
  onIndex: (i: number) => void;
  onLaunch: (home: SeedHome) => void;
  control: React.MutableRefObject<WorldControl>;
  labelEls: React.MutableRefObject<LabelEls>;
  reduceMotion: boolean;
  isTouch: boolean;
  active: boolean; // false when scrolled out of view → pause the frameloop
};

const NAVY = "#0b2559";
const GOLD = "#f5b700";
const GOLD_SOFT = "#ffd454";
const FOG = "#e2ebff";

export default function HomesWorld({ homes, index, onIndex, onLaunch, control, labelEls, reduceMotion, isTouch, active }: Props) {
  return (
    <Canvas
      dpr={[1, isTouch ? 1.5 : 2]}
      frameloop={active ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 2.4, 0], fov: 38, near: 0.1, far: 320 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
        gl.setClearColor(0x000000, 0);
      }}
      style={{ touchAction: "pan-y" }}
    >
      <fog attach="fog" args={[FOG, 55, 240]} />
      <Rig homes={homes} index={index} />

      {/* bright noon light, warm sun from the upper right */}
      <ambientLight intensity={0.55} color="#eaf1ff" />
      <hemisphereLight intensity={0.75} color="#dbe8ff" groundColor="#ffffff" />
      <directionalLight position={[18, 26, -30]} intensity={2.1} color="#fff1cc" />
      <directionalLight position={[-10, 8, 6]} intensity={0.5} color="#bcd3ff" />
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.4} color="#fff7dc" position={[0, 8, -8]} scale={[16, 6, 1]} />
        <Lightformer intensity={1.4} color={GOLD} position={[8, 3, 2]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={1.6} color="#9ec0ff" position={[-8, 2, 2]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={1} color="#ffffff" position={[0, -3, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
      </Environment>

      <Sun />
      <Clouds reduceMotion={reduceMotion} />

      <World homes={homes} index={index} onIndex={onIndex} control={control} reduceMotion={reduceMotion}>
        <Street />
        <Buildings />
        <Trees />
        {homes.map((h, i) => (
          <Card
            key={h.id}
            home={h}
            index={i}
            focused={i === index}
            onTap={() => (i === index ? onLaunch(h) : onIndex(i))}
            control={control}
            labelEl={labelEls}
            reduceMotion={reduceMotion}
          />
        ))}
      </World>

      <Dust count={isTouch ? 600 : 1300} reduceMotion={reduceMotion} />
    </Canvas>
  );
}

/* ------------------------------ framing --------------------------------- */

/** Where the camera sits and where the cards hang, per viewport shape. */
export function framing(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.85) return { fov: 50, camY: 2.6, dist: 10.6, lookY: 3.5, cardY: 5.2, side: 0.6, center: 0, cardScale: 0.74, label: 0.8 }; // phone portrait
  if (aspect < 1.3) return { fov: 44, camY: 2.5, dist: 10.2, lookY: 3.0, cardY: 3.3, side: 1.3, center: 1.2, cardScale: 0.92, label: 0.9 }; // tablet
  return { fov: 38, camY: 2.45, dist: 11.2, lookY: 2.75, cardY: 3.05, side: 1.6, center: 3.1, cardScale: 0.92, label: 1 }; // desktop
}

export function cardX(i: number, f: ReturnType<typeof framing>) {
  return f.center + (i % 2 === 0 ? -f.side : f.side);
}

/** Camera rig: fixed near the origin, looks down the boulevard at the focused card. */
function Rig({ homes, index }: { homes: SeedHome[]; index: number }) {
  const size = useThree((s) => s.size);
  const applied = useRef("");
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    const f = framing(size.width, size.height);
    const key = `${size.width}x${size.height}`;
    if (applied.current !== key) {
      applied.current = key;
      cam.fov = f.fov;
      cam.updateProjectionMatrix();
    }
    const fx = homes.length ? cardX(index, f) : f.center;
    const d = Math.min(dt, 0.05);
    cam.position.x = THREE.MathUtils.damp(cam.position.x, fx * 0.35 + state.pointer.x * 0.12, 3, d);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, f.camY + state.pointer.y * 0.06, 3, d);
    look.set(fx * 0.75, f.lookY, -f.dist);
    cam.lookAt(look);
  });
  return null;
}

/** The sliding world: eases toward the focused card, follows the finger while dragging, auto-advances when idle. */
function World({
  homes,
  index,
  onIndex,
  control,
  reduceMotion,
  children,
}: {
  homes: SeedHome[];
  index: number;
  onIndex: (i: number) => void;
  control: React.MutableRefObject<WorldControl>;
  reduceMotion: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const size = useThree((s) => s.size);
  useFrame((_, dt) => {
    const c = control.current;
    const f = framing(size.width, size.height);
    const d = Math.min(dt, 0.05);
    const target = -f.dist - cardZ(index) + c.dragDz;
    c.travel = THREE.MathUtils.damp(c.travel, target, c.dragging ? 14 : 3.2, d);
    if (ref.current) ref.current.position.z = c.travel;
    if (!reduceMotion && !c.dragging && homes.length > 1) {
      const idle = performance.now() - c.lastInteract;
      if (idle > 9000) {
        c.lastInteract = performance.now();
        onIndex((index + 1) % homes.length);
      }
    }
  });
  return <group ref={ref}>{children}</group>;
}

/* ------------------------------- the city -------------------------------- */

/** Deterministic PRNG (mulberry32) so the city looks the same on every visit. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const Z_NEAR = 24; // city extends from just behind the camera…
const Z_FAR = -250; // …to the hazy skyline

function Street() {
  const length = Z_NEAR - Z_FAR;
  const zc = (Z_NEAR + Z_FAR) / 2;
  const dashes = useMemo(() => {
    const m = new THREE.Matrix4();
    const list: THREE.Matrix4[] = [];
    for (let z = Z_NEAR; z > Z_FAR; z -= 4.2) list.push(m.clone().makeTranslation(0, 0.012, z));
    return list;
  }, []);
  const dashRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const im = dashRef.current;
    if (!im) return;
    dashes.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
  }, [dashes]);
  return (
    <group>
      {/* road */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, zc]} receiveShadow>
        <planeGeometry args={[12.5, length]} />
        <meshStandardMaterial color="#c3d1ea" roughness={0.95} />
      </mesh>
      {/* sidewalks */}
      {[-1, 1].map((s) => (
        <mesh key={s} rotation-x={-Math.PI / 2} position={[s * 9.25, 0.02, zc]}>
          <planeGeometry args={[6, length]} />
          <meshStandardMaterial color="#eef2fb" roughness={0.9} />
        </mesh>
      ))}
      {/* gold curb lines */}
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} rotation-x={-Math.PI / 2} position={[s * 6.25, 0.025, zc]}>
          <planeGeometry args={[0.1, length]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.55} />
        </mesh>
      ))}
      {/* gold centre dashes */}
      <instancedMesh ref={dashRef} args={[undefined, undefined, dashes.length]}>
        <boxGeometry args={[0.16, 0.02, 1.7]} />
        <meshBasicMaterial color={GOLD_SOFT} />
      </instancedMesh>
    </group>
  );
}

/** Instanced glass towers with a tiny custom shader: sunlit faces, gold-lit windows, haze. */
function Buildings() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { matrices, colors } = useMemo(() => {
    const r = rng(20261227);
    const palette = ["#ffffff", "#f2f6ff", "#e4edff", "#d6e3ff", "#c6d7ff", "#fff4dc", "#eaf0ff"].map((c) => new THREE.Color(c));
    const list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    for (const side of [-1, 1]) {
      let z = Z_NEAR - 2;
      while (z > Z_FAR + 10) {
        const far = THREE.MathUtils.clamp((-z - 40) / 160, 0, 1);
        const w = 3.2 + r() * 3.4;
        const d = 3.2 + r() * 3.4;
        const h = 3.5 + r() * 7 + far * r() * 26;
        const x = side * (13.5 + w / 2 + r() * 9 + far * 6);
        pos.set(x, 0, z - d / 2);
        scl.set(w, h, d);
        m.compose(pos, q, scl);
        list.push({ m: m.clone(), c: palette[Math.floor(r() * palette.length)] });
        // a second row behind, denser as it gets far
        if (r() < 0.55 + far * 0.4) {
          const w2 = 3 + r() * 4;
          const h2 = 4 + r() * 10 + far * r() * 34;
          pos.set(side * (26 + w2 / 2 + r() * 14), 0, z - r() * 4);
          scl.set(w2, h2, 3 + r() * 4);
          m.compose(pos, q, scl);
          list.push({ m: m.clone(), c: palette[Math.floor(r() * palette.length)] });
        }
        z -= d + 1.2 + r() * 2.5;
      }
    }
    // skyline landmarks at the end of the boulevard (a nod to Center City)
    const landmarks: [number, number, number, number, number][] = [
      // x, z, w, h, d
      [-9, -236, 9, 48, 9],
      [10, -240, 8, 58, 8],
      [0, -252, 12, 40, 10],
      [-24, -232, 7, 36, 7],
      [24, -234, 7, 32, 7],
      [-40, -228, 10, 26, 8],
      [40, -230, 10, 30, 8],
    ];
    for (const [x, z, w, h, d] of landmarks) {
      pos.set(x, 0, z);
      scl.set(w, h, d);
      m.compose(pos, q, scl);
      list.push({ m: m.clone(), c: palette[2] });
    }
    const matrices = list.map((l) => l.m);
    const colors = new Float32Array(list.length * 3);
    list.forEach((l, i) => l.c.toArray(colors, i * 3));
    return { matrices, colors };
  }, []);

  useEffect(() => {
    const im = ref.current;
    if (!im) return;
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    im.instanceColor.needsUpdate = true;
  }, [matrices, colors]);

  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSun: { value: new THREE.Vector3(18, 26, -30).normalize() },
          uFog: { value: new THREE.Color(FOG) },
          uFogNear: { value: 50 },
          uFogFar: { value: 245 },
          uGold: { value: new THREE.Color("#ffd27a") },
        },
        vertexShader: `
          varying vec3 vWorld; varying vec3 vNormal; varying vec3 vColor;
          void main(){
            mat4 m = modelMatrix;
            #ifdef USE_INSTANCING
              m = m * instanceMatrix;
            #endif
            vec4 wp = m * vec4(position, 1.0);
            vWorld = wp.xyz;
            vNormal = normalize(mat3(m) * normal);
            #ifdef USE_INSTANCING_COLOR
              vColor = instanceColor;
            #else
              vColor = vec3(1.0);
            #endif
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform vec3 uSun; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar; uniform vec3 uGold;
          varying vec3 vWorld; varying vec3 vNormal; varying vec3 vColor;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){
            vec3 n = normalize(vNormal);
            float sun = max(dot(n, uSun), 0.0);
            float sky = 0.55 + 0.45 * n.y;
            vec3 col = vColor * (0.6 * sky + 0.5 * sun * vec3(1.0, 0.97, 0.9));
            if (abs(n.y) < 0.5) {
              float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
              vec2 cell = vec2(floor(u / 0.95), floor(vWorld.y / 1.15));
              vec2 f = vec2(fract(u / 0.95), fract(vWorld.y / 1.15));
              float win = (f.x > 0.2 && f.x < 0.8 && f.y > 0.22 && f.y < 0.78) ? 1.0 : 0.0;
              float lit = step(0.74, hash(cell + floor(vWorld.x * 0.013) * 7.0));
              vec3 glass = mix(vec3(0.52, 0.68, 0.96), vec3(0.86, 0.93, 1.0), sun);
              vec3 winCol = mix(glass, uGold, lit * 0.9);
              col = mix(col, winCol, win * 0.9);
            } else {
              col = vColor * (0.75 + 0.3 * sun);
            }
            float dist = length(vWorld - cameraPosition);
            col = mix(col, uFog, smoothstep(uFogNear, uFogFar, dist));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    []
  );

  return <instancedMesh ref={ref} args={[geo, mat, matrices.length]} frustumCulled={false} />;
}

/** Sidewalk trees: two instanced meshes (trunks + canopies). */
function Trees() {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => {
    const r = rng(7);
    const out: { x: number; z: number; s: number }[] = [];
    for (const side of [-1, 1]) for (let z = Z_NEAR - 6; z > -150; z -= 7 + r() * 5) out.push({ x: side * (7.4 + r() * 0.6), z, s: 0.85 + r() * 0.45 });
    return out;
  }, []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    list.forEach((t, i) => {
      m.makeScale(1, t.s, 1).setPosition(t.x, 0, t.z);
      trunk.current?.setMatrixAt(i, m);
      m.makeScale(t.s, t.s, t.s).setPosition(t.x, 2.1 * t.s, t.z);
      crown.current?.setMatrixAt(i, m);
    });
    if (trunk.current) trunk.current.instanceMatrix.needsUpdate = true;
    if (crown.current) crown.current.instanceMatrix.needsUpdate = true;
  }, [list]);
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, list.length]}>
        <cylinderGeometry args={[0.08, 0.12, 2.2, 6]} />
        <meshStandardMaterial color="#7a6250" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crown} args={[undefined, undefined, list.length]}>
        <icosahedronGeometry args={[0.95, 1]} />
        <meshStandardMaterial color="#8fc39a" roughness={0.8} flatShading />
      </instancedMesh>
    </group>
  );
}

/* --------------------------------- sky ----------------------------------- */

function radialSprite(stops: [number, string][], size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Sun() {
  const tex = useMemo(
    () =>
      radialSprite([
        [0, "rgba(255,255,255,1)"],
        [0.18, "rgba(255,243,200,0.95)"],
        [0.4, "rgba(255,212,84,0.45)"],
        [1, "rgba(255,212,84,0)"],
      ]),
    []
  );
  return (
    <sprite position={[34, 30, -215]} scale={[95, 95, 1]}>
      <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} toneMapped={false} />
    </sprite>
  );
}

function Clouds({ reduceMotion }: { reduceMotion: boolean }) {
  const tex = useMemo(() => {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size / 2;
    const ctx = c.getContext("2d")!;
    const blobs: [number, number, number][] = [
      [70, 70, 48],
      [120, 55, 58],
      [175, 70, 46],
      [100, 85, 40],
      [150, 88, 42],
    ];
    for (const [x, y, r] of blobs) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(0.6, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size / 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const r = rng(99);
    return Array.from({ length: 11 }, () => ({
      x: -120 + r() * 240,
      y: 22 + r() * 18,
      z: -70 - r() * 150,
      s: 26 + r() * 30,
      v: 0.4 + r() * 0.6,
      o: 0.55 + r() * 0.35,
    }));
  }, []);
  useFrame((_, dt) => {
    if (reduceMotion || !group.current) return;
    group.current.children.forEach((s, i) => {
      s.position.x += clouds[i].v * dt;
      if (s.position.x > 140) s.position.x = -140;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <sprite key={i} position={[c.x, c.y, c.z]} scale={[c.s, c.s / 2, 1]}>
          <spriteMaterial map={tex} transparent opacity={c.o} depthWrite={false} fog={false} />
        </sprite>
      ))}
    </group>
  );
}

/* ------------------------------ listing card ----------------------------- */

const CARD_W = 3.4;
const CARD_H = 2.55;

/** Loads a listing photo as a texture; a navy/gold "photo coming" card stands in until it arrives (or if it never does). */
function usePhotoTexture(url: string | undefined, home: SeedHome) {
  const placeholder = useMemo(() => makePlaceholder(home), [home]);
  const [tex, setTex] = useState<THREE.Texture>(placeholder);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (t) => {
        if (!alive) {
          t.dispose();
          return;
        }
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        // cover-fit the card
        const img = t.image as { width: number; height: number };
        const ia = img.width / img.height;
        const ca = CARD_W / CARD_H;
        if (ia > ca) {
          t.repeat.set(ca / ia, 1);
          t.offset.set((1 - ca / ia) / 2, 0);
        } else {
          t.repeat.set(1, ia / ca);
          t.offset.set(0, (1 - ia / ca) / 2);
        }
        setTex(t);
      },
      undefined,
      () => {
        /* keep the placeholder */
      }
    );
    return () => {
      alive = false;
    };
  }, [url]);
  return tex;
}

function makePlaceholder(home: SeedHome) {
  const c = document.createElement("canvas");
  c.width = 800;
  c.height = 600;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 800, 600);
  g.addColorStop(0, "#1d4ed8");
  g.addColorStop(1, "#0b2559");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 800, 600);
  // a soft sun
  const s = ctx.createRadialGradient(620, 150, 0, 620, 150, 220);
  s.addColorStop(0, "rgba(255,212,84,0.55)");
  s.addColorStop(1, "rgba(255,212,84,0)");
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, 800, 600);
  // gold house glyph
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(400, 170);
  ctx.lineTo(520, 280);
  ctx.lineTo(490, 280);
  ctx.lineTo(490, 400);
  ctx.lineTo(310, 400);
  ctx.lineTo(310, 280);
  ctx.lineTo(280, 280);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0b2559";
  ctx.fillRect(375, 330, 50, 70);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 44px 'Bricolage Grotesque', 'Inter', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(home.address, 400, 480);
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = "600 24px 'Inter', system-ui, sans-serif";
  ctx.fillText(home.area || "Photo coming", 400, 525);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Card({
  home,
  index,
  focused,
  onTap,
  control,
  labelEl,
  reduceMotion,
}: {
  home: SeedHome;
  index: number;
  focused: boolean;
  onTap: () => void;
  control: React.MutableRefObject<WorldControl>;
  labelEl: React.MutableRefObject<LabelEls>;
  reduceMotion: boolean;
}) {
  const size = useThree((s) => s.size);
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const sparkle = useRef<THREE.ShaderMaterial>(null);
  const [hover, setHover] = useState(false);
  const focus = useRef(focused ? 1 : 0);
  const anchor = useMemo(() => new THREE.Vector3(), []);
  const corner = useMemo(() => new THREE.Vector3(), []);
  const wp = useMemo(() => new THREE.Vector3(), []);
  const tex = usePhotoTexture(home.photos[0], home);
  const phase = index * 1.9;
  const z = cardZ(index);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const f = framing(size.width, size.height);
    const want = focused ? 1 : hover ? 0.45 : 0;
    focus.current += (want - focus.current) * 0.08;
    if (outer.current) {
      outer.current.position.set(cardX(index, f), 0, z);
    }
    if (inner.current) {
      const bob = reduceMotion ? 0 : Math.sin(t * 0.8 + phase) * 0.06;
      inner.current.position.y = f.cardY + bob + focus.current * 0.12;
      const s = f.cardScale * (0.94 + focus.current * 0.1);
      inner.current.scale.setScalar(s);
      // turn slightly to face the camera
      inner.current.getWorldPosition(wp);
      const ang = Math.atan2(state.camera.position.x - wp.x, state.camera.position.z - wp.z);
      inner.current.rotation.y = ang * 0.7 + (reduceMotion ? 0 : Math.sin(t * 0.35 + phase) * 0.03);
    }
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.12 + focus.current * 0.5;
      glow.current.scale.setScalar(1 + focus.current * 0.25 + (reduceMotion ? 0 : Math.sin(t * 2 + phase) * 0.03));
    }
    if (sparkle.current) {
      sparkle.current.uniforms.uTime.value = t;
      sparkle.current.uniforms.uAlpha.value = focus.current;
    }
    // the focused card publishes its screen rect; other labels hide when they would sit on top of it
    if (focused && inner.current) {
      const W = state.size.width, H = state.size.height;
      corner.set(-CARD_W / 2 - 0.2, CARD_H / 2 + 0.2, 0);
      inner.current.localToWorld(corner).project(state.camera);
      const l = (corner.x * 0.5 + 0.5) * W, t = (-corner.y * 0.5 + 0.5) * H;
      corner.set(CARD_W / 2 + 0.2, -CARD_H / 2 - 0.9, 0);
      inner.current.localToWorld(corner).project(state.camera);
      const r = (corner.x * 0.5 + 0.5) * W, b = (-corner.y * 0.5 + 0.5) * H;
      control.current.focusRect = { l, r, t, b };
    }
    // DOM label under the card
    const el = labelEl.current[home.id];
    if (el && inner.current) {
      anchor.set(0, -CARD_H / 2 - 0.28, 0);
      inner.current.localToWorld(anchor);
      const dist = anchor.distanceTo(state.camera.position);
      anchor.project(state.camera);
      const x = (anchor.x * 0.5 + 0.5) * state.size.width;
      const y = (-anchor.y * 0.5 + 0.5) * state.size.height;
      const fr = control.current.focusRect;
      const covered = !focused && x > fr.l - 40 && x < fr.r + 40 && y > fr.t - 30 && y < fr.b + 30;
      const behind = anchor.z > 1 || dist > 60 || covered;
      const sc = THREE.MathUtils.clamp(9.5 / dist, 0.55, 1.1) * f.label * (0.92 + focus.current * 0.1);
      el.style.display = behind ? "none" : "";
      el.style.transform = `translate(-50%, 0) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      el.style.zIndex = String(Math.round((1 - anchor.z) * 1e5));
      el.style.opacity = String(THREE.MathUtils.clamp(1.6 - dist / 40, 0.35, 1));
    }
  });

  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6 || control.current.dragging) return; // it was a drag, not a tap
    onTap();
  };

  return (
    <group ref={outer}>
      {/* ground: soft shadow + gold glow + a thin gold pin up to the card */}
      <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[1.5, 40]} />
        <meshBasicMaterial color={NAVY} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh ref={glow} position={[0, 0.04, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[1.3, 40]} />
        <meshBasicMaterial color={GOLD_SOFT} transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 2.4, 8]} />
        <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} emissive="#8a6200" emissiveIntensity={0.3} />
      </mesh>

      <group
        ref={inner}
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
        {/* gold rim */}
        <RoundedBox args={[CARD_W + 0.42, CARD_H + 0.42, 0.06]} radius={0.14} smoothness={4} position={[0, 0, -0.04]}>
          <meshStandardMaterial color={GOLD} metalness={0.65} roughness={0.3} emissive="#7a5a00" emissiveIntensity={0.25} />
        </RoundedBox>
        {/* white glass frame */}
        <RoundedBox args={[CARD_W + 0.3, CARD_H + 0.3, 0.12]} radius={0.12} smoothness={4}>
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.05} clearcoat={1} clearcoatRoughness={0.1} envMapIntensity={1.2} />
        </RoundedBox>
        {/* the photo */}
        <mesh position={[0, 0, 0.065]}>
          <planeGeometry args={[CARD_W, CARD_H]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        {/* sheen */}
        <mesh position={[0, 0, 0.068]}>
          <planeGeometry args={[CARD_W, CARD_H]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.06} depthWrite={false} />
        </mesh>
        <Sparkle matRef={sparkle} />
      </group>
    </group>
  );
}

/** A ring of gold sparks that wakes up around the focused card. */
function Sparkle({ matRef }: { matRef: React.RefObject<THREE.ShaderMaterial | null> }) {
  const { positions, seeds } = useMemo(() => {
    const r = rng(5);
    const n = 110;
    const positions = new Float32Array(n * 3);
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const rad = 2.05 + r() * 0.7;
      positions[i * 3] = Math.cos(a) * rad * 1.15;
      positions[i * 3 + 1] = Math.sin(a) * rad * 0.8;
      positions[i * 3 + 2] = (r() - 0.5) * 0.6;
      seeds[i] = r();
    }
    return { positions, seeds };
  }, []);
  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-seed" args={[seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={{
          uTime: { value: 0 },
          uAlpha: { value: 0 },
          uPixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio : 1, 2) },
          uGold: { value: new THREE.Color(GOLD_SOFT) },
        }}
        vertexShader={`
          attribute float seed; uniform float uTime; uniform float uPixelRatio; uniform float uAlpha;
          varying float vA;
          void main(){
            float a = uTime * (0.25 + seed * 0.3);
            vec3 p = position;
            float c = cos(a), s = sin(a);
            p.xy = mat2(c, -s, s, c) * p.xy;
            p.z += sin(uTime * 2.0 + seed * 30.0) * 0.15;
            vA = uAlpha * (0.4 + 0.6 * abs(sin(uTime * 3.0 + seed * 40.0)));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (5.0 + seed * 9.0) * uPixelRatio * uAlpha / -mv.z * 4.0;
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uGold; varying float vA;
          void main(){
            float d = distance(gl_PointCoord, vec2(0.5));
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(mix(uGold, vec3(1.0), 0.3), a * vA);
          }`}
      />
    </points>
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
          uBlue: { value: new THREE.Color("#ffffff") },
        }}
        vertexShader={`
          attribute float seed;
          uniform float uTime; uniform float uPixelRatio;
          varying float vSeed; varying float vFade;
          void main(){
            vSeed = seed;
            vec3 p = position;
            float t = uTime * (0.15 + seed * 0.22);
            p.y = mod(p.y + t, 9.0);
            p.x += sin(uTime * 0.4 + seed * 20.0) * 0.3;
            p.z += cos(uTime * 0.33 + seed * 17.0) * 0.3;
            vFade = smoothstep(0.0, 1.0, p.y) * (1.0 - smoothstep(6.5, 9.0, p.y));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (5.0 + seed * 12.0) * uPixelRatio / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`}
        fragmentShader={`
          uniform vec3 uGold; uniform vec3 uBlue;
          varying float vSeed; varying float vFade;
          void main(){
            float d = distance(gl_PointCoord, vec2(0.5));
            float a = smoothstep(0.5, 0.05, d);
            vec3 col = mix(uBlue, uGold, step(0.3, vSeed));
            gl_FragColor = vec4(col, a * vFade * (0.4 + vSeed * 0.5));
          }`}
      />
    </points>
  );
}

/** Seeded, deterministic particle field in front of the camera. */
function buildDust(count: number) {
  const r = rng(0x9e3779b9 ^ count);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (r() - 0.5) * 20;
    positions[i * 3 + 1] = r() * 9;
    positions[i * 3 + 2] = -1 - r() * 34;
    seeds[i] = r();
  }
  return { positions, seeds };
}
