"use client";

/**
 * HomesHero — client wrapper around the three.js world.
 * Owns: drag/swipe → world rotation, selection state, the "launch this
 * listing" card, lazy loading, a no-WebGL fallback, and pausing when offscreen.
 */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { AtlasOrb } from "@/components/brand";
import { SEED_HOMES, seedToListing, type SeedHome } from "@/lib/homes";
import { setPrefill } from "@/lib/store";
import { makeControl, type LabelEls, type WorldControl } from "@/components/homes-world";

const HomesWorld = dynamic(() => import("@/components/homes-world"), {
  ssr: false,
  loading: () => <WorldLoading />,
});

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function HomesHero() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [active, setActive] = useState(true);
  const [launching, setLaunching] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const control = useRef<WorldControl>(makeControl());
  const labelEls = useRef<LabelEls>({});
  const drag = useRef<{ x: number; y: number; lastX: number; lastT: number; moved: boolean } | null>(null);

  useEffect(() => {
    // Browser capabilities are only knowable after mount (this wrapper is server-rendered first).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebgl(hasWebGL());
    setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setIsTouch(window.matchMedia("(pointer: coarse)").matches);
    const el = wrap.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const selected: SeedHome | undefined = SEED_HOMES.find((h) => h.id === selectedId);

  function launch(h: SeedHome) {
    setLaunching(true);
    setPrefill(seedToListing(h));
    router.push("/plan");
  }

  /* ---- drag / swipe → rotate the world (vertical swipes still scroll the page) ---- */
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (e.button !== undefined && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastT: performance.now(), moved: false };
    control.current.vel = 0;
    control.current.lastInteract = performance.now();
  }
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      // horizontal intent rotates; vertical intent on touch is a page scroll — let it go
      if (isTouch && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.moved = true;
      control.current.dragging = true;
    }
    if (!d.moved) return;
    const now = performance.now();
    const stepX = e.clientX - d.lastX;
    const w = wrap.current?.clientWidth || 800;
    control.current.yaw += (stepX / w) * Math.PI * 1.1;
    if (!isTouch) control.current.pitch = Math.min(1, Math.max(0, control.current.pitch - (e.movementY || 0) * 0.0025));
    const dt = Math.max(8, now - d.lastT);
    control.current.vel = ((stepX / w) * Math.PI * 1.1) / (dt / 1000);
    d.lastX = e.clientX;
    d.lastT = now;
    control.current.lastInteract = now;
  }
  function onUp() {
    const c = control.current;
    if (drag.current?.moved) {
      c.vel = Math.max(-6, Math.min(6, c.vel));
    }
    drag.current = null;
    // release a tick later so the click handlers in the scene can read "dragging"
    setTimeout(() => {
      c.dragging = false;
    }, 0);
    c.lastInteract = performance.now();
  }

  return (
    <section ref={wrap} className="hero-sky relative h-[84svh] min-h-[560px] w-full overflow-hidden">
      {/* soft gold sun behind the homes */}
      <div className="hero-sun pointer-events-none absolute inset-0" aria-hidden />

      <div
        className="absolute inset-0"
        style={{ touchAction: "pan-y", cursor: "grab" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
      >
        {webgl === false ? (
          <StaticHomes onPick={(h) => setSelectedId(h.id)} selectedId={selectedId} />
        ) : webgl === true ? (
          <HomesWorld
            homes={SEED_HOMES}
            selectedId={selectedId}
            onSelect={setSelectedId}
            control={control}
            labelEls={labelEls}
            reduceMotion={reduceMotion}
            isTouch={isTouch}
            active={active}
          />
        ) : (
          <WorldLoading />
        )}
      </div>

      {/* price labels: plain DOM, positioned from the 3D scene every frame */}
      {webgl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden={false}>
          {SEED_HOMES.map((h) => (
            <button
              key={h.id}
              type="button"
              ref={(el) => {
                labelEls.current[h.id] = el;
              }}
              onClick={() => {
                if (control.current.dragging) return;
                setSelectedId(selectedId === h.id ? null : h.id);
              }}
              className="home-label pointer-events-auto absolute left-0 top-0"
              data-selected={selectedId === h.id ? "true" : "false"}
              style={{ display: "none" }}
              aria-label={`${h.address}, ${h.price}`}
            >
              <span className="home-label__price">{h.price}</span>
              <span className="home-label__addr">{h.address}</span>
            </button>
          ))}
        </div>
      )}

      {/* top hint */}
      <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-white/60 bg-white/55 px-3.5 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm backdrop-blur sm:top-5">
        {isTouch ? "Swipe to orbit · tap a home" : "Drag to orbit · click a home to launch its campaign"}
      </div>

      {/* bottom overlay: headline, or the selected listing card */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-8">
        <div className="mx-auto flex w-full max-w-6xl items-end">
          <div className="pointer-events-auto w-full max-w-lg rounded-3xl border border-white/70 bg-white/72 p-4 shadow-[0_24px_60px_-28px_rgba(11,37,89,0.45)] backdrop-blur-xl sm:p-7">
            {selected ? (
              <div className="rise" key={selected.id}>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--royal)]">Your listing</p>
                <h2 className="font-display mt-0.5 text-[1.45rem] font-extrabold leading-tight text-[var(--navy)] sm:text-3xl">
                  {selected.address}
                </h2>
                <p className="mt-1 text-[15px] text-[var(--muted)]">
                  <span className="font-bold text-[var(--ink)]">{selected.price}</span> · {selected.meta}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => launch(selected)}
                    disabled={launching}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[.98] disabled:opacity-60 sm:px-5 sm:py-3 sm:text-[15px]"
                    style={{ background: "var(--royal)" }}
                  >
                    <AtlasOrb size={20} label={false} speaking={launching} />
                    {launching ? "Opening Atlas…" : "Launch this listing's campaign"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
                  >
                    Back to all homes
                  </button>
                </div>
              </div>
            ) : (
              <div className="rise">
                <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[var(--navy)] px-2.5 py-1 sm:mb-3 sm:px-3 sm:py-1.5">
                  <AtlasOrb size={18} label={false} />
                  <span className="text-[11px] font-semibold text-[var(--gold-soft)] sm:text-xs">Meet Atlas, your listing marketer</span>
                </div>
                <h1 className="font-display text-[1.55rem] font-extrabold leading-[1.02] text-[var(--navy)] sm:text-[2.6rem]">
                  Your listings, launched like you&rsquo;ve got a marketing team.
                </h1>
                <p className="mt-2 max-w-md text-sm leading-snug text-[var(--muted)] sm:mt-3 sm:text-lg sm:leading-relaxed">
                  <span className="sm:hidden">Tap a home and Atlas writes its whole dated campaign.</span>
                  <span className="hidden sm:inline">
                    Tap a home above and Atlas builds its dated, multi-channel campaign — hooks, captions and a
                    posting schedule — ready to post today.
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 sm:mt-5 sm:gap-4">
                  <Link
                    href="/plan"
                    className="rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[.98] sm:px-5 sm:py-3 sm:text-[15px]"
                    style={{ background: "var(--royal)" }}
                  >
                    Plan a new listing
                  </Link>
                  <span className="text-xs text-[var(--muted)] sm:text-sm">No sign-up. Free to try.</span>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </section>
  );
}

function WorldLoading() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="flex items-center gap-3 rounded-full bg-white/60 px-4 py-2 text-sm font-semibold text-[var(--navy)] backdrop-blur">
        <AtlasOrb size={22} label={false} speaking />
        Lighting up your homes…
      </div>
    </div>
  );
}

/** No-WebGL fallback: the same homes as tappable cards on the gradient sky. */
function StaticHomes({ onPick, selectedId }: { onPick: (h: SeedHome) => void; selectedId: string | null }) {
  return (
    <div className="absolute inset-x-0 top-14 mx-auto grid max-w-3xl grid-cols-2 gap-3 px-4 sm:grid-cols-4">
      {SEED_HOMES.map((h) => (
        <button
          key={h.id}
          type="button"
          onClick={() => onPick(h)}
          className="rounded-2xl border p-3 text-left shadow-md backdrop-blur transition"
          style={
            selectedId === h.id
              ? { background: "var(--navy)", borderColor: "var(--gold)", color: "#fff" }
              : { background: "rgba(255,255,255,0.7)", borderColor: "rgba(255,255,255,0.8)", color: "var(--ink)" }
          }
        >
          <div className="text-lg font-extrabold" style={{ color: selectedId === h.id ? "var(--gold-soft)" : "var(--royal)" }}>
            {h.price}
          </div>
          <div className="text-sm font-semibold">{h.address}</div>
        </button>
      ))}
    </div>
  );
}
