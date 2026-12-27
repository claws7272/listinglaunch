"use client";
import { Campaign, Listing } from "./types";

const KEY = "listinglaunch.campaigns.v1";
const DRAFT = "listinglaunch.draft.v1";

function read(): Campaign[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

function write(list: Campaign[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function listCampaigns(): Campaign[] {
  return read().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getCampaign(id: string): Campaign | undefined {
  return read().find((c) => c.id === id);
}

export function saveCampaign(c: Campaign) {
  const list = read().filter((x) => x.id !== c.id);
  list.push(c);
  write(list);
}

export function deleteCampaign(id: string) {
  write(read().filter((c) => c.id !== id));
}

// Draft handoff between the plan page and the campaign page.
export function setDraft(c: Campaign) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(DRAFT, JSON.stringify(c));
}
export function getDraft(): Campaign | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const s = sessionStorage.getItem(DRAFT);
    return s ? (JSON.parse(s) as Campaign) : undefined;
  } catch {
    return undefined;
  }
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// Pre-fill handoff from the hero world (tap a home) into the planner.
const PREFILL = "listinglaunch.prefill.v1";
export function setPrefill(p: Partial<Listing>) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(PREFILL, JSON.stringify(p));
}
export function takePrefill(): Partial<Listing> | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const s = sessionStorage.getItem(PREFILL);
    if (!s) return undefined;
    sessionStorage.removeItem(PREFILL);
    return JSON.parse(s) as Partial<Listing>;
  } catch {
    return undefined;
  }
}
