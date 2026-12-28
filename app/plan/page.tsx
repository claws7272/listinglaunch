"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Header, AtlasOrb } from "@/components/brand";
import { AtlasFace } from "@/components/atlas";
import { ALL_CHANNELS, Channel, EMPTY_LISTING, Listing } from "@/lib/types";
import { INTAKE_FIELDS } from "@/lib/atlas";
import { setDraft, newId, takePrefill } from "@/lib/store";
import {
  speak,
  stopSpeaking,
  speechSupported,
  recognitionSupported,
  listenOnce,
  primeVoices,
} from "@/lib/voice";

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
    photoUrl: g("photoUrl") || undefined,
  };
}

const GREETING =
  "Hi, I'm Atlas. I'll turn your new listing into a ready-to-post campaign. First up — what's the property address? (Or just the neighborhood, if you'd rather.)";

export default function PlanPage() {
  const router = useRouter();
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"chat" | "form">("chat");
  const [messages, setMessages] = useState<Msg[]>([{ role: "atlas", text: GREETING }]);
  const [collected, setCollected] = useState<Record<string, unknown>>({});
  const [scriptIdx, setScriptIdx] = useState(0);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [building, setBuilding] = useState(false);
  const [form, setForm] = useState<Listing>(EMPTY_LISTING);

  const [voiceOn, setVoiceOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [canListen, setCanListen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const spokenUpTo = useRef(0); // index 0 (greeting) is voiced by the greeting effect below
  const greetedRef = useRef(false);
  const recRef = useRef<ReturnType<typeof listenOnce>>(null);

  useEffect(() => {
    primeVoices();
    setCanSpeak(speechSupported());
    setCanListen(recognitionSupported());

    // A home tapped in the hero world arrives pre-filled: Atlas picks up from there.
    const pre = takePrefill();
    if (pre && pre.address) {
      const seeded: Record<string, unknown> = {};
      if (pre.address) seeded.address = pre.address;
      if (pre.area) seeded.area = pre.area;
      if (pre.price) seeded.price = pre.price;
      if (pre.beds && pre.baths) seeded.bedsbaths = `${pre.beds} bed / ${pre.baths} bath`;
      if (pre.propertyType) seeded.propertyType = pre.propertyType;
      if (pre.photoUrl) seeded.photoUrl = pre.photoUrl;
      setCollected(seeded);
      setForm({ ...EMPTY_LISTING, ...pre });
      const firstOpen = INTAKE_FIELDS.findIndex((f) => !seeded[f.key]);
      const idx = firstOpen === -1 ? INTAKE_FIELDS.length - 1 : firstOpen;
      setScriptIdx(idx);
      const bits = [pre.price, seeded.bedsbaths as string | undefined, pre.propertyType].filter(Boolean).join(" · ");
      setMessages([
        {
          role: "atlas",
          text: `Great pick — ${pre.address}${pre.area ? ` in ${pre.area}` : ""}${bits ? ` (${bits})` : ""}. I've got those details down. ${INTAKE_FIELDS[idx].question}`,
        },
      ]);
    }
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setAiReady(Boolean(d.ai)))
      .catch(() => setAiReady(false));
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  // Speak new Atlas messages aloud (after the first user turn).
  useEffect(() => {
    if (!voiceOn || !canSpeak) return;
    const lastIdx = messages.length - 1;
    const last = messages[lastIdx];
    if (last?.role === "atlas" && lastIdx > spokenUpTo.current) {
      spokenUpTo.current = lastIdx;
      speak(last.text, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, voiceOn, canSpeak]);

  // Atlas introduces herself OUT LOUD — she speaks her opening greeting, not just her
  // later replies. Browsers only allow speech after a user gesture, so if we still hold
  // the activation from the "Talk to Atlas" click we greet right away; otherwise we greet
  // on the visitor's first tap or keypress.
  useEffect(() => {
    if (!canSpeak) return;
    const greet = () => {
      if (greetedRef.current) return;
      const first = messages[0];
      if (!first || first.role !== "atlas" || !voiceOn) return;
      greetedRef.current = true;
      spokenUpTo.current = Math.max(spokenUpTo.current, 0);
      speak(first.text, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) });
    };
    const active = (navigator as Navigator & { userActivation?: { isActive?: boolean } })
      .userActivation?.isActive;
    if (active) {
      greet();
      return;
    }
    const onGesture = () => {
      greet();
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSpeak]);

  function toggleVoice() {
    if (voiceOn) stopSpeaking();
    setSpeaking(false);
    setVoiceOn((v) => !v);
  }

  async function build(c: Record<string, unknown>) {
    setBuilding(true);
    stopSpeaking();
    const listing = coerceListing(c);
    try {
      const r = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listing }),
      });
      const d = await r.json();
      setDraft({ id: newId(), createdAt: new Date().toISOString(), listing, posts: d.posts || [] });
      router.push("/campaign");
    } catch {
      setBuilding(false);
      setMessages((m) => [...m, { role: "atlas", text: "Something hiccuped building the plan. Try once more?" }]);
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
    let nextIdx = scriptIdx + 1;
    while (nextIdx < INTAKE_FIELDS.length && updated[INTAKE_FIELDS[nextIdx].key]) nextIdx++;
    if (nextIdx < INTAKE_FIELDS.length) {
      setScriptIdx(nextIdx);
      setMessages((m) => [...m, { role: "atlas", text: INTAKE_FIELDS[nextIdx].question }]);
    } else {
      setMessages((m) => [...m, { role: "atlas", text: "Perfect — building your campaign now." }]);
      build(updated);
    }
  }

  function submit(text: string) {
    const t = text.trim();
    if (!t || thinking || building) return;
    setInput("");
    stopSpeaking();
    if (aiReady) sendChatAI(t);
    else sendChatScripted(t);
  }

  function onMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    stopSpeaking();
    setListening(true);
    recRef.current = listenOnce({
      onResult: (text) => submit(text),
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
    if (!recRef.current) setListening(false);
  }

  const status =
    aiReady === null ? "connecting…" : aiReady ? "online" : "guided mode";

  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-5">
        {/* Atlas bar */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AtlasFace size={46} speaking={speaking} />
            <div>
              <p className="font-display text-[15px] font-bold text-[var(--ink)]">Atlas</p>
              <p className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: aiReady ? "#16a34a" : "var(--gold)" }}
                />
                {status}
                {speaking && <span className="text-[var(--royal)]"> · speaking</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {canSpeak && (
              <button
                onClick={toggleVoice}
                title={voiceOn ? "Atlas voice on" : "Atlas voice off"}
                className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-white"
              >
                {voiceOn ? <SpeakerOn /> : <SpeakerOff />}
              </button>
            )}
            <button
              onClick={() => setMode(mode === "chat" ? "form" : "chat")}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[var(--muted)] transition hover:bg-white hover:text-[var(--ink)]"
            >
              {mode === "chat" ? "Quick form" : "Back to chat"}
            </button>
          </div>
        </div>

        {mode === "chat" ? (
          <>
            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-4 card-shadow"
              style={{ minHeight: "52vh", maxHeight: "62vh" }}
            >
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  {m.role === "atlas" && <AtlasOrb size={28} label={false} />}
                  <div
                    className={`rise ml-2 max-w-[82%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${
                      m.role === "user"
                        ? "ml-0 text-white"
                        : "border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]"
                    }`}
                    style={m.role === "user" ? { background: "var(--royal)" } : {}}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {(thinking || building) && (
                <div className="flex items-center gap-2">
                  <AtlasOrb size={28} label={false} speaking />
                  <div className="flex items-center gap-1 rounded-2xl border border-[var(--line)] bg-[var(--paper)] px-4 py-3">
                    {building ? (
                      <span className="text-sm text-[var(--muted)]">Building your campaign…</span>
                    ) : (
                      <>
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
                        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2">
              {canListen && (
                <button
                  onClick={onMic}
                  disabled={building}
                  title={listening ? "Listening — tap to stop" : "Speak your answer"}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border transition disabled:opacity-50"
                  style={
                    listening
                      ? { background: "var(--royal)", borderColor: "var(--royal)", color: "#fff" }
                      : { borderColor: "var(--line)", color: "var(--muted)", background: "#fff" }
                  }
                >
                  <Mic pulsing={listening} />
                </button>
              )}
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit(input)}
                placeholder={listening ? "Listening…" : "Type your answer…"}
                disabled={building}
                className="flex-1 rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-[15px] outline-none transition focus:border-[var(--royal)]"
              />
              <button
                onClick={() => submit(input)}
                disabled={building}
                className="rounded-xl px-5 py-3 font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                style={{ background: "var(--royal)" }}
              >
                Send
              </button>
            </div>
            {(canSpeak || canListen) && (
              <p className="mt-2 text-center text-xs text-[var(--muted)]">
                {canListen ? "Tap the mic to answer by voice. " : ""}
                {canSpeak ? "Atlas reads her replies aloud — mute any time." : ""}
              </p>
            )}
          </>
        ) : (
          <QuickForm
            form={form}
            setForm={setForm}
            building={building}
            onBuild={() => build(form as unknown as Record<string, unknown>)}
          />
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
    set("channels", form.channels.includes(c) ? form.channels.filter((x) => x !== c) : [...form.channels, c]);
  const field =
    "w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-[15px] outline-none transition focus:border-[var(--royal)]";
  const lbl = "text-sm font-semibold text-[var(--ink)]";
  return (
    <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-white p-5 card-shadow">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={lbl}>
          Address / area
          <input className={field} value={form.address} onChange={(e) => set("address", e.target.value)} />
        </label>
        <label className={lbl}>
          List price
          <input className={field} value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="$325,000" />
        </label>
        <label className={lbl}>
          Beds
          <input className={field} value={form.beds} onChange={(e) => set("beds", e.target.value)} />
        </label>
        <label className={lbl}>
          Baths
          <input className={field} value={form.baths} onChange={(e) => set("baths", e.target.value)} />
        </label>
        <label className={lbl}>
          Property type
          <input className={field} value={form.propertyType} onChange={(e) => set("propertyType", e.target.value)} placeholder="Row home" />
        </label>
        <label className={lbl}>
          Likely buyer
          <input className={field} value={form.buyer} onChange={(e) => set("buyer", e.target.value)} placeholder="First-time buyer" />
        </label>
      </div>
      <label className={`block ${lbl}`}>
        Standout features (comma-separated)
        <input className={field} value={form.features} onChange={(e) => set("features", e.target.value)} placeholder="Renovated kitchen, parking, big yard" />
      </label>
      <div className={lbl}>
        Listing photo <span className="font-normal text-[var(--muted)]">(optional — shows on your home page and campaign)</span>
        <div className="mt-1 flex items-center gap-3">
          {form.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- user-supplied photo, any host or data URL
            <img src={form.photoUrl} alt="" className="h-14 w-[74px] shrink-0 rounded-lg border border-[var(--line)] object-cover" />
          ) : (
            <div className="grid h-14 w-[74px] shrink-0 place-items-center rounded-lg border border-dashed border-[var(--line)] text-[11px] font-semibold text-[var(--muted)]">
              No photo
            </div>
          )}
          <input
            className={field}
            value={form.photoUrl?.startsWith("data:") ? "" : form.photoUrl || ""}
            onChange={(e) => set("photoUrl", e.target.value)}
            placeholder="Paste a photo link…"
          />
          <label className="shrink-0 cursor-pointer rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-sm font-semibold text-[var(--royal)] transition hover:bg-[var(--paper)]">
            Upload
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) shrinkPhoto(f).then((url) => set("photoUrl", url));
              }}
            />
          </label>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={lbl}>
          Goal
          <input className={field} value={form.goal} onChange={(e) => set("goal", e.target.value)} placeholder="Just listed" />
        </label>
        <label className={lbl}>
          Campaign length (days)
          <input className={field} type="number" value={form.days} onChange={(e) => set("days", parseInt(e.target.value) || 14)} />
        </label>
      </div>
      <div className={lbl}>
        Channels
        <div className="mt-1.5 flex gap-2">
          {ALL_CHANNELS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => toggleChannel(c)}
              className="rounded-full border px-3.5 py-1.5 text-sm font-medium transition"
              style={
                form.channels.includes(c)
                  ? { background: "var(--royal)", borderColor: "var(--royal)", color: "#fff" }
                  : { borderColor: "var(--line)", color: "var(--muted)" }
              }
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <button
        onClick={onBuild}
        disabled={building}
        className="w-full rounded-xl py-3.5 font-bold text-white transition hover:brightness-110 disabled:opacity-50"
        style={{ background: "var(--royal)" }}
      >
        {building ? "Building…" : "Build my campaign"}
      </button>
    </div>
  );
}

/* icons */
function SpeakerOn() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H2v6h4l5 4z" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}
function SpeakerOff() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H2v6h4l5 4z" /><path d="m23 9-6 6M17 9l6 6" />
    </svg>
  );
}
function Mic({ pulsing }: { pulsing: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={pulsing ? "animate-pulse" : ""}>
      <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
    </svg>
  );
}

/** Downscale an uploaded photo to a small JPEG data URL so it fits comfortably in localStorage. */
function shrinkPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}
