import { NextRequest } from "next/server";
import { PHOTO_SOURCES } from "@/lib/homes";

/**
 * Same-origin listing photos for the hero.
 *   /api/photo?id=<key>          → one of the agent's own listing photos (server-side allowlist),
 *                                  served at the largest size Zillow's CDN has for it
 *   /api/photo?address=<text>    → Google Street View of that address, when a Maps key is configured
 * Anything else, or a missing key / no imagery, answers 404 and the client draws a placeholder.
 * The server-side key never leaves the server; NEXT_PUBLIC_GOOGLE_MAPS_KEY (browser key for the
 * photoreal 3D map) is accepted here too, with the site sent as Referer so referrer-restricted keys work.
 */
export const runtime = "nodejs";

const DAY = 60 * 60 * 24;

/** Zillow CDN size variants, biggest first. The allowlist stores the `-o_a` URL; we swap the suffix. */
const VARIANTS = ["uncropped_scaled_within_1536_1152", "cc_ft_1536", "p_f", "o_a", "p_e", "cc_ft_960"];

const mapsKey = () => process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://listinglaunch-second-bloom.vercel.app";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const address = searchParams.get("address");

  if (id) {
    const src = PHOTO_SOURCES[id];
    if (!src) return new Response("Unknown photo", { status: 404 });
    const m = src.match(/^(https:\/\/photos\.zillowstatic\.com\/fp\/[a-f0-9]+)-([a-z0-9_]+)\.jpg$/i);
    const candidates = m ? [...new Set([...VARIANTS.map((v) => `${m[1]}-${v}.jpg`), src])] : [src];
    for (const url of candidates) {
      const res = await proxy(url, { "User-Agent": "Mozilla/5.0 (ListingLaunch)" }, m ? url.slice(m[1].length + 1, -4) : "source");
      if (res) return res;
    }
    return new Response("Photo unavailable", { status: 404 });
  }

  if (address) {
    const key = mapsKey();
    if (!key) return new Response("Street View not configured", { status: 404 });
    const loc = encodeURIComponent(address.slice(0, 200));
    const headers = { Referer: `${SITE}/` };
    // Only serve a real photo — never Google's grey "no imagery" tile.
    const meta = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&source=outdoor&key=${key}`, {
      headers,
      next: { revalidate: DAY },
    })
      .then((r) => r.json())
      .catch(() => null);
    if (!meta || meta.status !== "OK") return new Response("No Street View imagery", { status: 404 });
    const res = await proxy(
      `https://maps.googleapis.com/maps/api/streetview?size=640x480&scale=2&fov=75&pitch=4&location=${loc}&source=outdoor&key=${key}`,
      headers,
      "streetview",
    );
    return res ?? new Response("Photo unavailable", { status: 404 });
  }

  return new Response("Bad request", { status: 400 });
}

async function proxy(url: string, headers: Record<string, string>, variant: string) {
  const upstream = await fetch(url, { headers, next: { revalidate: DAY } }).catch(() => null);
  if (!upstream || !upstream.ok) return null;
  const type = upstream.headers.get("content-type") || "image/jpeg";
  if (!type.startsWith("image/")) return null;
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "X-Photo-Variant": variant,
      "Cache-Control": `public, max-age=${DAY}, s-maxage=${DAY * 7}, stale-while-revalidate=${DAY * 30}`,
    },
  });
}
