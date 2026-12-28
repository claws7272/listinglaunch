"use client";

/**
 * Atlas's face and voice.
 *
 * - <AtlasFace/>: the 8-second on-camera greeting (public/atlas-greeting.mp4) in a round
 *   bubble. It plays ONCE, muted, on load (browsers allow that), then rests on a still
 *   frame — never a silent endless loop. A tap replays it once with sound ("I'm Atlas.
 *   I'll turn your listing into a launch."). Falls back to the orb if the clip can't play.
 * - <AtlasGreeting/>: the hero chip — her face + "Meet Atlas" + tap-to-hear.
 * - <AtlasVoice/>: the ElevenLabs Conversational AI widget ("Talk to Atlas"), a live
 *   two-way voice agent. It uses only the PUBLIC agent id — no key, nothing secret.
 *   The script is loaded once in app/layout.tsx; if it never loads (offline, blocked),
 *   the custom element is inert and the text intake on /plan is the fallback.
 *   It is mounted ONCE in the root layout so a call survives navigation, and it
 *   registers the agent's `create_campaign` client tool (lib/voice-tools.ts) so a
 *   finished call actually builds, saves and opens the campaign.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AtlasOrb } from "@/components/brand";

export const ATLAS_AGENT_ID = "agent_1401mawm4qkjefysm7zq3qgz2veb";
const CLIP = "/atlas-greeting.mp4";
const POSTER = "/atlas-greeting.jpg";
const REST_AT = 7.9; // seconds: the friendly still she rests on after the clip has played
const INTRO_KEY = "ll-atlas-intro"; // sessionStorage: the silent intro plays once per browser session
const introDone = () => {
  try {
    return sessionStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return false;
  }
};
const markIntro = () => {
  try {
    sessionStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* private mode etc. */
  }
};

export function AtlasFace({
  size = 44,
  speaking = false,
  tapToHear = true,
  className = "",
  onSoundChange,
}: {
  size?: number;
  speaking?: boolean;
  tapToHear?: boolean;
  className?: string;
  onSoundChange?: (on: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(false); // mirrors `sound` for the media event handlers

  // rest: paused and muted on her still frame (after the intro, after a replay, or when muted mid-line)
  const rest = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.muted = true;
    v.loop = false;
    v.autoplay = false; // the intro is over: nothing may start her silently again
    v.removeAttribute("autoplay");
    v.removeAttribute("loop");
    try {
      v.currentTime = REST_AT;
    } catch {
      /* not seekable yet: the last frame it stopped on is fine */
    }
    markIntro();
    soundRef.current = false;
    setSound(false);
    onSoundChange?.(false);
  }, [onSoundChange]);

  // the silent intro plays once per browser session; afterwards every mount shows the still
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !introDone()) return;
    // never park (pause + mute) while she is mid-sentence on a tap-to-hear replay
    const park = () => {
      if (!soundRef.current) rest();
    };
    if (v.readyState >= 1) park();
    else v.addEventListener("loadedmetadata", park, { once: true });
    return () => v.removeEventListener("loadedmetadata", park);
  }, [rest]);

  const hear = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (sound) {
      rest();
      return;
    }
    v.pause();
    v.currentTime = 0;
    v.muted = false;
    v.volume = 1;
    soundRef.current = true;
    v.play()
      .then(() => {
        setSound(true);
        onSoundChange?.(true);
      })
      .catch(() => rest());
  }, [sound, rest, onSoundChange]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // belt and braces: a muted play that is not the one-time intro (a browser re-running autoplay after a
    // remount, a scroll back into view, a tab switch) is stopped at once — she never mouths silently twice
    const onPlay = () => {
      if (!soundRef.current && v.muted && introDone()) rest();
    };
    v.addEventListener("ended", rest);
    v.addEventListener("play", onPlay);
    return () => {
      v.removeEventListener("ended", rest);
      v.removeEventListener("play", onPlay);
    };
  }, [rest]);

  if (failed) return <AtlasOrb size={size} speaking={speaking} />;

  return (
    <button
      type="button"
      onClick={tapToHear ? hear : undefined}
      aria-label={sound ? "Mute Atlas" : "Hear Atlas"}
      title={sound ? "Mute Atlas" : "Hear Atlas say hello"}
      className={`atlas-face relative inline-grid shrink-0 place-items-center rounded-full ${
        sound || speaking ? "is-speaking" : ""
      } ${tapToHear ? "cursor-pointer" : "cursor-default"} ${className}`}
      style={{ width: size, height: size }}
    >
      <span className="atlas-face-ring" aria-hidden="true" />
      <span className="atlas-face-ring" aria-hidden="true" />
      <video
        ref={videoRef}
        className="relative h-full w-full rounded-full object-cover"
        src={CLIP}
        poster={POSTER}
        muted
        autoPlay
        playsInline
        preload="auto"
        onError={() => setFailed(true)}
      />
      {tapToHear && (
        <span
          className="absolute -bottom-0.5 -right-0.5 grid h-[38%] min-h-[16px] w-[38%] min-w-[16px] place-items-center rounded-full border-2 border-white bg-[var(--gold)] text-[var(--navy)] shadow"
          aria-hidden="true"
        >
          {sound ? (
            <svg viewBox="0 0 24 24" width="60%" height="60%" fill="currentColor"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="60%" height="60%" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          )}
        </span>
      )}
    </button>
  );
}

export function AtlasGreeting({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [sound, setSound] = useState(false);
  const light = tone === "light";
  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-3.5 backdrop-blur ${
        light ? "border-white/70 bg-white/85 shadow-sm" : "border-white/20 bg-[rgba(7,17,42,0.5)]"
      }`}
    >
      <AtlasFace size={52} onSoundChange={setSound} />
      <span className="flex flex-col leading-tight">
        <span className={`text-xs font-semibold ${light ? "text-[var(--navy)]" : "text-[var(--gold-soft)]"}`}>
          Meet Atlas, your listing marketer
        </span>
        <span className={`text-[10px] font-medium ${light ? "text-[var(--navy)]/60" : "text-white/70"}`}>
          {sound ? "“I’m Atlas. I’ll turn your listing into a launch.”" : "Tap her to hear hello · to talk live, use “Talk to Atlas” at bottom right"}
        </span>
      </span>
    </div>
  );
}

/**
 * The floating "Talk to Atlas" launcher.
 *
 * Atlas's real conversation lives on /plan — a text + browser-voice intake (Web Speech
 * API: she speaks and listens with the browser's own voice, no third-party service) that
 * works with no API key and no metered credits, and builds the campaign the same way.
 * It replaces the earlier ElevenLabs Conversational AI widget, which went dark whenever the
 * ElevenLabs account ran out of credits. This button is mounted once in the root layout so
 * it's reachable from every page; it's hidden on /plan, where you're already talking to her.
 */
export function AtlasVoice() {
  const router = useRouter();
  const pathname = usePathname();
  if (pathname === "/plan") return null;
  return (
    <button
      type="button"
      onClick={() => router.push("/plan")}
      aria-label="Talk to Atlas"
      title="Talk to Atlas"
      className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[var(--navy)] py-2 pl-2 pr-4 text-white shadow-lg transition hover:brightness-110 active:scale-[0.98]"
    >
      <span
        aria-hidden="true"
        className="h-9 w-9 shrink-0 rounded-full bg-cover bg-center ring-2 ring-[var(--gold)]"
        style={{ backgroundImage: `url(${POSTER})` }}
      />
      <span className="text-sm font-semibold">Talk to Atlas</span>
    </button>
  );
}
