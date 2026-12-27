"use client";

/**
 * Hero: the agent's listings as full-bleed photography.
 * The focused listing's own photo fills the viewport (slow cinematic drift), with the address,
 * price and a one-tap "launch its campaign" over it. Swipe / arrows / keys move to the next listing;
 * the filmstrip switches between the listing's photos. Nothing here is illustrated — if a listing has
 * no photo yet, a quiet brand gradient stands in until one is added in the planner.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { AtlasOrb } from "@/components/brand";
import { SEED_HOMES, homesFromCampaigns, seedToListing, type SeedHome } from "@/lib/homes";
import { listCampaigns, setPrefill } from "@/lib/store";

const AUTO_MS = 7500;

export default function HomesHero() {
  const router = useRouter();
  const [mine, setMine] = useState<SeedHome[]>([]);
  const homes = useMemo(() => [...mine, ...SEED_HOMES], [mine]);
  const [index, setIndex] = useState(0);
  const [shot, setShot] = useState(0); // which of the focused listing's photos is showing
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [reduceMotion, setReduceMotion] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [paused, setPaused] = useState(false);
  const lastInteract = useRef(0);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    // client-only state (localStorage, media queries) is read after mount so SSR markup stays stable
    const frame = requestAnimationFrame(() => {
      setMine(homesFromCampaigns(listCampaigns()));
      setReduceMotion(mq.matches);
    });
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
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

  const home = homes[index] ?? homes[0];
  const photos = useMemo(() => home.photos.filter((p) => !broken[p]), [home, broken]);
  const photo = photos[Math.min(shot, Math.max(photos.length - 1, 0))];

  const go = useCallback(
    (i: number) => {
      const n = homes.length;
      setIndex(((i % n) + n) % n);
      setShot(0);
      lastInteract.current = performance.now();
    },
    [homes.length],
  );

  // auto-advance when idle (not with reduced motion, not while hidden or launching)
  useEffect(() => {
    if (reduceMotion || paused || launching || homes.length < 2) return;
    const t = setTimeout(() => go(index + 1), AUTO_MS);
    return () => clearTimeout(t);
  }, [index, shot, reduceMotion, paused, launching, homes.length, go]);

  // warm the next listing's first photo so the crossfade is instant
  useEffect(() => {
    const next = homes[(index + 1) % homes.length];
    if (next?.photos[0]) {
      const img = new Image();
      img.src = next.photos[0];
    }
  }, [index, homes]);

  // keyboard: ← → between listings (ignored while typing)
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

  function launch(h: SeedHome) {
    setLaunching(true);
    setPrefill(seedToListing(h));
    router.push("/plan");
  }

  /* swipe left/right between listings; vertical swipes still scroll the page */
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (e.button !== undefined && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  }
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) > 8 && Math.abs(e.clientX - d.x) > Math.abs(e.clientY - d.y)) d.moved = true;
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (d.moved && Math.abs(dx) > 48) go(dx < 0 ? index + 1 : index - 1);
  }

  const n = homes.length;
  const pos = String(index + 1).padStart(2, "0");
  const total = String(n).padStart(2, "0");

  return (
    <section
      className="hero-stage relative h-[88svh] min-h-[620px] w-full select-none overflow-hidden text-white"
      aria-label="Your listings"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => (drag.current = null)}
      style={{ touchAction: "pan-y" }}
    >
      {/* ---- photography ---- */}
      {homes.map((h, i) => {
        const active = i === index;
        const src = active ? photo : h.photos.find((p) => !broken[p]);
        return (
          <div
            key={h.id}
            className="absolute inset-0 transition-opacity duration-[1100ms] ease-out"
            style={{ opacity: active ? 1 : 0, zIndex: active ? 1 : 0 }}
            aria-hidden={!active}
          >
            <div className="hero-nophoto absolute inset-0" />
            {src && (
              // eslint-disable-next-line @next/next/no-img-element -- same-origin proxy / user photo; needs onError fallback
              <img
                key={src}
                src={src}
                alt={active ? `${h.address}, ${h.area}` : ""}
                fetchPriority={i === 0 ? "high" : "auto"}
                decoding="async"
                draggable={false}
                onError={() => setBroken((b) => (b[src] ? b : { ...b, [src]: true }))}
                className={`absolute inset-0 h-full w-full object-cover ${active && !reduceMotion ? "hero-drift" : ""}`}
                style={{ animationDirection: index % 2 ? "reverse" : "normal" }}
              />
            )}
          </div>
        );
      })}
      {/* legibility: deep navy from the bottom, a soft vignette left, a hint of shade under the header */}
      <div className="hero-shade pointer-events-none absolute inset-0 z-[2]" />

      {/* ---- arrows (desktop) ---- */}
      {n > 1 && (
        <>
          <Arrow dir="prev" onClick={() => go(index - 1)} />
          <Arrow dir="next" onClick={() => go(index + 1)} />
        </>
      )}

      {/* ---- copy ---- */}
      <div className="relative z-[3] mx-auto flex h-full w-full max-w-6xl flex-col justify-between px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-7">
        <div className="flex items-start justify-between gap-4">
          <div className="max-w-md">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[rgba(7,17,42,0.45)] px-3 py-1.5 backdrop-blur">
              <AtlasOrb size={18} />
              <span className="text-xs font-semibold text-[var(--gold-soft)]">Meet Atlas, your listing marketer</span>
            </div>
            <h1 className="font-display mt-3 text-[1.2rem] font-bold leading-snug text-white/95 sm:text-[1.45rem]">
              Your listings, launched like you&rsquo;ve got a marketing team.
            </h1>
          </div>
          <div className="hidden shrink-0 items-center gap-3 sm:flex" aria-hidden="true">
            <span className="font-display text-sm font-bold tabular-nums text-white/90">{pos}</span>
            <span className="h-px w-10 bg-[var(--gold)]" />
            <span className="font-display text-sm font-bold tabular-nums text-white/50">{total}</span>
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div key={home.id} className="rise min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--gold)] sm:text-xs">
              Your listing · {home.area}
            </p>
            <h2 className="font-display mt-2 text-[2.35rem] font-extrabold leading-[0.98] tracking-tight text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.35)] sm:text-[3.6rem] lg:text-[4.4rem]">
              {home.address}
            </h2>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-display text-2xl font-extrabold text-[var(--gold-soft)] sm:text-3xl">{home.price}</span>
              <span className="text-[15px] text-white/85 sm:text-base">{home.meta}</span>
            </p>
            {home.sourceNote && <p className="mt-1 text-xs text-white/50">{home.sourceNote}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => launch(home)}
                disabled={launching}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-5 py-3 text-[15px] font-bold text-[var(--navy)] sm:w-auto shadow-[0_12px_30px_-12px_rgba(245,183,0,0.8)] transition hover:brightness-105 active:scale-[.98] disabled:opacity-70"
              >
                <AtlasOrb size={20} speaking={launching} />
                {launching ? "Opening Atlas…" : "Launch this listing's campaign"}
              </button>
              <Link
                href="/plan"
                className="w-full rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-center text-[15px] font-semibold text-white backdrop-blur transition hover:bg-white/20 sm:w-auto"
              >
                Plan a new listing
              </Link>
            </div>
          </div>

          {photos.length > 1 && (
            <div className="flex shrink-0 gap-2 overflow-x-auto pb-1 lg:max-w-[46%] lg:justify-end" aria-label="Photos of this listing">
              {photos.map((p, i) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setShot(i);
                    lastInteract.current = performance.now();
                  }}
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={i === shot}
                  className={`relative h-[52px] w-[70px] shrink-0 overflow-hidden rounded-lg border transition sm:h-[60px] sm:w-[82px] ${
                    i === shot ? "border-[var(--gold)] ring-2 ring-[var(--gold)]/40" : "border-white/30 opacity-80 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy / user photo */}
                  <img src={p} alt="" className="h-full w-full object-cover" draggable={false} loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* progress across listings */}
        {n > 1 && (
          <div className="mt-5 flex gap-1.5" aria-label="Listings">
            {homes.map((h, i) => (
              <button
                key={h.id}
                type="button"
                aria-label={`${h.address} (listing ${i + 1} of ${n})`}
                aria-current={i === index}
                onClick={() => go(i)}
                className="hero-progress h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
              >
                <span
                  key={`${index}-${shot}`}
                  className="block h-full origin-left bg-[var(--gold)]"
                  style={{
                    transform: i < index ? "scaleX(1)" : "scaleX(0)",
                    animation: i === index && !reduceMotion && !paused && !launching ? `heroFill ${AUTO_MS}ms linear forwards` : undefined,
                    ...(i === index && (reduceMotion || paused || launching) ? { transform: "scaleX(1)" } : {}),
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
      className={`absolute top-1/2 z-[4] hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur transition hover:bg-white/25 sm:grid ${
        dir === "prev" ? "left-4" : "right-4"
      }`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir === "prev" ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
      </svg>
    </button>
  );
}
