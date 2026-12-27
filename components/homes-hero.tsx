"use client";

/**
 * HomesHero — client wrapper around the three.js boulevard.
 * Owns: swipe/drag → travel to the next listing, the focused-listing panel with
 * its photo strip and "launch" button, lazy loading, a no-WebGL fallback, and
 * pausing when offscreen. The homes are Carlos's seed listings plus any campaign
 * the agent has saved on this device.
 */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { AtlasOrb } from "@/components/brand";
import { SEED_HOMES, homesFromCampaigns, seedToListing, type SeedHome } from "@/lib/homes";
import { listCampaigns, setPrefill } from "@/lib/store";
import { CARD_GAP, makeControl, type LabelEls, type WorldControl } from "@/components/homes-world";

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
  const [index, setIndex] = useState(0);
  const [mine, setMine] = useState<SeedHome[]>([]);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [active, setActive] = useState(true);
  const [launching, setLaunching] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const control = useRef<WorldControl>(makeControl());
  const labelEls = useRef<LabelEls>({});
  const drag = useRef<{ x: number; y: number; lastX: number; lastT: number; vel: number; moved: boolean } | null>(null);

  const homes = useMemo(() => [...mine, ...SEED_HOMES], [mine]);
  const focused = homes[Math.min(index, homes.length - 1)];

  useEffect(() => {
    // Browser capabilities and saved campaigns are only knowable after mount (this wrapper is server-rendered first).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebgl(hasWebGL());
    setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setIsTouch(window.matchMedia("(pointer: coarse)").matches);
    try {
      setMine(homesFromCampaigns(listCampaigns()));
    } catch {
      /* no saved campaigns */
    }
    control.current.lastInteract = performance.now();
    const el = wrap.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function go(i: number) {
    const n = homes.length;
    setIndex(((i % n) + n) % n);
    control.current.lastInteract = performance.now();
  }

  function launch(h: SeedHome) {
    setLaunching(true);
    setPrefill(seedToListing(h));
    router.push("/plan");
  }

  /* ---- drag / swipe → slide down the boulevard (vertical swipes still scroll the page) ---- */
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (e.button !== undefined && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastT: performance.now(), vel: 0, moved: false };
    control.current.lastInteract = performance.now();
  }
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      // horizontal intent travels; vertical intent on touch is a page scroll — let it go
      if (isTouch && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.moved = true;
      control.current.dragging = true;
    }
    if (!d.moved) return;
    const now = performance.now();
    const w = wrap.current?.clientWidth || 800;
    control.current.dragDz = (-dx / w) * CARD_GAP * 1.15; // drag left → forward
    const dt = Math.max(8, now - d.lastT);
    d.vel = (e.clientX - d.lastX) / dt; // px per ms
    d.lastX = e.clientX;
    d.lastT = now;
    control.current.lastInteract = now;
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const c = control.current;
    if (d?.moved) {
      const dx = e.clientX - d.x;
      const w = wrap.current?.clientWidth || 800;
      if (dx < -w * 0.08 || d.vel < -0.6) go(index + 1);
      else if (dx > w * 0.08 || d.vel > 0.6) go(index - 1);
    }
    c.dragDz = 0;
    drag.current = null;
    // release a tick later so the click handlers in the scene can read "dragging"
    setTimeout(() => {
      c.dragging = false;
    }, 0);
    c.lastInteract = performance.now();
  }

  return (
    <section ref={wrap} className="hero-sky relative h-[86svh] min-h-[580px] w-full overflow-hidden">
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
          <StaticHomes homes={homes} onPick={(i) => go(i)} index={index} />
        ) : webgl === true ? (
          <HomesWorld
            homes={homes}
            index={index}
            onIndex={go}
            onLaunch={launch}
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

      {/* price labels: plain DOM, positioned under each card from the 3D scene every frame */}
      {webgl && (
        <div className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden" aria-hidden={false}>
          {homes.map((h, i) => (
            <button
              key={h.id}
              type="button"
              ref={(el) => {
                labelEls.current[h.id] = el;
              }}
              onClick={() => {
                if (control.current.dragging) return;
                if (i === index) launch(h);
                else go(i);
              }}
              className="home-label pointer-events-auto absolute left-0 top-0"
              data-selected={i === index ? "true" : "false"}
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
      <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/60 bg-white/60 px-3.5 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-sm backdrop-blur sm:top-5">
        {isTouch ? "Swipe through the city · tap a photo" : "Drag or use the arrows to travel · click a photo to launch its campaign"}
      </div>

      {/* prev / next */}
      {homes.length > 1 && (
        <>
          <NavButton side="left" onClick={() => go(index - 1)} />
          <NavButton side="right" onClick={() => go(index + 1)} />
        </>
      )}

      {/* bottom overlay: headline + the focused listing */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-3 sm:p-8">
        <div className="mx-auto flex w-full max-w-6xl items-end">
          <div className="pointer-events-auto w-full max-w-xl rounded-3xl border border-white/70 bg-white/74 p-4 shadow-[0_24px_60px_-28px_rgba(11,37,89,0.5)] backdrop-blur-xl sm:p-6">
            <div className="hidden sm:block">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[var(--navy)] px-3 py-1.5">
                <AtlasOrb size={18} label={false} />
                <span className="text-xs font-semibold text-[var(--gold-soft)]">Meet Atlas, your listing marketer</span>
              </div>
              <h1 className="font-display text-[2rem] font-extrabold leading-[1.02] text-[var(--navy)]">
                Your listings, launched like you&rsquo;ve got a marketing team.
              </h1>
            </div>
            <h1 className="font-display text-[1.25rem] font-extrabold leading-tight text-[var(--navy)] sm:hidden">
              Tap a home. Atlas launches its campaign.
            </h1>

            {focused && (
              <div className="mt-3 border-t border-[var(--navy)]/10 pt-3 sm:mt-4 sm:pt-4" key={focused.id}>
                <div className="rise flex items-start gap-3">
                  <PhotoStrip home={focused} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--royal)] sm:text-xs">
                      {focused.id.startsWith("c-") ? "Your saved listing" : "Your listing"} · {index + 1} of {homes.length}
                    </p>
                    <h2 className="font-display mt-0.5 truncate text-[1.25rem] font-extrabold leading-tight text-[var(--navy)] sm:text-2xl">
                      {focused.address}
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] text-[var(--muted)] sm:text-[15px]">
                      <span className="font-bold text-[var(--ink)]">{focused.price}</span>
                      {focused.meta ? ` · ${focused.meta}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => launch(focused)}
                    disabled={launching}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[.98] disabled:opacity-60 sm:px-5 sm:py-3 sm:text-[15px]"
                    style={{ background: "var(--royal)" }}
                  >
                    <AtlasOrb size={20} label={false} speaking={launching} />
                    {launching ? "Opening Atlas…" : "Launch this listing's campaign"}
                  </button>
                  <Link href="/plan" className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]">
                    Plan a new listing
                  </Link>
                  <Dots count={homes.length} index={index} onPick={go} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function PhotoStrip({ home }: { home: SeedHome }) {
  const extra = home.photos.slice(1, 4);
  return (
    <div className="flex shrink-0 flex-col gap-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy, sizes are tiny */}
      <img
        src={home.photos[0]}
        alt=""
        width={96}
        height={72}
        className="h-[54px] w-[72px] rounded-lg border border-white object-cover shadow sm:h-[66px] sm:w-[88px]"
        style={{ background: "linear-gradient(135deg, var(--royal), var(--navy))" }}
        onError={(e) => (e.currentTarget.style.color = "transparent")}
      />
      {extra.length > 0 && (
        <div className="hidden gap-1 sm:flex">
          {extra.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element -- same-origin proxy
            <img
              key={src}
              src={src}
              alt=""
              width={40}
              height={30}
              className="h-[20px] w-[27px] rounded border border-white object-cover shadow-sm"
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Dots({ count, index, onPick }: { count: number; index: number; onPick: (i: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="ml-auto flex items-center gap-1.5" aria-label="Listings">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Listing ${i + 1}`}
          onClick={() => onPick(i)}
          className="h-2 rounded-full transition-all"
          style={{ width: i === index ? 20 : 8, background: i === index ? "var(--gold)" : "rgba(11,37,89,0.25)" }}
        />
      ))}
    </div>
  );
}

function NavButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Previous listing" : "Next listing"}
      className={`absolute top-[38%] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-white/70 text-[var(--navy)] shadow-lg backdrop-blur transition hover:bg-white sm:grid ${
        side === "left" ? "left-4" : "right-4"
      }`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {side === "left" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
      </svg>
    </button>
  );
}

function WorldLoading() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="flex items-center gap-3 rounded-full bg-white/60 px-4 py-2 text-sm font-semibold text-[var(--navy)] backdrop-blur">
        <AtlasOrb size={22} label={false} speaking />
        Lighting up your city…
      </div>
    </div>
  );
}

/** No-WebGL fallback: the same homes as tappable photo cards on the sky. */
function StaticHomes({ homes, onPick, index }: { homes: SeedHome[]; onPick: (i: number) => void; index: number }) {
  return (
    <div className="absolute inset-x-0 top-14 mx-auto grid max-w-3xl grid-cols-2 gap-3 px-4 sm:grid-cols-4">
      {homes.map((h, i) => (
        <button
          key={h.id}
          type="button"
          onClick={() => onPick(i)}
          className="overflow-hidden rounded-2xl border text-left shadow-md backdrop-blur transition"
          style={
            index === i
              ? { background: "var(--navy)", borderColor: "var(--gold)", color: "#fff" }
              : { background: "rgba(255,255,255,0.7)", borderColor: "rgba(255,255,255,0.8)", color: "var(--ink)" }
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- same-origin proxy */}
          <img src={h.photos[0]} alt="" className="aspect-[4/3] w-full object-cover" />
          <div className="p-3">
            <div className="text-lg font-extrabold" style={{ color: index === i ? "var(--gold-soft)" : "var(--royal)" }}>
              {h.price}
            </div>
            <div className="text-sm font-semibold">{h.address}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
