"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Header, AtlasAvatar } from "@/components/brand";
import { ALL_CHANNELS, Channel, EMPTY_LISTING, Listing } from "@/lib/types";
import { INTAKE_FIELDS } from "@/lib/atlas";
import { setDraft, newId } from "@/lib/store";

type Msg = { role: "atlas" | "user"; text: string };

function parseChannels(v: unknown): Channel[] {
  if (Array.isArray(v)) {
    const ok = v.map(String).filter((c) => ALL_CHANNELS.includes(c as Channel)) as Channel[];
    if (ok.length) return ok;
  }
  const s = String(v ?? "").toLowerCase();
  if (!s || s.includes("all") || s.includes("everything")) return [...ALL_CHANNELS];
  const out: Channel[] = [];
  if (s.includes("face") || s.includes("fb")) out.push("Facebook");
  if (s.includes("insta") || s.includes("ig")) out.push("Instagram");
  if (s.includes("email") || s.includes("mail")) out.push("Email");
  return out.length ? out : [...ALL_CHANNELS];
}

function coerceListing(c: Record<string, unknown>): Listing {
  const g = (k: string) => (c[k] == null ? "" : String(c[k]).trim());
  let beds = g("beds");
  let baths = g("baths");
  if ((!beds || !baths) && c.bedsbaths) {
    const m = String(c.bedsbaths).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/);
    if (m) {
      beds = beds || m[1];
      baths = baths || m[2];
    } else {
      const n = String(c.bedsbaths).match(/\d+(?:\.\d+)?/);
      if (n) beds = beds || n[0];
    }
  }
  const daysNum = parseInt(String(c.days ?? ""), 10);
  return {
    ...EMPTY_LISTING,
    address: g("address"),
    area: g("area") || g("address"),
    price: g("price"),
    beds,
    baths,
    propertyType: g("propertyType") || g("type"),
    features: g("features"),
    buyer: g("buyer"),
    goal: g("goal"),
    days: Number.isFinite(daysNum) && daysNum > 0 ? daysNum : 14,
    channels: parseChannels(c.channels),
  };
}

export default function PlanPage() {
  const router = useRouter();
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"chat" | "form">("chat");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [collected, setCollected] = useState<Record<string, unknown>>({});
  const [scriptIdx, setScriptIdx] = useState(0);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [building, setBuilding] = useState(false);
  const [form, setForm] = useState<Listing>(EMPTY_LISTING);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setAiReady(Boolean(d.ai)))
      .catch(() => setAiReady(false));
    setMessages([
      {
        role: "atlas",
        text:
          "Hi, I'm Atlas 👋 I'll turn your new listing into a ready-to-post campaign. First up — what's the property address? (Or just the neighborhood, if you'd rather.)",
      },
    ]);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  async function build(c: Record<string, unknown>) {
    setBuilding(true);
    const listing = coerceListing(c);
    try {
      const r = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listing }),
      });
      const d = await r.json();
      const campaign = {
        id: newId(),
        createdAt: new Date().toISOString(),
        listing,
        posts: d.posts || [],
      };
      setDraft(campaign);
      router.push("/campaign");
    } catch {
      setBuilding(false);
      setMessages((m) => [
        ...m,
        { role: "atlas", text: "Something hiccuped building the plan. Try once more?" },
      ]);
    }
  }

  async function sendChatAI(userText: string) {
    const next = [...messages, { role: "user" as const, text: userText }];
    setMessages(next);
    setThinking(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role === "atlas" ? "assistant" : "user", content: m.text })),
          collected,
        }),
      });
      const d = await r.json();
      setThinking(false);
      setCollected(d.collected || collected);
      setMessages((m) => [...m, { role: "atlas", text: d.reply || "Tell me a bit more." }]);
      if (d.done) build(d.collected || collected);
    } catch {
      setThinking(false);
      setMessages((m) => [...m, { role: "atlas", text: "Say that once more for me?" }]);
    }
  }

  function sendChatScripted(userText: string) {
    const field = INTAKE_FIELDS[scriptIdx];
    const updated = { ...collected, [field.key]: userText };
    setCollected(updated);
    setMessages((m) => [...m, { role: "user", text: userText }]);
    const nextIdx = scriptIdx + 1;
    if (nextIdx < INTAKE_FIELDS.length) {
      setScriptIdx(nextIdx);
      setMessages((m) => [...m, { role: "atlas", text: INTAKE_FIELDS[nextIdx].question }]);
    } else {
      setMessages((m) => [...m, { role: "atlas", text: "Perfect — building your campaign now." }]);
      build(updated);
    }
  }

  function onSend() {
    const t = input.trim();
    if (!t || thinking || building) return;
    setInput("");
    if (aiReady) sendChatAI(t);
    else sendChatScripted(t);
  }

  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AtlasAvatar size={36} />
            <div>
              <p className="text-sm font-semibold text-slate-900">Atlas</p>
              <p className="text-xs text-slate-500">
                {aiReady === null ? "connecting…" : aiReady ? "online" : "guided mode"}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMode(mode === "chat" ? "form" : "chat")}
            className="text-sm font-medium text-slate-600 underline-offset-2 hover:underline"
          >
            {mode === "chat" ? "Prefer a quick form?" : "Back to chat"}
          </button>
        </div>

        {mode === "chat" ? (
          <>
            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4"
              style={{ minHeight: "50vh", maxHeight: "62vh" }}
            >
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${
                      m.role === "user" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {(thinking || building) && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-500">
                    {building ? "Building your campaign…" : "Atlas is typing…"}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onSend()}
                placeholder="Type your answer…"
                disabled={building}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-slate-400"
              />
              <button
                onClick={onSend}
                disabled={building}
                className="rounded-xl px-5 py-3 font-semibold text-white disabled:opacity-50"
                style={{ background: "var(--brand-blue)" }}
              >
                Send
              </button>
            </div>
          </>
        ) : (
          <QuickForm form={form} setForm={setForm} building={building} onBuild={() => build(form as unknown as Record<string, unknown>)} />
        )}
      </main>
    </>
  );
}

