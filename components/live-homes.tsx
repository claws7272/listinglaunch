"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export type HomePoint = {
  id: string;
  address: string;
  price: string;
  meta: string; // e.g. "3 bed · 1 bath · Row home"
  nx: number; // normalized home position 0..1
  ny: number;
};

type Node = HomePoint & {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bob: number;
  w: number;
  h: number;
  hover: number; // 0..1 eased glow
  _drag?: boolean;
};

type Star = { x: number; y: number; r: number; a: number; tw: number; gold: boolean };

const PRM = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function LiveHomes({ homes }: { homes: HomePoint[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const router = useRouter();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = PRM();
    let W = 0,
      H = 0,
      dpr = 1;
    let raf = 0;
    let t = 0;

    const nodes: Node[] = homes.map((h) => ({
      ...h,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      bob: Math.random() * Math.PI * 2,
      w: 0,
      h: 0,
      hover: 0,
    }));
    let stars: Star[] = [];

    // skyline buildings (normalized widths/heights, filled each resize)
    type Bld = { x: number; w: number; h: number; lit: number[] };
    let skyline: Bld[] = [];

    function layout() {
      const rect = canvas!.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(W * dpr);
      canvas!.height = Math.floor(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      // position home cards. On phones the headline fills the lower half, so
      // tuck the homes into a tidy band across the top so nothing collides.
      const mobile = W < 680;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.w = mobile ? Math.min(W - 40, 250) : Math.min(230, Math.max(176, W * 0.24));
        n.h = 86;
        if (mobile) {
          const col = i % 2;
          const row = Math.floor(i / 2);
          n.x = clamp((col === 0 ? 0.3 : 0.7) * W, n.w / 2 + 10, W - n.w / 2 - 10);
          n.y = clamp((0.14 + row * 0.16) * H, 64, H * 0.46);
        } else {
          n.x = clamp(n.nx * W, n.w / 2 + 12, W - n.w / 2 - 12);
          n.y = clamp(n.ny * H, 70, H * 0.68);
        }
      }

      // starfield density scaled to area
      const count = Math.min(120, Math.floor((W * H) / 14000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H * 0.82,
        r: Math.random() * 1.3 + 0.3,
        a: Math.random() * 0.5 + 0.2,
        tw: Math.random() * Math.PI * 2,
        gold: Math.random() < 0.22,
      }));

      // skyline silhouette
      skyline = [];
      let x = -20;
      while (x < W + 20) {
        const w = 24 + Math.random() * 46;
        const h = 36 + Math.random() * 120 * (0.5 + 0.5 * Math.sin(x / W * Math.PI));
        const litN = Math.floor(Math.random() * 5);
        const lit = Array.from({ length: litN }, () => Math.random());
        skyline.push({ x, w, h, lit });
        x += w + 4 + Math.random() * 10;
      }
    }

    function clamp(v: number, lo: number, hi: number) {
      return Math.max(lo, Math.min(hi, v));
    }
    function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    function draw() {
      t += reduce ? 0.004 : 0.012;

      // --- sky ---
      const g = ctx!.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#081a42");
      g.addColorStop(0.5, "#0b2559");
      g.addColorStop(1, "#061331");
      ctx!.fillStyle = g;
      ctx!.fillRect(0, 0, W, H);

      // moon glow (gold, top-right) — echoes the brand
      const mg = ctx!.createRadialGradient(W * 0.84, H * 0.16, 0, W * 0.84, H * 0.16, Math.max(W, H) * 0.5);
      mg.addColorStop(0, "rgba(245,183,0,0.22)");
      mg.addColorStop(0.25, "rgba(245,183,0,0.08)");
      mg.addColorStop(1, "rgba(245,183,0,0)");
      ctx!.fillStyle = mg;
      ctx!.fillRect(0, 0, W, H);
      ctx!.beginPath();
      ctx!.arc(W * 0.84, H * 0.16, 26, 0, Math.PI * 2);
      ctx!.fillStyle = "rgba(255,212,84,0.9)";
      ctx!.fill();

      // --- stars / dust ---
      for (const s of stars) {
        const tw = reduce ? s.a : s.a * (0.6 + 0.4 * Math.sin(t * 2 + s.tw));
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx!.fillStyle = s.gold ? `rgba(245,183,0,${tw})` : `rgba(210,225,255,${tw})`;
        ctx!.fill();
      }

      // --- skyline silhouette ---
      const baseY = H + 2;
      ctx!.save();
      for (const b of skyline) {
        const top = baseY - b.h;
        ctx!.fillStyle = "rgba(4,12,34,0.92)";
        ctx!.fillRect(b.x, top, b.w, b.h);
        // a few lit windows
        ctx!.fillStyle = "rgba(245,183,0,0.5)";
        for (const l of b.lit) {
          const wy = top + 8 + l * (b.h - 16);
          ctx!.fillRect(b.x + b.w * 0.3, wy, 3, 3);
          ctx!.fillRect(b.x + b.w * 0.6, wy, 3, 3);
        }
      }
      // soft ground haze
      const haze = ctx!.createLinearGradient(0, H * 0.72, 0, H);
      haze.addColorStop(0, "rgba(29,78,216,0)");
      haze.addColorStop(1, "rgba(29,78,216,0.18)");
      ctx!.fillStyle = haze;
      ctx!.fillRect(0, H * 0.72, W, H * 0.28);
      ctx!.restore();

      // --- home cards ---
      for (const n of nodes) {
        const bob = reduce ? 0 : Math.sin(t * 0.9 + n.bob) * 5;
        const cx = n.x;
        const cy = n.y + bob;
        const x = cx - n.w / 2;
        const y = cy - n.h / 2;
        n.hover += ((n._drag ? 1 : 0) - n.hover) * 0.15;

        // glow halo
        const halo = ctx!.createRadialGradient(cx, cy, 10, cx, cy, n.w * 0.9);
        halo.addColorStop(0, `rgba(245,183,0,${0.16 + n.hover * 0.22})`);
        halo.addColorStop(1, "rgba(245,183,0,0)");
        ctx!.fillStyle = halo;
        ctx!.fillRect(cx - n.w, cy - n.h, n.w * 2, n.h * 2);

        // card
        ctx!.save();
        ctx!.shadowColor = "rgba(0,0,0,0.5)";
        ctx!.shadowBlur = 24;
        ctx!.shadowOffsetY = 10;
        rr(ctx!, x, y, n.w, n.h, 16);
        const cg = ctx!.createLinearGradient(x, y, x, y + n.h);
        cg.addColorStop(0, "#ffffff");
        cg.addColorStop(1, "#eef3fb");
        ctx!.fillStyle = cg;
        ctx!.fill();
        ctx!.restore();

        // gold top accent
        ctx!.save();
        rr(ctx!, x, y, n.w, n.h, 16);
        ctx!.clip();
        ctx!.fillStyle = "rgba(245,183,0," + (0.85 + n.hover * 0.15) + ")";
        ctx!.fillRect(x, y, n.w, 4);
        ctx!.restore();

        // little roof mark
        ctx!.beginPath();
        ctx!.moveTo(x + 18, y + 34);
        ctx!.lineTo(x + 28, y + 24);
        ctx!.lineTo(x + 38, y + 34);
        ctx!.closePath();
        ctx!.strokeStyle = "#1d4ed8";
        ctx!.lineWidth = 2;
        ctx!.stroke();
        ctx!.fillStyle = "#1d4ed8";
        ctx!.fillRect(x + 20, y + 34, 16, 10);

        // text
        ctx!.fillStyle = "#0c1322";
        ctx!.font = "700 14px Inter, system-ui, sans-serif";
        ctx!.textBaseline = "alphabetic";
        ctx!.fillText(trunc(ctx!, n.address, n.w - 56), x + 48, y + 30);
        ctx!.fillStyle = "#1d4ed8";
        ctx!.font = "800 15px Inter, system-ui, sans-serif";
        ctx!.fillText(n.price || "", x + 48, y + 50);
        ctx!.fillStyle = "#5b6577";
        ctx!.font = "500 11px Inter, system-ui, sans-serif";
        ctx!.fillText(trunc(ctx!, n.meta, n.w - 24), x + 14, y + 72);
      }

      raf = requestAnimationFrame(draw);
    }

    function trunc(c: CanvasRenderingContext2D, s: string, max: number) {
      if (c.measureText(s).width <= max) return s;
      let str = s;
      while (str.length > 1 && c.measureText(str + "…").width > max) str = str.slice(0, -1);
      return str + "…";
    }

    // --- interaction ---
    let dragging: Node | null = null;
    let downX = 0,
      downY = 0,
      moved = 0;

    function pos(e: PointerEvent) {
      const r = canvas!.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function hit(px: number, py: number): Node | null {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (Math.abs(px - n.x) <= n.w / 2 && Math.abs(py - n.y) <= n.h / 2 + 6) return n;
      }
      return null;
    }
    function onDown(e: PointerEvent) {
      const p = pos(e);
      const n = hit(p.x, p.y);
      if (!n) return;
      dragging = n;
      n._drag = true;
      downX = p.x;
      downY = p.y;
      moved = 0;
      // bring to front
      const idx = nodes.indexOf(n);
      nodes.splice(idx, 1);
      nodes.push(n);
      canvas!.setPointerCapture(e.pointerId);
      canvas!.style.cursor = "grabbing";
    }
    function onMove(e: PointerEvent) {
      const p = pos(e);
      if (dragging) {
        moved += Math.abs(p.x - downX) + Math.abs(p.y - downY);
        dragging.x = clamp(p.x, dragging.w / 2 + 6, W - dragging.w / 2 - 6);
        dragging.y = clamp(p.y, 60, H * 0.72);
        downX = p.x;
        downY = p.y;
      } else {
        canvas!.style.cursor = hit(p.x, p.y) ? "grab" : "default";
      }
    }
    function onUp(e: PointerEvent) {
      if (dragging) {
        const n = dragging;
        n._drag = false;
        dragging = null;
        canvas!.style.cursor = "default";
        if (moved < 6) {
          // treat as tap → launch this listing's campaign
          router.push("/plan");
        }
      }
    }

    layout();
    draw();
    const ro = new ResizeObserver(() => layout());
    ro.observe(canvas);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homes, router]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full touch-none select-none"
      aria-label="Your listings as glowing homes over a Philadelphia night skyline — drag to move, tap to plan a campaign"
    />
  );
}
