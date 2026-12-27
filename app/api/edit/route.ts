import { NextResponse } from "next/server";
import { Listing, Post } from "@/lib/types";
import { ATLAS_SYSTEM, COPY_FRAMEWORK } from "@/lib/atlas";
import { callLLM, extractJSON, hasLLM } from "@/lib/llm";
import { copyRegen } from "@/lib/edit-fallback";

export const maxDuration = 60;

export async function POST(req: Request) {
  let listing: Listing, post: Post, instruction: string;
  try {
    const body = await req.json();
    listing = body.listing;
    post = body.post;
    instruction = String(body.instruction || "Rewrite this post, keep it strong.");
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  if (!hasLLM()) {
    return NextResponse.json({ post: copyRegen(listing, post), usedAI: false });
  }

  const prompt = `Rewrite ONE post from a real-estate listing campaign.

LISTING CONTEXT: ${listing.propertyType || "home"} in ${listing.address || listing.area}, ${listing.price || "[add price]"}, ${listing.beds || "?"} bed / ${listing.baths || "?"} bath. Features: ${listing.features}. Likely buyer: ${listing.buyer}.

CURRENT POST (platform ${post.platform}):
hook: ${post.hook}
caption: ${post.caption}
cta: ${post.cta}

CHANGE REQUESTED: ${instruction}

${COPY_FRAMEWORK}

Keep it truthful and Fair-Housing safe. Respond with ONLY a JSON object:
{"hook":"...","caption":"...","cta":"...","hashtags":["#..."]}`;

  try {
    const text = await callLLM({
      system: ATLAS_SYSTEM,
      messages: [{ role: "user", content: prompt }],
      maxTokens: 800,
      temperature: 0.85,
    });
    const p = extractJSON<Record<string, unknown>>(text);
    const updated: Post = {
      ...post,
      hook: String(p.hook ?? post.hook).trim(),
      caption: String(p.caption ?? post.caption).trim(),
      cta: String(p.cta ?? post.cta).trim(),
      hashtags: Array.isArray(p.hashtags) ? p.hashtags.map(String) : post.hashtags,
    };
    return NextResponse.json({ post: updated, usedAI: true });
  } catch (e) {
    return NextResponse.json({
      post: copyRegen(listing, post),
      usedAI: false,
      detail: String(e).slice(0, 200),
    });
  }
}
