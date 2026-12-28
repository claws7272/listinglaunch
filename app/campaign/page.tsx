"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Header, AtlasOrb } from "@/components/brand";
import { Campaign, Post } from "@/lib/types";
import { getCampaign, getDraft, saveCampaign } from "@/lib/store";
import { CAMPAIGN_EVENT } from "@/lib/voice-tools";
import { downloadICS, openChannel } from "@/lib/share";
import { marketReadout } from "@/lib/market";
import { speak, stopSpeaking, speechSupported } from "@/lib/voice";

const PLATFORM: Record<string, { bg: string; soft: string; label: string }> = {
  Facebook: { bg: "var(--fb)", soft: "rgba(29,78,216,0.08)", label: "Facebook" },
  Instagram: { bg: "var(--ig)", soft: "rgba(196,49,138,0.08)", label: "Instagram" },
  Email: { bg: "var(--email)", soft: "rgba(71,85,105,0.08)", label: "Email" },
};

function postToText(p: Post): string {
  const tags = p.hashtags?.length ? `\n${p.hashtags.join(" ")}` : "";
  return `Day ${p.day} · ${p.date} · ${p.platform}\nHOOK: ${p.hook}\n${p.caption}\nCTA: ${p.cta}${tags}`;
}

export default function CampaignPage() {
  const router = useRouter();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [saved, setSaved] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [showMarket, setShowMarket] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const marketSpoken = useRef(false);

  useEffect(() => {
    const load = (forcedId?: string) => {
      const id = forcedId || new URLSearchParams(window.location.search).get("id");
      const c = id ? getCampaign(id) : getDraft();
      if (!c) {
        router.replace("/plan");
        return;
      }
      setCampaign(c);
      setSaved(!!id);
    };
    load();
    // Atlas (voice call) can build a new campaign while this page is already open.
    const onReady = (e: Event) => load((e as CustomEvent<{ id: string }>).detail?.id);
    window.addEventListener(CAMPAIGN_EVENT, onReady);
    return () => {
      window.removeEventListener(CAMPAIGN_EVENT, onReady);
      stopSpeaking();
    };
  }, [router]);

  const byDay = useMemo(() => {
    const map = new Map<number, Post[]>();
    (campaign?.posts || []).forEach((p) => map.set(p.day, [...(map.get(p.day) || []), p]));
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [campaign]);

  const market = useMemo(() => (campaign ? marketReadout(campaign.listing) : null), [campaign]);

  if (!campaign) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12 text-center text-[var(--muted)]">
          Loading…
        </main>
      </>
    );
  }

  const L = campaign.listing;
  const meta = [
    L.price,
    [L.beds && `${L.beds} bed`, L.baths && `${L.baths} bath`].filter(Boolean).join(", "),
    L.propertyType,
  ].filter(Boolean);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 1600);
  }

  function updatePost(updated: Post) {
    setCampaign((c) => (c ? { ...c, posts: c.posts.map((p) => (p.id === updated.id ? updated : p)) } : c));
    setSaved(false);
  }

  async function editPost(post: Post, instruction: string) {
    setBusyId(post.id);
    try {
      const r = await fetch("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listing: L, post, instruction }),
      });
      const d = await r.json();
      if (d.post) updatePost({ ...post, ...d.post, id: post.id, day: post.day, date: post.date, platform: post.platform });
    } catch {
      flash("Could not update — try again");
    } finally {
      setBusyId(null);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied");
    } catch {
      flash("Copy failed");
    }
  }

  function planText(): string {
    const head = `ListingLaunch campaign\n${L.address || L.area} · ${L.price}\n${L.beds} bed / ${L.baths} bath · ${L.propertyType}\nGoal: ${L.goal} · ${L.days}-day plan\n\n`;
    return head + campaign!.posts.map(postToText).join("\n\n----------------\n\n");
  }

  function download() {
    const blob = new Blob([planText()], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `listinglaunch-${(L.area || L.address || "campaign").replace(/[^a-z0-9]/gi, "-").toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function save() {
    saveCampaign(campaign!);
    setSaved(true);
    flash("Saved");
  }

  function toggleMarket() {
    const next = !showMarket;
    setShowMarket(next);
    if (next && !marketSpoken.current && speechSupported()) {
      marketSpoken.current = true;
      speak(
        "Here's where I tuned this plan. I weight it by the home, the price band, and the best times to post — never by who buyers are.",
        { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) },
      );
    }
  }

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-6">
        {/* Listing header */}
        <div className="rounded-2xl border border-[var(--line)] bg-white p-5 card-shadow">
          <div className="flex items-start gap-3">
            {L.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- listing photo from any host or a data URL
              <img
                src={L.photoUrl}
                alt=""
                className="h-[72px] w-24 shrink-0 rounded-xl border border-[var(--line)] object-cover sm:h-24 sm:w-32"
                onError={(e) => (e.currentTarget.style.display = "none")}
              />
            ) : (
              <AtlasOrb size={44} speaking={speaking} />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--muted)]">Your campaign is ready — saved on this device</p>
              <h1 className="font-display truncate text-2xl font-extrabold text-[var(--ink)]">
                {L.address || L.area || "Your listing"}
              </h1>
              <p className="mt-1 text-[15px] text-[var(--muted)]">{meta.join("  ·  ")}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {L.goal && <Chip>{L.goal}</Chip>}
                <Chip>{L.days}-day plan</Chip>
                <Chip>{campaign.posts.length} posts</Chip>
                {L.channels.map((c) => (
                  <Chip key={c} color={PLATFORM[c]?.bg}>
                    {c}
                  </Chip>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={save}
              className="rounded-xl px-4 py-2 text-sm font-bold text-white transition hover:brightness-110"
              style={{ background: saved ? "#16a34a" : "var(--royal)" }}
            >
              {saved ? "Saved ✓" : "Save campaign"}
            </button>
            <GhostBtn onClick={() => { downloadICS(campaign!); flash("Calendar file ready — open it to add every post date"); }}>
              Add to calendar
            </GhostBtn>
            <GhostBtn onClick={() => copy(planText())}>Copy all</GhostBtn>
            <GhostBtn onClick={download}>Download</GhostBtn>
            <GhostBtn onClick={() => router.push("/plan")}>New campaign</GhostBtn>
          </div>
        </div>

        {/* Market Signals */}
        {market && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-white card-shadow">
            <button
              onClick={toggleMarket}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <span className="flex items-center gap-3">
                <span
                  className="grid h-9 w-9 place-items-center rounded-lg"
                  style={{ background: "rgba(245,183,0,0.15)" }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-4 4" />
                  </svg>
                </span>
                <span>
                  <span className="font-display block text-[15px] font-bold text-[var(--ink)]">
                    Market Signals — where Atlas tuned this
                  </span>
                  <span className="text-xs text-[var(--muted)]">
                    Local pace, price position, demand, and best times to post
                  </span>
                </span>
              </span>
              <span className="text-sm font-semibold text-[var(--royal)]">{showMarket ? "Hide" : "Show"}</span>
            </button>

            {showMarket && (
              <div className="border-t border-[var(--line)] px-5 pb-5 pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {market.signals.map((s) => (
                    <div key={s.label} className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{s.label}</p>
                      <p className="font-display mt-0.5 text-lg font-bold text-[var(--ink)]">{s.value}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{s.detail}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Best times to post</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {market.bestTimes.map((t) => (
                      <span key={t} className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-[var(--ink)] border border-[var(--line)]">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">{market.note}</p>
              </div>
            )}
          </div>
        )}

        {/* The Launch Board — day-spine timeline */}
        <div className="relative mt-6">
          <div
            className="absolute bottom-3 left-[18px] top-2 w-[2px]"
            style={{ background: "linear-gradient(var(--navy), var(--line))" }}
          />
          {byDay.map(([day, posts]) => (
            <div key={day} className="relative pb-7 pl-12">
              <div
                className="font-display absolute left-0 top-0 grid h-9 w-9 place-items-center rounded-full text-[13px] font-extrabold text-white"
                style={{ background: "var(--navy)", boxShadow: "0 0 0 4px var(--paper)" }}
              >
                {day}
              </div>
              <p className="mb-2.5 pt-1.5 text-sm font-semibold text-[var(--muted)]">
                Day {day} <span className="text-[var(--line)]">·</span> {posts[0].date}
              </p>
              <div className="space-y-3">
                {posts.map((p) => {
                  const plat = PLATFORM[p.platform] || PLATFORM.Email;
                  return (
                    <article
                      key={p.id}
                      className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white card-shadow"
                    >
                      <div className="flex items-center justify-between px-4 pt-4">
                        <span
                          className="rounded-full px-2.5 py-1 text-xs font-bold text-white"
                          style={{ background: plat.bg }}
                        >
                          {plat.label}
                        </span>
                        {busyId === p.id && (
                          <span className="flex items-center gap-1 text-xs text-[var(--muted)]">
                            <AtlasOrb size={16} label={false} speaking /> rewriting…
                          </span>
                        )}
                      </div>
                      <div className="px-4 pb-4 pt-2">
                        <p className="font-display text-[17px] font-bold leading-snug text-[var(--ink)]">{p.hook}</p>
                        <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-700">{p.caption}</p>
                        <p className="mt-2.5 text-sm font-bold" style={{ color: "var(--royal)" }}>{p.cta}</p>
                        {p.hashtags?.length > 0 && (
                          <p className="mt-1.5 text-sm text-slate-400">{p.hashtags.join(" ")}</p>
                        )}
                      </div>
                      <div
                        className="flex flex-wrap gap-2 border-t border-[var(--line)] px-4 py-2.5"
                        style={{ background: plat.soft }}
                      >
                        <MiniBtn
                          primary
                          onClick={async () => {
                            const r = await openChannel(p, `${L.address || L.area} · ${L.price}`);
                            flash(
                              r === "mail"
                                ? "Opening your email app with this post"
                                : r === "copied"
                                  ? `Post copied — paste it into ${p.platform}`
                                  : "Could not copy — use Copy, then paste",
                            );
                          }}
                        >
                          {p.platform === "Email" ? "Send email" : `Post to ${p.platform}`}
                        </MiniBtn>
                        <MiniBtn onClick={() => copy(postToText(p))}>Copy</MiniBtn>
                        <MiniBtn
                          disabled={busyId === p.id}
                          onClick={() => editPost(p, "Rewrite this post with a fresh angle. Keep it truthful and Fair-Housing safe.")}
                        >
                          Regenerate
                        </MiniBtn>
                        <MiniBtn
                          disabled={busyId === p.id}
                          onClick={() => {
                            const ins = window.prompt("How should Atlas change this post?", "Make it punchier");
                            if (ins) editPost(p, ins);
                          }}
                        >
                          Edit
                        </MiniBtn>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}

function Chip({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={
        color
          ? { background: color, color: "#fff" }
          : { background: "var(--paper)", color: "var(--muted)", border: "1px solid var(--line)" }
      }
    >
      {children}
    </span>
  );
}

function GhostBtn({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-xl border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--muted)]"
    >
      {children}
    </button>
  );
}

function MiniBtn({
  children,
  onClick,
  disabled,
  primary,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={
        primary
          ? "rounded-lg px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
          : "rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)] border border-[var(--line)] transition hover:border-[var(--muted)] disabled:opacity-50"
      }
      style={primary ? { background: "var(--royal)" } : undefined}
    >
      {children}
    </button>
  );
}
