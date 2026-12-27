export type Channel = "Facebook" | "Instagram" | "Email";

export const ALL_CHANNELS: Channel[] = ["Facebook", "Instagram", "Email"];

export interface Listing {
  address: string;
  area: string;
  price: string;
  beds: string;
  baths: string;
  propertyType: string;
  features: string; // comma-separated standout features
  buyer: string; // likely buyer, e.g. "first-time buyer", "downsizer"
  goal: string; // "just listed" | "open house" | "price drop" | free text
  days: number; // campaign length in days
  channels: Channel[];
  photoUrl?: string; // optional listing photo (URL or data URL) shown in the hero world and campaign
}

export interface Post {
  id: string;
  day: number; // 1-based day within the campaign
  date: string; // ISO date (yyyy-mm-dd)
  platform: Channel;
  hook: string;
  caption: string;
  cta: string;
  hashtags: string[];
}

export interface Campaign {
  id: string;
  createdAt: string;
  listing: Listing;
  posts: Post[];
  marketFacts?: MarketFact[];
}

export interface MarketFact {
  label: string;
  value: string;
  source: string;
}

export const EMPTY_LISTING: Listing = {
  address: "",
  area: "",
  price: "",
  beds: "",
  baths: "",
  propertyType: "",
  features: "",
  buyer: "",
  goal: "",
  days: 14,
  channels: ["Facebook", "Instagram", "Email"],
};
