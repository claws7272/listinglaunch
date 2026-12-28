"use client";
/**
 * Getting the plan OUT of the app. ListingLaunch plans and writes the campaign; the
 * agent posts from their own accounts (no social logins are stored here). These helpers
 * make that one tap: the post text is copied and the right app/site opens, the email
 * posts open in the agent's mail client ready to send, and the whole dated schedule can
 * be dropped into Google/Apple/Outlook calendar as reminders that carry the post text.
 */
import type { Campaign, Post } from "./types";

export function postBody(p: Post): string {
  const tags = p.hashtags?.length ? `\n\n${p.hashtags.join(" ")}` : "";
  return `${p.hook}\n\n${p.caption}\n\n${p.cta}${tags}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Where a post goes when the agent taps "Post": copy the text, open the channel. */
export async function openChannel(p: Post, listingLabel: string): Promise<"copied" | "mail" | "failed"> {
  if (p.platform === "Email") {
    const subject = encodeURIComponent(p.hook);
    const body = encodeURIComponent(`${p.caption}\n\n${p.cta}\n\n${listingLabel}`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    return "mail";
  }
  const ok = await copyText(postBody(p));
  const url =
    p.platform === "Facebook"
      ? "https://www.facebook.com/"
      : "https://www.instagram.com/";
  window.open(url, "_blank", "noopener");
  return ok ? "copied" : "failed";
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/** One all-day event per post, so the schedule lives in the agent's calendar with the copy attached. */
export function campaignToICS(c: Campaign): string {
  const L = c.listing;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ListingLaunch//Campaign//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${icsEscape(`Launch: ${L.address || L.area}`)}`,
  ];
  for (const p of c.posts) {
    const d = p.date.replace(/-/g, "");
    const next = new Date(p.date + "T12:00:00Z");
    next.setUTCDate(next.getUTCDate() + 1);
    const dEnd = next.toISOString().slice(0, 10).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${c.id}-${p.id}@listinglaunch`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${dEnd}`,
      `SUMMARY:${icsEscape(`${p.platform}: ${p.hook}`)}`,
      `DESCRIPTION:${icsEscape(postBody(p))}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function downloadICS(c: Campaign) {
  const blob = new Blob([campaignToICS(c)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `listinglaunch-${(c.listing.area || c.listing.address || "campaign").replace(/[^a-z0-9]/gi, "-").toLowerCase()}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
