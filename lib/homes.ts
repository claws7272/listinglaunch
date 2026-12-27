import type { Listing } from "./types";

// Carlos's real listings — the "live homes" in the hero world and the seed for
// a pre-filled planner when a judge taps one. Facts only; Atlas never invents more.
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
  meta: string; // short line for labels, e.g. "3 bed · 1 bath · Row home"
}

export const SEED_HOMES: SeedHome[] = [
  {
    id: "plymouth",
    address: "1910 Plymouth St",
    area: "E. Mount Airy, Philadelphia",
    price: "$265,000",
    beds: "3",
    baths: "1",
    propertyType: "Row home",
    kind: "row",
    meta: "3 bed · 1 bath · Row home · E. Mount Airy",
  },
  {
    id: "mohican",
    address: "1840 Mohican St",
    area: "Philadelphia",
    price: "$189,900",
    beds: "3",
    baths: "1",
    propertyType: "Row home",
    kind: "row",
    meta: "3 bed · 1 bath · Row home · Philadelphia",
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
  };
}