function QuickForm({
  form,
  setForm,
  building,
  onBuild,
}: {
  form: Listing;
  setForm: (l: Listing) => void;
  building: boolean;
  onBuild: () => void;
}) {
  const set = (k: keyof Listing, v: string | number | Channel[]) => setForm({ ...form, [k]: v });
  const toggleChannel = (c: Channel) =>
    set(
      "channels",
      form.channels.includes(c) ? form.channels.filter((x) => x !== c) : [...form.channels, c],
    );
  const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-slate-400";
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Address / area
          <input className={field} value={form.address} onChange={(e) => set("address", e.target.value)} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          List price
          <input className={field} value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="$325,000" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Beds
          <input className={field} value={form.beds} onChange={(e) => set("beds", e.target.value)} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Baths
          <input className={field} value={form.baths} onChange={(e) => set("baths", e.target.value)} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Property type
          <input className={field} value={form.propertyType} onChange={(e) => set("propertyType", e.target.value)} placeholder="Row home" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Likely buyer
          <input className={field} value={form.buyer} onChange={(e) => set("buyer", e.target.value)} placeholder="First-time buyer" />
        </label>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        Standout features (comma-separated)
        <input className={field} value={form.features} onChange={(e) => set("features", e.target.value)} placeholder="Renovated kitchen, parking, big yard" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Goal
          <input className={field} value={form.goal} onChange={(e) => set("goal", e.target.value)} placeholder="Just listed" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Campaign length (days)
          <input className={field} type="number" value={form.days} onChange={(e) => set("days", parseInt(e.target.value) || 14)} />
        </label>
      </div>
      <div className="text-sm font-medium text-slate-700">
        Channels
        <div className="mt-1 flex gap-2">
          {ALL_CHANNELS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => toggleChannel(c)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                form.channels.includes(c)
                  ? "border-transparent text-white"
                  : "border-slate-300 text-slate-600"
              }`}
              style={form.channels.includes(c) ? { background: "var(--brand-blue)" } : {}}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <button
        onClick={onBuild}
        disabled={building}
        className="w-full rounded-xl py-3 font-semibold text-white disabled:opacity-50"
        style={{ background: "var(--brand-blue)" }}
      >
        {building ? "Building…" : "Build my campaign →"}
      </button>
    </div>
  );
}
