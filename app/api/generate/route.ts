import { NextResponse } from "next/server";
import { Listing, Post } from "@/lib/types";
import { ATLAS_SYSTEM, COPY_FRAMEWORK } from "@/lib/atlas";
import { callLLM, extractJSON, hasLLM } from "@/lib/llm";
import { generateTemplateCampaign, newPostId, dateForDay } from "@/lib/generator";

export const maxDuration = 60;

function normalize(listing: Listing): Listing {
  return {
    ...listing,
    days: Math.max(1, Number(listing.days) || 14),
    channels: listing.channels?.length ? listing.channels : ["Facebook", "Instagram", "Email"],
  };
}

export async function POST(req: Request) {
  let listing: Listing;
  try {
    const body = await req.json();
    listing = normalize(body.listing as Listing);
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  // No key: deterministic template campaign (app still fully works).
  if (!hasLLM()) {
    return NextResponse.json({ posts: generateTemplateCampaign(listing), usedAI: false });
  }

  const prompt = `Plan a ${listing.days}-day marketing campaign for this NEW real-estate listing.

LISTING
- Address/area: ${listing.address || listing.area || "[add location]"}
- List price: ${listing.price || "[add price]"}
- Beds/baths: ${listing.beds || "?"} bed / ${listing.baths || "?"} bath
- Property type: ${listing.propertyType || "home"}
- Standout features: ${listing.features || "[add features]"}
- Likely buyer: ${listing.buyer || "general"}
- Goal: ${listing.goal || "just listed"}
- Channels to use: ${listing.channels.join(", ")}

${COPY_FRAMEWORK}

Write 8 to 12 posts spread across the ${listing.days} days and across ONLY the chosen channels. Vary the angle (announce, feature spotlight, lifestyle, open house, value, urgency, recap). Keep every post truthful to the details above; if a detail is missing use a clearly bracketed placeholder like [add open house date]. Keep it Fair-Housing safe.

Respond with ONLY a JSON array, no prose, each item exactly:
{"day": <integer 1-${listing.days}>, "platform": "Facebook"|"Instagram"|"Email", "hook": "...", "caption": "...", "cta": "...", "hashtags": ["#..."]}`;

  try {
    const text = await callLLM({
      system: ATLAS_SYSTEM,
      messages: [{ role: "user", content: prompt }],
      maxTokens: 3500,
      temperature: 0.8,
    });
    const raw = extractJSON<Array<Record<string, unknown>>>(text);
    const posts: Post[] = (Array.isArray(raw) ? raw : []).map((p) => {
      const day = Math.max(1, Math.min(listing.days, Number(p.day) || 1));
      const platform = ["Facebook", "Instagram", "Email"].includes(String(p.platform))
        ? (p.platform as Post["platform"])
        : "Facebook";
      return {
        id: newPostId(),
        day,
        date: dateForDay(day),
        platform,
        hook: String(p.hook ?? "").trim(),
        caption: String(p.caption ?? "").trim(),
        cta: String(p.cta ?? "").trim(),
        hashtags: Array.isArray(p.hashtags) ? p.hashtags.map(String) : [],
      };
    }).filter((p) => p.hook || p.caption);

    if (!posts.length) throw new Error("empty");
    posts.sort((a, b) => a.day - b.day);
    return NextResponse.json({ posts, usedAI: true });
  } catch (e) {
    // Any AI hiccup: fall back to the template so the user never sees a dead end.
    return NextResponse.json({
      posts: generateTemplateCampaign(listing),
      usedAI: false,
      note: "AI unavailable, used built-in planner",
      detail: String(e).slice(0, 200),
    });
  }
}
