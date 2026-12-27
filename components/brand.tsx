import Link from "next/link";
import React from "react";

export function AtlasAvatar({ size = 48 }: { size?: number }) {
  return (
    <span
      className="inline-grid place-items-center rounded-full text-white font-bold shadow-md shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "linear-gradient(135deg, var(--brand-blue), var(--brand-blue-dark))",
        border: "2px solid var(--brand-yellow)",
      }}
      aria-hidden
    >
      A
    </span>
  );
}

export function Header() {
  return (
    <header className="w-full border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span
            className="grid h-7 w-7 place-items-center rounded-md text-white text-sm font-black"
            style={{ background: "var(--brand-blue)" }}
          >
            L
          </span>
          <span className="font-extrabold tracking-tight text-slate-900">
            Listing<span style={{ color: "var(--brand-blue)" }}>Launch</span>
          </span>
        </Link>
        <Link
          href="/campaigns"
          className="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          Saved
        </Link>
      </div>
    </header>
  );
}
