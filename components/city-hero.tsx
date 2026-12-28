"use client";

/**
 * Hero: the agent's listings in the REAL city.
 * A full-bleed 3D map of Philadelphia — actual streets and building footprints, extruded and lit by
 * a low afternoon sun — with the camera flying from listing to listing and slowly orbiting each one.
 * The focused listing's own photography sits in a card over the city; one tap launches its campaign.
 *
 * Engines, best available first:
 *   google   — Google Photorealistic 3D (aerial photography of the real blocks) when
 *              NEXT_PUBLIC_GOOGLE_MAPS_KEY is set (Vercel env only).
 *   maplibre — MapLibre GL + OpenFreeMap vector tiles (OpenStreetMap data), no key needed.
 *   photo    — the photography hero (components/homes-hero.tsx) if WebGL or the tiles are unavailable.
 * Nothing here is illustrated: every street, footprint and photo is real.
 */

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { preconnect, preload } from "react-dom";
import type { Map as MLMap, Marker as MLMarker } from "maplibre-gl";
import { AtlasOrb } from "@/components/brand";
import { AtlasGreeting } from "@/components/atlas";
import HomesHero from "@/components/homes-hero";
import { SEED_HOMES, homesFromCampaigns, seedToListing, type SeedHome } from "@/lib/homes";
import { listCampaigns, setPrefill } from "@/lib/store";

const AUTO_MS = 15000; // how long each listing holds its frame before the tour moves on
const HOLD_MS = 4500; // after the user lets go of the camera: ease back to the frame after this
const TAP_HOLD_MS = 7000; // after an arrow / pin tap: hold that listing before the tour resumes
// The photoreal camera stays in a high aerial oblique: Google's tiles smear near the ground, so no
// gesture may reach those angles. Tilt is the angle from straight down (0 = top-down).
const G_FRAME = { tilt: 62, range: 300 }; // the held "hero" framing of a listing (camera ≈140 m up)
const G_FRAME_WIDE = { tilt: 55, range: 1800 }; // a listing we can't place: the skyline from afar
const G_CLAMP = { minTilt: 42, maxTilt: 68, minAltitude: 95, maxAltitude: 1600, roll: 0 };
const G_FENCE = { lat: 0.006, lng: 0.008 }; // how far a nudge may pan from the listing (~650 m)
const fenceAround = (c: { lat: number; lng: number }) => ({
  north: c.lat + G_FENCE.lat,
  south: c.lat - G_FENCE.lat,
  east: c.lng + G_FENCE.lng,
  west: c.lng - G_FENCE.lng,
});
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"; // real parks, water, road hierarchy
const PHILLY = { lng: -75.1652, lat: 39.9526 }; // City Hall: the view for a listing we can't place yet
const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
const GOOGLE_CB = "__llGoogleMapsReady";
const GOOGLE_SRC = GOOGLE_KEY
  ? `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_KEY)}&v=beta&libraries=maps3d&loading=async&callback=${GOOGLE_CB}`
  : null;
const GOOGLE_HOSTS = ["https://maps.googleapis.com", "https://keyhole-pa.googleapis.com", "https://www.gstatic.com"];

// Start downloading Google's loader the moment this chunk arrives — before React hydrates — so the
// 3D scene is already streaming by the time the hero mounts. Google's loader defines importLibrary
// only once the API has booted (after the script's own load event), hence the callback.
function primeGoogle(): HTMLScriptElement | null {
  if (!GOOGLE_SRC || typeof document === "undefined") return null;
  const existing = document.querySelector<HTMLScriptElement>("script[data-ll-maps]");
  if (existing) return existing;
  const w = window as unknown as Record<string, unknown>;
  if (typeof w[GOOGLE_CB] !== "function") w[GOOGLE_CB] = () => {};
  const s = document.createElement("script");
  s.src = GOOGLE_SRC;
  s.async = true;
  s.dataset.llMaps = "1";
  s.addEventListener("error", () => {
    s.dataset.llMapsFailed = "1";
  });
  document.head.appendChild(s);
  return s;
}
if (typeof window !== "undefined") primeGoogle();
const LOAD_TIMEOUT = 14000;
// Google streams the whole 3D scene before its first steady frame; give it longer before falling back
const GOOGLE_LOAD_TIMEOUT = 30000;
const GOOGLE_LOAD_TIMEOUT_PHONE = 18000; // phones get the OpenStreetMap city sooner if the 3D scene will not paint

