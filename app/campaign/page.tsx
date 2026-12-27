"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Header, AtlasAvatar } from "@/components/brand";
import { Campaign, Post } from "@/lib/types";
import { getCampaign, getDraft, saveCampaign } from "@/lib/store";

const PLATFORM_STYLE: Record<string, { bg: string; label: string }> = {
  Facebook: { bg: "#1d4ed8", label: "Facebook" },
  Instagram: { bg: "#c13584", label: "Instagram" },
  Email: { bg: "#334155", label: "Email" },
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

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    const c = id ? getCampaign(id) : getDraft();
    if (!c) {
      router.replace("/plan");
      return;
    }
    setCampaign(c);
    if (id) setSaved(true);
  }, [router]);

  const byDay = useMemo(() => {
    const map = new Map<number, Post[]>();
    (campaign?.posts || []).forEach((p) => {
      map.set(p.day, [...(map.get(p.day) || []), p]);
    });
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [campaign]);

  if (!campaign) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-center text-slate-500">
          Loading…
        </main>
      </>
    );
  }

  const L = campaign.listing;

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 1600);
  }

  function updatePost(updated: Post) {
    setCampaign((c) =>
      c ? { ...c, posts: c.posts.map((p) => (p.id === updated.id ? updated : p)) } : c,
    );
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

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-start gap-3">
            <AtlasAvatar size={40} />
            <div className="min-w-0">
              <p className="text-sm text-slate-500">Here's your campaign 🎉</p>
              <h1 className="truncate text-xl font-extrabold text-slate-900">{L.address || L.area || "Your listing"}</h1>
              <p className="mt-0.5 text-sm text-slate-600">
                {[L.price, [L.beds && `${L.beds} bed`, L.baths && `${L.baths} bath`].filter(Boolean).join(", "), L.propertyType]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {L.goal ? `${L.goal} · ` : ""}{L.days}-day plan · {L.channels.join(", ")} · {campaign.posts.length} posts
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={save} className="rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: saved ? "#16a34a" : "var(--brand-blue)" }}>
              {saved ? "Saved ✓" : "Save campaign"}
            </button>
            <button onClick={() => copy(planText())} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Copy all</button>
            <button onClick={download} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Download</button>
            <button onClick={() => router.push("/plan")} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">New campaign</button>
          </div>
        </div>

        <div className="mt-5 space-y-6">
          {byDay.map(([day, posts]) => (
            <div key={day}>
              <div className="mb-2 flex items-center gap-2">
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">Day {day}</span>
                <span className="text-xs text-slate-500">{posts[0].date}</span>
              </div>
              <div className="space-y-3">
                {posts.map((p) => (
                  <article key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: PLATFORM_STYLE[p.platform]?.bg || "#334155" }}>
                        {PLATFORM_STYLE[p.platform]?.label || p.platform}
                      </span>
                      {busyId === p.id && <span className="text-xs text-slate-400">updating…</span>}
                    </div>
                    <p className="font-bold text-slate-900">{p.hook}</p>
                    <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-700">{p.caption}</p>
                    <p className="mt-2 text-sm font-semibold" style={{ color: "var(--brand-blue)" }}>→ {p.cta}</p>
                    {p.hashtags?.length > 0 && (
                      <p className="mt-1.5 text-sm text-slate-400">{p.hashtags.join(" ")}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button onClick={() => copy(postToText(p))} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600">Copy</button>
                      <button
                        onClick={() => editPost(p, "Rewrite this post with a fresh angle. Keep it truthful and Fair-Housing safe.")}
                        disabled={busyId === p.id}
                        className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 disabled:opacity-50"
                      >
                        Regenerate
                      </button>
                      <button
                        onClick={() => {
                          const ins = window.prompt("How should Atlas change this post?", "Make it punchier");
                          if (ins) editPost(p, ins);
                        }}
                        disabled={busyId === p.id}
                        className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 disabled:opacity-50"
                      >
                        Edit
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}
