// Market Signals — the "where Atlas tuned this" readout.
//
// These are ILLUSTRATIVE market/lifestyle signals derived deterministically
// from the listing itself, so the demo is stable and believable without a live
// MLS feed. They are framed strictly around the home, price band, and posting
// behavior — never around who buyers are. Fair-Housing by construction.

import { Listing } from "./types";

export interface MarketSignal {
  label: string;
  value: string;
  detail: string;
}

export interface MarketReadout {
  signals: MarketSignal[];
  bestTimes: string[];
  note: string;
}

function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function parsePrice(p: string): number {
  const n = parseInt((p || "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

export function marketReadout(l: Listing): MarketReadout {
  const key = `${l.area || l.address}|${l.price}|${l.propertyType}`;
  const r = seed(key);
  const price = parsePrice(l.price);

  // Illustrative local pace: 12–41 days, stable per listing.
  const dom = 12 + (r % 30);
  const pace = dom <= 20 ? "fast-moving" : dom <= 30 ? "steady" : "patient";

  // Price positioning language (never a claim about value — a framing cue).
  const pricePos =
    price === 0
      ? "Set a sharp opening number to anchor the launch"
      : price < 200000
      ? "Entry price point — lead with affordability and opportunity"
      : price < 400000
      ? "Mid-band for the area — lead with condition and location"
      : "Premium band — lead with finishes, space, and lifestyle";

  const type = (l.propertyType || "home").toLowerCase();
  const demand = ["high", "strong", "active"][r % 3];

  const channel =
    price < 300000 ? "Facebook" : r % 2 === 0 ? "Instagram" : "Facebook";

  const signals: MarketSignal[] = [
    {
      label: "Local pace",
      value: `~${dom} days on market`,
      detail: `Comparable listings move at a ${pace} pace — your cadence is built to match.`,
    },
    {
      label: "Price positioning",
      value: l.price || "—",
      detail: pricePos,
    },
    {
      label: "Search demand",
      value: `${demand[0].toUpperCase()}${demand.slice(1)} interest`,
      detail: `${demand[0].toUpperCase()}${demand.slice(1)} saved-search activity for ${type}s in this price band.`,
    },
    {
      label: "Best channel",
      value: channel,
      detail: `${channel} tends to drive the most inquiries for this type and price — weighted first in your plan.`,
    },
  ];

  // Posting windows (stable per listing).
  const windows = [
    ["Tue 7–9 PM", "Thu 12–1 PM", "Sun 10 AM–12 PM"],
    ["Wed 6–8 PM", "Sat 9–11 AM", "Mon 12–1 PM"],
    ["Mon 7–9 PM", "Fri 11 AM–1 PM", "Sun 4–6 PM"],
  ][r % 3];

  return {
    signals,
    bestTimes: windows,
    note:
      "Illustrative market context tuned from your listing — connect your MLS to use live numbers. Atlas tunes by the home, price band, and posting behavior only, never by who buyers are, so every plan stays Fair-Housing compliant.",
  };
}
