// Browser-native voice: Atlas speaks (speechSynthesis) and listens
// (SpeechRecognition). No API key, no cost. Everything is feature-detected
// and degrades silently where the browser doesn't support it.

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function recognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
}

// Pick a warm, natural-sounding English voice when one is available.
function pickVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const prefer = [
    "Google US English",
    "Samantha",
    "Microsoft Aria",
    "Microsoft Jenny",
    "Microsoft Zira",
    "Karen",
    "Moira",
  ];
  for (const name of prefer) {
    const v = voices.find((x) => x.name === name);
    if (v) return v;
  }
  return voices.find((v) => v.lang?.startsWith("en") && /female|aria|jenny|samantha/i.test(v.name))
    || voices.find((v) => v.lang?.startsWith("en"))
    || voices[0];
}

// Strip emoji / symbols so the voice reads cleanly.
function cleanForSpeech(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u2190-\u21FF\u2B00-\u2BFF]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Chrome garbage-collects a SpeechSynthesisUtterance while it's still speaking if nothing
// holds a reference to it, which cuts Atlas off mid-sentence. We keep every utterance of the
// current line referenced here until it finishes so that can't happen.
let liveUtterances: SpeechSynthesisUtterance[] = [];

export function speak(
  text: string,
  opts: { onStart?: () => void; onEnd?: () => void } = {},
): void {
  if (!speechSupported()) {
    opts.onEnd?.();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  liveUtterances = [];
  const cleaned = cleanForSpeech(text);
  if (!cleaned) {
    opts.onEnd?.();
    return;
  }
  const v = pickVoice();

  // Chrome stops speechSynthesis after ~15s on a single long utterance, cutting her off.
  // Speaking one sentence at a time keeps every utterance short, so that never triggers.
  const chunks =
    cleaned.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [cleaned];

  let started = false;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    liveUtterances = [];
    opts.onEnd?.();
  };

  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    if (v) u.voice = v;
    u.rate = 1.03;
    u.pitch = 1.02;
    if (i === 0) {
      u.onstart = () => {
        if (!started) {
          started = true;
          opts.onStart?.();
        }
      };
    }
    if (i === chunks.length - 1) {
      u.onend = finish;
      u.onerror = finish;
    }
    liveUtterances.push(u); // hold the reference until it has spoken — prevents the GC cut-off
    synth.speak(u);
  });
}

export function stopSpeaking(): void {
  liveUtterances = [];
  if (speechSupported()) window.speechSynthesis.cancel();
}

// Warm the voice list (Chrome loads voices async).
export function primeVoices(): void {
  if (!speechSupported()) return;
  window.speechSynthesis.getVoices();
}

type Rec = {
  start: () => void;
  stop: () => void;
  abort: () => void;
};

// One-shot dictation. Resolves onResult with the transcript, onEnd always.
export function listenOnce(handlers: {
  onResult: (text: string) => void;
  onEnd?: () => void;
  onError?: (e: string) => void;
}): Rec | null {
  if (!recognitionSupported()) return null;
  const Ctor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  rec.onresult = (e: SpeechRecognitionEventLike) => {
    const t = e.results?.[0]?.[0]?.transcript ?? "";
    if (t) handlers.onResult(t);
  };
  rec.onerror = (e: { error?: string }) => handlers.onError?.(e.error || "error");
  rec.onend = () => handlers.onEnd?.();
  rec.start();
  return { start: () => rec.start(), stop: () => rec.stop(), abort: () => rec.abort() };
}

// Minimal structural types so we don't need DOM lib's SpeechRecognition.
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: (e: SpeechRecognitionEventLike) => void;
  onerror: (e: { error?: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface SpeechRecognitionEventLike {
  results: { [i: number]: { [j: number]: { transcript: string } } };
}
