"use client";
/**
 * The bridge between Atlas's live voice call (ElevenLabs widget) and the app.
 *
 * The agent has ONE client tool, `create_campaign`, which it calls once it has gathered
 * the listing details. The widget hands the call to the browser (see components/atlas.tsx),
 * this module builds the campaign exactly the way the typed intake on /plan does
 * (same /api/generate route, same planner, same no-AI fallback), saves it, and opens it.
 * The string we return is spoken back to the agent so she can confirm what she built.
 */
import { ALL_CHANNELS, Campaign, Channel, EMPTY_LISTING, Listing } from "./types";
import { newId, saveCampaign, setDraft } from "./store";
import { SEED_HOMES } from "./homes";

export const CAMPAIGN_EVENT = "ll:campaign-ready"; // window event, detail: { id }

function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

function channelsFrom(v: unknown): Channel[] {
  if (Array.isArray(v)) {
    const ok = v.map(String).filter((c) => ALL_CHANNELS.includes(c as Channel)) as Channel[];
    if (ok.length) return ok;
  }
  const s = str(v).toLowerCase();
  if (!s || s.includes("all") || s.includes("everything")) return [...ALL_CHANNELS];
  const out: Channel[] = [];
  if (s.includes("face") || s.includes("fb")) out.push("Facebook");
  if (s.includes("insta") || s.includes("ig")) out.push("Instagram");
  if (s.includes("email") || s.includes("mail")) out.push("Email");
  return out.length ? out : [...ALL_CHANNELS];
}

/** Turn whatever the agent sent into a Listing. Lenient: the LLM may send numbers or odd keys. */
export function listingFromVoice(p: Record<string, unknown>): Listing {
  const address = str(p.address);
  const daysNum = parseInt(str(p.days), 10);
  // If she's describing one of the homes already in the hero world, reuse its photo.
  const seed = SEED_HOMES.find((h) => address && address.toLowerCase().includes(h.address.toLowerCase().split(" ")[0] + " " + h.address.toLowerCase().split(" ")[1]));
  return {
    ...EMPTY_LISTING,
    address,
    area: str(p.area) || address,
    price: str(p.price),
    beds: str(p.beds),
    baths: str(p.baths),
    propertyType: str(p.propertyType) || str(p.type),
    features: str(p.features),
    buyer: str(p.buyer),
    goal: str(p.goal) || "just listed",
    days: Number.isFinite(daysNum) && daysNum > 0 ? Math.min(60, daysNum) : 14,
    channels: channelsFrom(p.channels),
    photoUrl: seed?.photos[0],
  };
}

/** Build, save and open the campaign. Returns the sentence Atlas speaks back. */
export async function createCampaignFromVoice(
  params: Record<string, unknown>,
  navigate: (href: string) => void,
): Promise<string> {
  const listing = listingFromVoice(params);
  const r = await fetch("/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ listing }),
  });
  if (!r.ok) throw new Error(`generate failed: ${r.status}`);
  const d = await r.json();
  const campaign: Campaign = {
    id: newId(),
    createdAt: new Date().toISOString(),
    listing,
    posts: d.posts || [],
  };
  if (!campaign.posts.length) throw new Error("no posts generated");
  saveCampaign(campaign); // it's real: it lands in the agent's saved campaigns, not just a draft
  setDraft(campaign);
  navigate(`/campaign?id=${campaign.id}`);
  window.dispatchEvent(new CustomEvent(CAMPAIGN_EVENT, { detail: { id: campaign.id } }));
  const where = listing.address || listing.area || "the listing";
  return `Done. The campaign for ${where} is on the agent's screen and saved: ${campaign.posts.length} posts over ${listing.days} days across ${listing.channels.join(", ")}. It starts today and every post has a date, a hook, a caption and a call to action. Ask if they want any post changed.`;
}
