import Link from "next/link";
import React from "react";

/**
 * Atlas — a living orb that visibly speaks. Pass `speaking` to pulse the rings.
 */
export function AtlasOrb({
  size = 48,
  speaking = false,
  label = true,
}: {
  size?: number;
  speaking?: boolean;
  label?: boolean;
}) {
  return (
    <span
      className={`relative inline-grid place-items-center shrink-0 ${speaking ? "orb-speaking" : ""}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <span className="orb-ring" />
      <span className="orb-ring" />
      <span
        className="orb-core relative grid place-items-center overflow-hidden rounded-full"
        style={{
          width: size,
          height: size,
          background:
            "radial-gradient(120% 120% at 30% 25%, #3b6fe0 0%, var(--royal) 42%, var(--navy) 100%)",
          boxShadow:
            "inset 0 2px 6px rgba(255,255,255,0.25), inset 0 -8px 16px rgba(8,26,66,0.45), 0 6px 18px -8px rgba(11,37,89,0.6)",
          border: `${Math.max(1.5, size * 0.03)}px solid var(--gold)`,
        }}
      >
        {label && (
          <span
            className="font-display font-extrabold text-white"
            style={{ fontSize: size * 0.44, lineHeight: 1, textShadow: "0 1px 3px rgba(8,26,66,0.5)" }}
          >
            A
          </span>
        )}
        <span
          className="pointer-events-none absolute -left-1/3 top-0 h-full w-1/3"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent)",
          }}
        />
      </span>
    </span>
  );
}

// Back-compat alias used across pages.
export const AtlasAvatar = AtlasOrb;

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      className="relative grid place-items-center rounded-[7px]"
      style={{
        width: size,
        height: size,
        background: "var(--navy)",
        boxShadow: "0 2px 6px -2px rgba(11,37,89,0.5)",
      }}
    >
      <span
        className="font-display font-extrabold text-white"
        style={{ fontSize: size * 0.56, lineHeight: 1 }}
      >
        L
      </span>
      <span
        className="absolute rounded-full"
        style={{
          width: size * 0.2,
          height: size * 0.2,
          right: -size * 0.06,
          top: -size * 0.06,
          background: "var(--gold)",
          boxShadow: "0 0 0 2px var(--paper)",
        }}
      />
    </span>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-20 w-full border-b border-[var(--line)] bg-[var(--paper)]/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-[19px] font-extrabold tracking-tight text-[var(--ink)]">
            Listing<span style={{ color: "var(--royal)" }}>Launch</span>
          </span>
        </Link>
        <Link
          href="/campaigns"
          className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[var(--muted)] transition hover:bg-white hover:text-[var(--ink)]"
        >
          Saved campaigns
        </Link>
      </div>
    </header>
  );
}