type Engine = "boot" | "google" | "maplibre" | "photo";

/* eslint-disable @typescript-eslint/no-explicit-any -- Google's maps3d web components have no bundled types */
declare global {
  interface Window {
    google?: any;
  }
}

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const placed = (h: SeedHome): h is SeedHome & { lat: number; lng: number } => typeof h.lat === "number" && typeof h.lng === "number";
const bearingFor = (i: number) => ((i * 53) % 360) - 40;

export default function CityHero() {
  const router = useRouter();
  const [mine, setMine] = useState<SeedHome[]>([]);
  const homes = useMemo(() => [...mine, ...SEED_HOMES], [mine]);
  const [index, setIndex] = useState(0);
  const [shot, setShot] = useState(0);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [reduceMotion, setReduceMotion] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [paused, setPaused] = useState(false);
  const [engine, setEngine] = useState<Engine>("boot");
  const [ready, setReady] = useState(false);
  const [steady, setSteady] = useState(false); // Google engine: first fully rendered frame
  const [touched, setTouched] = useState(false); // user is driving the camera → hold the tour

  if (GOOGLE_SRC) {
    for (const h of GOOGLE_HOSTS) preconnect(h);
    preload(GOOGLE_SRC, { as: "script" });
  }

  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<MLMarker[]>([]);
  const mlRef = useRef<typeof import("maplibre-gl") | null>(null);
  const g3dRef = useRef<any>(null);
  const firstFlight = useRef(true); // the opening move is short so the scene is "there" sooner
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const indexRef = useRef(0);

  /* ---------- client state ---------- */
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frame = requestAnimationFrame(() => {
      setMine(homesFromCampaigns(listCampaigns()));
      setReduceMotion(mq.matches);
      setEngine(!webglOk() ? "photo" : GOOGLE_KEY ? "google" : "maplibre");
    });
    const onMq = () => setReduceMotion(mq.matches);
    mq.addEventListener("change", onMq);
    const onVis = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(frame);
      mq.removeEventListener("change", onMq);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const home = homes[index] ?? homes[0];
  const photos = useMemo(() => home.photos.filter((p) => !broken[p]), [home, broken]);
  const photo = photos[Math.min(shot, Math.max(photos.length - 1, 0))];
  const n = homes.length;

  const go = useCallback(
    (i: number) => {
      setIndex(((i % n) + n) % n);
      setShot(0);
    },
    [n],
  );

  // The user has the camera: the tour pauses and no flight fights their drag. `grab` holds for as
  // long as the pointer is down; `release` (and a wheel tick, or a tap on an arrow / pin) holds a
  // few idle seconds more, then the camera eases back to the listing's frame and the tour resumes.
  const hold = useCallback((ms: number) => {
    setTouched(true);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = ms > 0 ? setTimeout(() => setTouched(false), ms) : null;
  }, []);
  const grabbing = useRef(false);
  const grab = useCallback(() => {
    grabbing.current = true;
    hold(0);
  }, [hold]);
  const release = useCallback(() => {
    grabbing.current = false;
    hold(HOLD_MS);
  }, [hold]);
  const touch = useCallback(() => hold(TAP_HOLD_MS), [hold]);
  useEffect(() => {
    // the pointer can be let go anywhere on the page
    const up = () => {
      if (grabbing.current) release();
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [release]);

  const touring = !reduceMotion && !paused && !launching && !touched && n > 1;

  useEffect(() => {
    if (!touring || !ready) return;
    const t = setTimeout(() => go(index + 1), AUTO_MS);
    return () => clearTimeout(t);
  }, [index, shot, touring, ready, go]);

  useEffect(() => {
    const next = homes[(index + 1) % n];
    if (next?.photos[0]) new Image().src = next.photos[0];
  }, [index, homes, n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  /* ---------- engine: MapLibre (real streets + extruded footprints, no key) ---------- */
  useEffect(() => {
    if (engine !== "maplibre") return;
    let map: MLMap | null = null;
    let cancelled = false;
    let loaded = false;
    const fail = () => {
      if (cancelled || loaded) return;
      cancelled = true;
      setEngine("photo");
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    (async () => {
      const maplibregl = await import("maplibre-gl");
        mlRef.current = maplibregl;
      if (cancelled || !mapEl.current) return;
      // the bundler can't resolve MapLibre's worker URL; we serve the pinned worker file ourselves
      maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const first = homes.find(placed);
      try {
        map = new maplibregl.Map({
          container: mapEl.current,
          style: STYLE_URL,
          center: first ? [first.lng, first.lat] : [PHILLY.lng, PHILLY.lat],
          zoom: first ? 16.8 : 13.5,
          pitch: 62,
          bearing: bearingFor(0),
          maxPitch: 68,
          minZoom: 14.2,
          maxZoom: 18.2,
          canvasContextAttributes: { antialias: true },
          attributionControl: false,
          fadeDuration: 300,
        });
        map.addControl(new maplibregl.AttributionControl({ compact: true }), "top-right");
      } catch {
        fail();
        return;
      }
      const mm = map;
      mapRef.current = mm;
      mm.on("error", (e: any) => {
        // a missing tile, sprite or glyph is fine; a style that never arrives is not
        if (!loaded && !/tile|sprite|glyph|font/i.test(String(e?.error?.message || e?.error || ""))) fail();
      });
      mm.on("load", () => {
        const map = mm;
        loaded = true;
        clearTimeout(timer);
        // flat footprints → real extruded buildings, warm stone in low sun
        for (const id of ["building", "building-top", "building_top", "building-3d"]) if (map.getLayer(id)) map.removeLayer(id);
        const labelLayer = map.getStyle().layers?.find((l: any) => l.type === "symbol" && l.layout?.["text-field"])?.id;
        if (map.getSource("openmaptiles")) map.addLayer(
          {
            id: "ll-buildings",
            type: "fill-extrusion",
            source: "openmaptiles",
            "source-layer": "building",
            minzoom: 13,
            paint: {
              "fill-extrusion-color": [
                "interpolate", ["linear"], ["coalesce", ["get", "render_height"], 9],
                0, "#f7f1e6", 12, "#efe4d2", 35, "#e2d3bb", 90, "#cfbfa4", 200, "#b8a98f",
              ],
              "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13, 0, 14.6, ["coalesce", ["get", "render_height"], 9]],
              "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 13, 0, 14.6, ["coalesce", ["get", "render_min_height"], 0]],
              "fill-extrusion-opacity": 0.96,
              "fill-extrusion-vertical-gradient": true,
            },
          } as any,
          labelLayer,
        );
        try {
          (map as any).setLight({ anchor: "viewport", color: "#fff4dc", intensity: 0.45, position: [1.4, 70, 55] });
          (map as any).setSky({
            "sky-color": "#7fbcf5",
            "horizon-color": "#eaf3ff",
            "fog-color": "#ffffff",
            "sky-horizon-blend": 0.55,
            "horizon-fog-blend": 0.7,
            "fog-ground-blend": 0.85,
            "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 10, 1, 14, 0.6],
          });
        } catch {
          /* older style spec: no sky, still fine */
        }
        setReady(true);
      });
      for (const ev of ["dragstart", "rotatestart", "pitchstart", "zoomstart"] as const) mm.on(ev, grab);
      for (const ev of ["dragend", "rotateend", "pitchend", "zoomend", "wheel"] as const) mm.on(ev, release);
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
    // homes is read once at init; markers/camera have their own effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, grab, release]);

  // gold pins on the real blocks
  useEffect(() => {
    const maplibregl = mlRef.current;
    if (engine !== "maplibre" || !ready || !mapRef.current || !maplibregl) return;
    {
      for (const m of markersRef.current) m.remove();
      markersRef.current = homes.map((h, i) => {
        if (!placed(h)) return null;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "ll-pin";
        el.dataset.index = String(i);
        el.setAttribute("aria-label", `${h.address} — ${h.price}`);
        el.innerHTML = `<span class="ll-pin-price font-display">${h.price || h.address}</span><span class="ll-pin-dot"></span>`;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          go(i);
          touch();
        });
        el.classList.toggle("is-active", i === indexRef.current);
        return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([h.lng, h.lat]).addTo(mapRef.current!);
      }).filter(Boolean) as MLMarker[];
    }
  }, [engine, ready, homes, go, touch]);

  useEffect(() => {
    for (const m of markersRef.current) {
      const el = m.getElement();
      el.classList.toggle("is-active", el.dataset.index === String(index));
    }
  }, [index, ready]);

  // camera: fly to the focused listing, then drift around it slowly; hands off while the user drives
  useEffect(() => {
    const map = mapRef.current;
    if (engine !== "maplibre" || !ready || !map) return;
    if (touched) {
      map.stop();
      return;
    }
    const h = homes[index];
    const target = placed(h)
      ? { center: [h.lng, h.lat] as [number, number], zoom: h.kind === "mixed" ? 17.1 : 17.4, pitch: 64 }
      : { center: [PHILLY.lng, PHILLY.lat] as [number, number], zoom: 14.2, pitch: 58 };
    const bearing = bearingFor(index);
    // keep the block above the cards: the camera centre sits in the upper part of the stage
    const el = map.getContainer();
    const narrow = el.clientWidth < 1024;
    const padding = { top: 80, bottom: Math.round(el.clientHeight * (narrow ? 0.5 : 0.36)), left: 0, right: 0 };
    if (reduceMotion) map.jumpTo({ ...target, bearing, padding });
    else map.flyTo({ ...target, bearing, padding, speed: 0.55, curve: 1.45, essential: true });
    let raf = 0;
    let orbiting = false;
    const onEnd = () => {
      orbiting = true;
    };
    map.once("moveend", onEnd);
    const tick = () => {
      if (orbiting && touring && !map.isMoving()) map.setBearing(map.getBearing() + 0.035);
      raf = requestAnimationFrame(tick);
    };
    if (!reduceMotion) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      map.off("moveend", onEnd);
    };
  }, [engine, ready, index, homes, reduceMotion, touring, touched]);

  /* ---------- engine: Google Photorealistic 3D (when a key is configured) ---------- */
  useEffect(() => {
    if (engine !== "google" || !GOOGLE_KEY) return;
    let cancelled = false;
    const fail = () => {
      if (cancelled) return;
      cancelled = true;
      setEngine("maplibre");
    };
    // Google reports a bad / restricted key or a disabled API by calling this global and
    // painting its own error overlay — so we hand over to MapLibre instead.
    const win = window as unknown as { gm_authFailure?: () => void };
    const prevAuthFailure = win.gm_authFailure;
    win.gm_authFailure = fail;
    // The 3D map does not call gm_authFailure or fire gmp-error for a refused key (wrong referrer,
    // API not enabled): it paints an "Oops" overlay and logs one console.error. Watch for that.
    const prevConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      if (/Google Maps JavaScript API error/i.test(String(args[0]))) fail();
      prevConsoleError(...args);
    };
    // until the first frame is steady the clock is running; no tiles → MapLibre
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    const timer = setTimeout(fail, narrow ? GOOGLE_LOAD_TIMEOUT_PHONE : GOOGLE_LOAD_TIMEOUT);
    let tileWatch: PerformanceObserver | null = null;
    const host = mapEl.current;
    (async () => {
      try {
        if (!window.google?.maps?.importLibrary) {
          await new Promise<void>((res, rej) => {
            const w = window as unknown as Record<string, unknown>;
            const prev = w[GOOGLE_CB] as (() => void) | undefined;
            w[GOOGLE_CB] = () => {
              prev?.();
              res();
            };
            const script = primeGoogle();
            if (!script || script.dataset.llMapsFailed) return rej(new Error("maps script"));
            script.addEventListener("error", () => rej(new Error("maps script")), { once: true });
          });
        }
        const lib = await window.google.maps.importLibrary("maps3d");
        if (cancelled || !host) return;
        const first = homes.find(placed);
        const m = new lib.Map3DElement({
          center: first ? { lat: first.lat, lng: first.lng, altitude: 0 } : { ...PHILLY, altitude: 0 },
          range: G_FRAME.range,
          tilt: G_FRAME.tilt,
          heading: bearingFor(0),
          ...G_CLAMP, // hard limits on every gesture: no near-ground angles, no roll, capped zoom
          mode: lib.MapMode?.HYBRID ?? "HYBRID",
          defaultUIHidden: true,
        });
        m.style.width = "100%";
        m.style.height = "100%";
        m.addEventListener("gmp-error", fail);
        // only a steady, rendered frame counts as loaded (camera events fire even when nothing draws)
        // "loaded" = Google has visibly drawn the scene: a steady frame, or the end of the first camera
        // flight (a steady frame alone can take a while once the camera is touring). Either lifts the
        // shimmer and cancels the fallback clock; a phone that cannot paint the 3D scene gets MapLibre.
        let settledOnce = false;
        const settle = () => {
          if (cancelled || settledOnce) return;
          settledOnce = true;
          clearTimeout(timer);
          setSteady(true);
        };
        m.addEventListener("gmp-steadychange", (e: Event) => {
          if ((e as Event & { isSteady?: boolean }).isSteady) settle();
        });
        m.addEventListener("gmp-animationend", settle, { once: true });
        // imagery streaming in is worth showing right away: drop the "Flying to…" chip a moment after
        // the first 3D tiles arrive (the fallback clock still waits for a painted frame)
        if (typeof PerformanceObserver !== "undefined") {
          try {
            const po = new PerformanceObserver((list) => {
              if (list.getEntries().some((en) => en.name.includes("keyhole-pa.googleapis.com"))) {
                po.disconnect();
                setTimeout(() => {
                  if (!cancelled) setSteady(true);
                }, 800);
              }
            });
            po.observe({ type: "resource", buffered: true });
            tileWatch = po;
          } catch {
            /* observer unsupported — the paint signals still lift it */
          }
        }
        // A gesture on the map proves it is visibly there: stop the fallback clock first (a drag can cut
        // the opening flight short, so its animationend may never come), then hand the camera over.
        m.addEventListener(
          "pointerdown",
          () => {
            settle();
            grab();
          },
          { passive: true },
        );
        m.addEventListener(
          "wheel",
          () => {
            settle();
            release();
          },
          { passive: true },
        );
        homes.forEach((h, i) => {
          if (!placed(h)) return;
          const mk = new lib.Marker3DInteractiveElement({
            position: { lat: h.lat, lng: h.lng, altitude: 2 },
            altitudeMode: "RELATIVE_TO_GROUND",
            extruded: true,
            label: h.price || h.address,
          });
          mk.addEventListener("gmp-click", () => {
            go(i);
            touch();
          });
          m.append(mk);
        });
        host.replaceChildren(m);
        g3dRef.current = m;
        setReady(true);
      } catch (err) {
        console.warn("[hero] Google 3D unavailable, using MapLibre:", err);
        fail();
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      win.gm_authFailure = prevAuthFailure;
      console.error = prevConsoleError;
      tileWatch?.disconnect();
      g3dRef.current = null;
      host?.replaceChildren();
      setReady(false);
      setSteady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, grab, release]);

  // camera: ease into the listing's hero frame and HOLD it (no free orbit — the photoreal tiles only
  // look right from a high oblique). While the user drives, nothing flies; once they let go the camera
  // eases back to the frame. A fence around the listing keeps a nudge from panning away.
  useEffect(() => {
    const m = g3dRef.current;
    if (engine !== "google" || !ready || !m) return;
    const stop = () => {
      try {
        m.stopCameraAnimation?.();
      } catch {
        /* no animation running */
      }
    };
    if (touched) {
      stop();
      return;
    }
    const h = homes[index];
    const center = placed(h) ? { lat: h.lat, lng: h.lng, altitude: 0 } : { ...PHILLY, altitude: 0 };
    const frame = placed(h) ? G_FRAME : G_FRAME_WIDE;
    const camera = { center, tilt: frame.tilt, range: frame.range, heading: bearingFor(index), roll: 0 };
    const fence = () => {
      m.bounds = fenceAround(center);
    };
    m.bounds = null; // the flight path may cross outside the next fence
    let settled: (() => void) | null = null;
    if (reduceMotion) {
      Object.assign(m, camera);
      fence();
    } else {
      m.flyCameraTo({ endCamera: camera, durationMillis: firstFlight.current ? 900 : 2600 });
      firstFlight.current = false;
      settled = fence;
      m.addEventListener("gmp-animationend", settled, { once: true });
    }
    return () => {
      if (settled) m.removeEventListener("gmp-animationend", settled);
      stop();
    };
  }, [engine, ready, index, homes, reduceMotion, touched]);

  /* ---------- actions ---------- */
  function launch(h: SeedHome) {
    setLaunching(true);
    setPrefill(seedToListing(h));
    router.push("/plan");
  }

  if (engine === "photo") return <HomesHero />;

  const pos = String(index + 1).padStart(2, "0");
  const total = String(n).padStart(2, "0");

  return (
    <section className="city-stage relative h-[88svh] min-h-[640px] w-full overflow-hidden" aria-label="Your listings in the city">
      {/* the real city */}
      <div className="absolute inset-0" aria-hidden="true">
        <div ref={mapEl} className="h-full w-full" />
      </div>
      {(!ready || (engine === "google" && !steady)) && (
        <div className="city-loading pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex items-center gap-3 rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-[var(--navy)] shadow-sm backdrop-blur">
            <AtlasOrb size={18} speaking />
            Flying to {home.address}…
          </div>
        </div>
      )}
      {/* legibility: soft white at the edges, never over the heart of the block */}
      <div className="city-shade pointer-events-none absolute inset-0 z-[2]" />

      {n > 1 && (
        <>
          <Arrow dir="prev" onClick={() => { go(index - 1); touch(); }} />
          <Arrow dir="next" onClick={() => { go(index + 1); touch(); }} />
        </>
      )}

      <div className="pointer-events-none relative z-[3] mx-auto flex h-full w-full max-w-6xl flex-col justify-between px-4 pb-4 pt-4 sm:px-8 sm:pb-7 sm:pt-6">
        {/* top */}
        <div className="flex items-start justify-between gap-4">
          <div className="pointer-events-auto max-w-md">
            <AtlasGreeting tone="light" />
            <h1 className="font-display mt-3 text-[1.15rem] font-bold leading-snug text-[var(--ink)] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)] sm:text-[1.45rem]">
              Your listings, launched like you&rsquo;ve got a marketing team.
            </h1>
          </div>
          <div className="hidden shrink-0 items-center gap-3 rounded-full bg-white/70 px-3 py-1.5 backdrop-blur sm:flex" aria-hidden="true">
            <span className="font-display text-sm font-bold tabular-nums text-[var(--navy)]">{pos}</span>
            <span className="h-px w-10 bg-[var(--gold)]" />
            <span className="font-display text-sm font-bold tabular-nums text-[var(--navy)]/50">{total}</span>
          </div>
        </div>

        {/* bottom: listing + its photography */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div key={home.id} className="rise pointer-events-auto min-w-0 flex-1">
            <div className="flex items-stretch gap-3 rounded-2xl border border-white/70 bg-white/85 p-3 shadow-[0_24px_60px_-28px_rgba(11,37,89,0.55)] backdrop-blur-md sm:gap-4 sm:p-5 lg:max-w-[560px]">
              {photo && (
                <button
                  type="button"
                  onClick={() => setShot((s) => (s + 1) % Math.max(photos.length, 1))}
                  className="relative h-[84px] w-[112px] shrink-0 overflow-hidden rounded-xl bg-[var(--navy)] lg:hidden"
                  aria-label="Next photo of this listing"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy / user photo */}
                  <img src={photo} alt="" className="h-full w-full object-cover" onError={() => setBroken((b) => ({ ...b, [photo]: true }))} />
                </button>
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--royal)] sm:text-[11px]">
                  Your listing · {home.area}
                </p>
                <h2 className="font-display mt-1 truncate text-[1.6rem] font-extrabold leading-[1.02] tracking-tight text-[var(--ink)] sm:text-[2.4rem] lg:text-[2.9rem]">
                  {home.address}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-display text-xl font-extrabold text-[var(--navy)] sm:text-2xl">{home.price}</span>
                  <span className="text-[13px] text-[var(--muted)] sm:text-[15px]">{home.meta}</span>
                </p>
                {home.sourceNote && <p className="mt-1 hidden text-[11px] text-[var(--muted)] sm:block">{home.sourceNote}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => launch(home)}
                    disabled={launching}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-4 py-2.5 text-[14px] font-bold text-[var(--navy)] shadow-[0_12px_30px_-12px_rgba(245,183,0,0.9)] transition hover:brightness-105 active:scale-[.98] disabled:opacity-70 sm:w-auto sm:px-5 sm:py-3 sm:text-[15px]"
                  >
                    <AtlasOrb size={20} speaking={launching} />
                    {launching ? "Opening Atlas…" : "Launch this listing's campaign"}
                  </button>
                  <Link
                    href="/plan"
                    className="hidden rounded-xl border border-[var(--navy)]/15 bg-white px-4 py-3 text-center text-[15px] font-semibold text-[var(--navy)] transition hover:bg-[var(--paper)] sm:inline-block"
                  >
                    Plan a new listing
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* photography card (desktop) */}
          {photo && (
            <div key={`card-${home.id}`} className="rise pointer-events-auto hidden w-[400px] shrink-0 lg:block">
              <div className="overflow-hidden rounded-2xl border border-white/70 bg-white/85 p-2 shadow-[0_30px_70px_-30px_rgba(11,37,89,0.6)] backdrop-blur-md">
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--navy)]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy / user photo */}
                  <img
                    key={photo}
                    src={photo}
                    alt={`${home.address}, ${home.area}`}
                    fetchPriority="high"
                    className={`absolute inset-0 h-full w-full object-cover ${reduceMotion ? "" : "hero-drift"}`}
                    onError={() => setBroken((b) => ({ ...b, [photo]: true }))}
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-[var(--navy)] backdrop-blur">
                    Listing photo {Math.min(shot + 1, photos.length)} of {photos.length}
                  </span>
                </div>
                {photos.length > 1 && (
                  <div className="mt-2 flex gap-1.5 overflow-x-auto" aria-label="Photos of this listing">
                    {photos.map((p, i) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setShot(i)}
                        aria-label={`Photo ${i + 1}`}
                        aria-pressed={i === shot}
                        className={`relative h-[46px] w-[62px] shrink-0 overflow-hidden rounded-lg border transition ${
                          i === shot ? "border-[var(--gold)] ring-2 ring-[var(--gold)]/40" : "border-black/10 opacity-75 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy / user photo */}
                        <img src={p} alt="" className="h-full w-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {n > 1 && (
          <div className="pointer-events-auto mt-3 flex items-center gap-1.5" aria-label="Listings">
            {homes.map((h, i) => (
              <button
                key={h.id}
                type="button"
                aria-label={`${h.address} (listing ${i + 1} of ${n})`}
                aria-current={i === index}
                onClick={() => { go(i); touch(); }}
                className="h-[4px] flex-1 overflow-hidden rounded-full bg-[var(--navy)]/20"
              >
                <span
                  key={`${index}-${shot}-${touring}`}
                  className="block h-full origin-left bg-[var(--gold)]"
                  style={{
                    transform: i < index || (i === index && !touring) ? "scaleX(1)" : "scaleX(0)",
                    animation: i === index && touring && ready ? `heroFill ${AUTO_MS}ms linear forwards` : undefined,
                  }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Arrow({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={dir === "prev" ? "Previous listing" : "Next listing"}
      onClick={onClick}
      className={`absolute top-[27%] z-[4] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/80 text-[var(--navy)] shadow-sm backdrop-blur transition hover:bg-white sm:top-1/2 sm:h-12 sm:w-12 ${
        dir === "prev" ? "left-4" : "right-4"
      }`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir === "prev" ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
      </svg>
    </button>
  );
}
