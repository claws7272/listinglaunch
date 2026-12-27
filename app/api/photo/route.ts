import { NextRequest } from "next/server";
import { PHOTO_SOURCES } from "@/lib/homes";

/**
 * Same-origin listing photos for the hero world (WebGL textures need same-origin images).
 *   /api/photo?id=<key>          → one of the agent's own listing photos (server-side allowlist)
 *   /api/photo?address=<text>    → Google Street View of that address, when GOOGLE_MAPS_API_KEY is set
 * Anything else, or a missing key / no imagery, answers 404 and the client draws a placeholder card.
 * The key never leaves the server.
 */
export const runtime = "nodejs";

const DAY = 60 * 60 * 24;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const address = searchParams.get("address");

  if (id) {
    const src = PHOTO_SOURCES[id];
    if (!src) return new Response("Unknown photo", { status: 404 });
    return proxy(src, { "User-Agent": "Mozilla/5.0 (ListingLaunch)" });
  }

  if (address) {
    const key = process.env.GOOGLE_MAPS_API_KEY;
    if (!key) return new Response("Street View not configured", { status: 404 });
    const loc = encodeURIComponent(address.slice(0, 200));
    // Only serve a real photo — never Google's grey "no imagery" tile.
    const meta = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&source=outdoor&key=${key}`, {
      next: { revalidate: DAY },
    })
      .then((r) => r.json())
      .catch(() => null);
    if (!meta || meta.status !== "OK") return new Response("No Street View imagery", { status: 404 });
    return proxy(`https://maps.googleapis.com/maps/api/streetview?size=640x480&fov=75&pitch=4&location=${loc}&source=outdoor&key=${key}`);
  }

  return new Response("Bad request", { status: 400 });
}

async function proxy(url: string, headers?: Record<string, string>) {
  const upstream = await fetch(url, { headers, next: { revalidate: DAY } }).catch(() => null);
  if (!upstream || !upstream.ok) return new Response("Photo unavailable", { status: 404 });
  const type = upstream.headers.get("content-type") || "image/jpeg";
  if (!type.startsWith("image/")) return new Response("Photo unavailable", { status: 404 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Cache-Control": `public, max-age=${DAY}, s-maxage=${DAY * 7}, stale-while-revalidate=${DAY * 30}`,
    },
  });
}
