import { Channel, Listing, Post } from "./types";

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function addDays(base: Date, n: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function features(listing: Listing): string[] {
  return listing.features
    .split(/[,;\n]/)
    .map((f) => f.trim())
    .filter(Boolean);
}

function bedBath(listing: Listing): string {
  const parts: string[] = [];
  if (listing.beds) parts.push(`${listing.beds} bed`);
  if (listing.baths) parts.push(`${listing.baths} bath`);
  return parts.join(", ");
}

function where(listing: Listing): string {
  return listing.area || listing.address || "this neighborhood";
}

type Beat =
  | "announce"
  | "feature"
  | "lifestyle"
  | "openhouse"
  | "proof"
  | "urgency"
  | "recap";

// A sensible launch cadence; we only emit a beat if the channel was chosen.
const CADENCE: { day: number; platform: Channel; beat: Beat }[] = [
  { day: 1, platform: "Facebook", beat: "announce" },
  { day: 1, platform: "Instagram", beat: "announce" },
  { day: 2, platform: "Email", beat: "announce" },
  { day: 3, platform: "Instagram", beat: "feature" },
  { day: 4, platform: "Facebook", beat: "feature" },
  { day: 6, platform: "Instagram", beat: "lifestyle" },
  { day: 7, platform: "Email", beat: "openhouse" },
  { day: 8, platform: "Facebook", beat: "openhouse" },
  { day: 9, platform: "Instagram", beat: "proof" },
  { day: 11, platform: "Facebook", beat: "proof" },
  { day: 12, platform: "Email", beat: "urgency" },
  { day: 14, platform: "Facebook", beat: "recap" },
];

function copyFor(beat: Beat, platform: Channel, listing: Listing): Omit<Post, "id" | "day" | "date" | "platform"> {
  const feats = features(listing);
  const f1 = feats[0] || "a layout that just works";
  const f2 = feats[1] || "a location people ask for";
  const bb = bedBath(listing);
  const loc = where(listing);
  const price = listing.price ? `${listing.price}` : "[add price]";
  const tags = [
    "#" + (loc.replace(/[^a-zA-Z0-9]/g, "") || "ForSale"),
    "#realestate",
    "#justlisted",
    "#phillyrealestate",
  ];

  switch (beat) {
    case "announce":
      if (platform === "Email")
        return {
          hook: `New on the market in ${loc}${price !== "[add price]" ? ` — ${price}` : ""}`,
          caption: `Just listed: a ${bb || "home"} in ${loc}. Highlights: ${f1}${feats[1] ? `, ${f2}` : ""}. I'm sharing it with my list first before it hits the weekend traffic. Reply and I'll send the full details and photos.`,
          cta: "Reply for the full details",
          hashtags: [],
        };
      return {
        hook:
          platform === "Instagram"
            ? `This one won't sit long 👀 ${loc}`
            : `New listing alert in ${loc} — here's the first look`,
        caption: `${bb ? bb + " " : ""}${listing.propertyType || "home"} in ${loc}, listed at ${price}. What stands out: ${f1}. ${listing.buyer ? `A great fit if you're ${listing.buyer}.` : ""} DM me "INFO" and I'll send everything.`,
        cta: 'DM "INFO" for the full details',
        hashtags: tags,
      };
    case "feature":
      return {
        hook:
          platform === "Instagram"
            ? `The part everyone stops on: ${f1}`
            : `Let's talk about ${f1}`,
        caption: `In ${loc}, ${f1.toLowerCase()} is the kind of thing you feel the second you walk in. Pair that with ${f2.toLowerCase()} and you've got a home that actually fits daily life. Listed at ${price}. Want the walkthrough?`,
        cta: "Comment or DM for a private tour",
        hashtags: platform === "Email" ? [] : tags,
      };
    case "lifestyle":
      return {
        hook: `Picture a normal Tuesday here in ${loc}`,
        caption: `Morning coffee, an easy commute, and ${f1.toLowerCase()} waiting when you get home. This ${listing.propertyType || "home"} is about the life around it, not just the square footage. ${price !== "[add price]" ? `Listed at ${price}.` : ""}`,
        cta: "Save this if it's the kind of home you're after",
        hashtags: platform === "Email" ? [] : tags,
      };
    case "openhouse":
      if (platform === "Email")
        return {
          hook: `Come see ${loc} this weekend`,
          caption: `I'm opening the doors at the ${loc} listing this weekend. ${bb ? bb + ", " : ""}${f1.toLowerCase()}, listed at ${price}. Reply for the time and I'll hold a slot for you. [add open house date/time]`,
          cta: "Reply to reserve a time",
          hashtags: [],
        };
      return {
        hook: `Open house this weekend 🏡 ${loc}`,
        caption: `Your chance to walk through the ${loc} ${listing.propertyType || "home"} in person — ${f1.toLowerCase()} and ${f2.toLowerCase()}. [add open house date/time]. Bring your questions (and your lender's number).`,
        cta: "DM me and I'll text you the details",
        hashtags: tags,
      };
    case "proof":
      return {
        hook:
          platform === "Instagram"
            ? `Why ${loc} keeps selling`
            : `A quick note on value in ${loc}`,
        caption: `Homes with ${f1.toLowerCase()} in ${loc} don't tend to linger. This one's priced to move at ${price}. If you've been watching the area, this is the one to see before you decide. [add a real stat you can back up]`,
        cta: "Ask me what it's really worth to you",
        hashtags: platform === "Email" ? [] : tags,
      };
    case "urgency":
      return {
        hook: `Last call before the weekend — ${loc}`,
        caption: `The ${loc} listing has been getting real attention this week. If it's on your list, now's the time to see it. ${price !== "[add price]" ? `Still at ${price}.` : ""} Reply and I'll get you in before it's gone.`,
        cta: "Reply to book your showing",
        hashtags: [],
      };
    case "recap":
      return {
        hook: `Still available in ${loc} — here's the recap`,
        caption: `${bb ? bb + " " : ""}${listing.propertyType || "home"} in ${loc}, ${f1.toLowerCase()}, ${f2.toLowerCase()}, listed at ${price}. If you or someone you know has been looking in the area, send them my way — I'll take great care of them.`,
        cta: "Share with someone who's looking",
        hashtags: tags,
      };
  }
}

// Deterministic, no-AI campaign builder (fallback + instant preview).
export function generateTemplateCampaign(listing: Listing): Post[] {
  const base = new Date();
  const maxDay = Math.max(1, listing.days || 14);
  const chosen = new Set(listing.channels);
  const posts: Post[] = [];
  for (const b of CADENCE) {
    if (b.day > maxDay) continue;
    if (!chosen.has(b.platform)) continue;
    const body = copyFor(b.beat, b.platform, listing);
    posts.push({
      id: uid(),
      day: b.day,
      date: addDays(base, b.day - 1),
      platform: b.platform,
      ...body,
    });
  }
  // Guarantee at least a few posts even for a very short window / single channel.
  if (posts.length < 3) {
    const only = listing.channels[0] || "Facebook";
    const beats: Beat[] = ["announce", "feature", "openhouse", "recap"];
    beats.forEach((beat, i) => {
      if (posts.length >= 4) return;
      const body = copyFor(beat, only, listing);
      posts.push({ id: uid(), day: i + 1, date: addDays(base, i), platform: only, ...body });
    });
  }
  return posts.sort((a, b) => a.day - b.day);
}

export function newPostId(): string {
  return uid();
}

export function dateForDay(day: number): string {
  return addDays(new Date(), Math.max(0, day - 1));
}
