import { Listing, Post } from "./types";

// No-AI "regenerate" — gives a visibly different take so the button still does
// something useful without a key. Cycles through alternate hook/CTA angles.
const ALT_HOOKS = [
  (loc: string) => `Serious buyers are already asking about ${loc}`,
  (loc: string) => `If ${loc} is on your list, read this`,
  (loc: string) => `Here's what makes this ${loc} home different`,
  (loc: string) => `New look at the ${loc} listing`,
  (loc: string) => `Three reasons people are booking this ${loc} home`,
];
const ALT_CTAS = [
  "DM me and I'll send the full details",
  "Comment INFO and I'll reach out",
  "Reply and I'll hold you a showing",
  "Share with someone who's looking",
  "Ask me what it's worth to you",
];

export function copyRegen(listing: Listing, post: Post): Post {
  const loc = listing.area || listing.address || "the area";
  const i = Math.floor(Math.random() * ALT_HOOKS.length);
  const j = Math.floor(Math.random() * ALT_CTAS.length);
  const feat = (listing.features.split(/[,;\n]/)[0] || "the layout").trim();
  return {
    ...post,
    hook: ALT_HOOKS[i](loc),
    caption: `${listing.beds ? listing.beds + " bed " : ""}${listing.propertyType || "home"} in ${loc} — ${feat.toLowerCase()}, listed at ${listing.price || "[add price]"}. ${post.platform === "Email" ? "Reply for photos and the full breakdown." : "Save this and send me a message when you're ready to see it."}`,
    cta: ALT_CTAS[j],
  };
}
