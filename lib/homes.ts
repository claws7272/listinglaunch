import type { Campaign, Listing } from "./types";

/**
 * The homes that live in the hero city.
 * Seeds are Carlos's own Bright MLS listings (Philadelphia House.Com) with the facts
 * as published; photos are served same-origin through /api/photo (largest variant Zillow
 * serves). Coordinates: Zillow for the MLS listings, US Census geocoder for Lancaster Ave. Saved campaigns are added at runtime so an agent's own listings
 * show up with the photo they attached (or Street View when a key is configured).
 * Facts only — Atlas never invents more.
 */
export type HomeKind = "row" | "single" | "mixed";

export interface SeedHome {
  id: string;
  address: string;
  area: string;
  price: string;
  beds: string;
  baths: string;
  propertyType: string;
  kind: HomeKind;
  meta: string; // short line for labels, e.g. "3 bed · 2.5 bath · Row home"
  photos: string[]; // same-origin URLs; first one is the hero card
  sourceNote?: string; // where the photos come from (shown nowhere, kept for honesty)
  lat?: number; // where the home sits in the real 3D city (camera + pin); omit if unknown
  lng?: number;
}

/** Server-side allowlist of listing photos → /api/photo?id=<key> */
export const PHOTO_SOURCES: Record<string, string> = {
  "plymouth-1": "https://photos.zillowstatic.com/fp/76559e7f82ed528c0830e15b88cc936b-o_a.jpg",
  "plymouth-2": "https://photos.zillowstatic.com/fp/c1f05225de17941a85201e6306de2331-o_a.jpg",
  "plymouth-3": "https://photos.zillowstatic.com/fp/3d99d9244bca421faa7eb74aeaf51887-o_a.jpg",
  "plymouth-4": "https://photos.zillowstatic.com/fp/3aadd6ced8ad8200862d6f929cac6c42-o_a.jpg",
  "plymouth-5": "https://photos.zillowstatic.com/fp/576f0af17f0093627abae6e486a52307-o_a.jpg",
  "plymouth-6": "https://photos.zillowstatic.com/fp/a5002b48677fcf6c872e1a776d568ffd-o_a.jpg",
  "mohican-1": "https://photos.zillowstatic.com/fp/013038abd4ad37d60bfaed478988d77e-o_a.jpg",
  "mohican-2": "https://photos.zillowstatic.com/fp/0bc75425481ca89336357341622e7500-o_a.jpg",
  "mohican-3": "https://photos.zillowstatic.com/fp/cbcbe013ad772da7bdebbf12a7cf11b7-o_a.jpg",
  "mohican-4": "https://photos.zillowstatic.com/fp/2739f07e7ce4982d39e26f9cc49969b7-o_a.jpg",
  "mohican-5": "https://photos.zillowstatic.com/fp/b541af06bc12c39641d8be0ae5395892-o_a.jpg",
  "mohican-6": "https://photos.zillowstatic.com/fp/232d1dd6160f17c889f0a9ff81e24ee1-o_a.jpg",
};

const p = (id: string) => `/api/photo?id=${id}`;

/** Street View (or a graceful 404 → placeholder) for any address, when GOOGLE_MAPS_API_KEY is set on the server. */
export const streetViewUrl = (address: string, area?: string) =>
  `/api/photo?address=${encodeURIComponent([address, area].filter(Boolean).join(", "))}`;

export const SEED_HOMES: SeedHome[] = [
  {
    id: "plymouth",
    address: "1910 Plymouth St",
    area: "West Oak Lane, Philadelphia",
    price: "$270,000",
    beds: "3",
    baths: "2.5",
    propertyType: "Row home",
    kind: "row",
    meta: "3 bed · 2.5 bath · Row home · West Oak Lane",
    photos: [p("plymouth-1"), p("plymouth-2"), p("plymouth-3"), p("plymouth-4"), p("plymouth-5"), p("plymouth-6")],
    sourceNote: "Bright MLS PAPH2696084 · listed by Carlos Laws, Philadelphia House.Com",
    lat: 40.06431,
    lng: -75.14798,
  },
  {
    id: "mohican",
    address: "1840 Mohican St",
    area: "East Germantown, Philadelphia",
    price: "$225,000",
    beds: "3",
    baths: "2",
    propertyType: "Row home",
    kind: "row",
    meta: "3 bed · 2 bath · Row home · East Germantown",
    photos: [p("mohican-1"), p("mohican-2"), p("mohican-3"), p("mohican-4"), p("mohican-5"), p("mohican-6")],
    sourceNote: "Bright MLS PAPH2696080 · listed by Carlos Laws, Philadelphia House.Com",
    lat: 40.064445,
    lng: -75.158455,
  },
  {
    id: "w6th",
    address: "2100 W 6th St",
    area: "Chester, PA",
    price: "$155,000",
    beds: "",
    baths: "",
    propertyType: "Single",
    kind: "single",
    meta: "Single · Chester, PA",
    photos: [streetViewUrl("2100 W 6th St", "Chester, PA 19013")],
    lat: 39.83842,
    lng: -75.38604,
  },
  {
    id: "lancaster",
    address: "4317 Lancaster Ave",
    area: "Philadelphia",
    price: "$320,000",
    beds: "",
    baths: "",
    propertyType: "Mixed-use",
    kind: "mixed",
    meta: "Mixed-use · Philadelphia",
    photos: [streetViewUrl("4317 Lancaster Ave", "Philadelphia, PA 19104")],
    lat: 39.96814,
    lng: -75.21027,
  },
];

export function seedToListing(h: SeedHome): Partial<Listing> {
  return {
    address: h.address,
    area: h.area,
    price: h.price,
    beds: h.beds,
    baths: h.baths,
    propertyType: h.propertyType,
    photoUrl: h.photos[0],
  };
}

function guessKind(propertyType: string): HomeKind {
  const t = propertyType.toLowerCase();
  if (/mixed|commercial|multi|duplex|triplex/.test(t)) return "mixed";
  if (/row|town|attached|twin/.test(t)) return "row";
  return "single";
}

/** The agent's own saved campaigns become homes in the world (newest first, deduped by address). */
export function homesFromCampaigns(campaigns: Campaign[]): SeedHome[] {
  const seen = new Set(SEED_HOMES.map((h) => h.address.toLowerCase().trim()));
  const out: SeedHome[] = [];
  for (const c of campaigns) {
    const l = c.listing;
    const key = l.address.toLowerCase().trim();
    if (!l.address || seen.has(key)) continue;
    seen.add(key);
    const bb = l.beds && l.baths ? `${l.beds} bed · ${l.baths} bath` : l.beds ? `${l.beds} bed` : "";
    out.push({
      id: `c-${c.id}`,
      address: l.address,
      area: l.area,
      price: l.price,
      beds: l.beds,
      baths: l.baths,
      propertyType: l.propertyType,
      kind: guessKind(l.propertyType),
      meta: [bb, l.propertyType, l.area].filter(Boolean).join(" · "),
      photos: [l.photoUrl || streetViewUrl(l.address, l.area)],
    });
  }
  return out;
}
