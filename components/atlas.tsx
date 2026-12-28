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

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AtlasOrb } from "@/components/brand";
import { createCampaignFromVoice } from "@/lib/voice-tools";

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
    const park = () => rest();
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

type ConvaiCallEvent = Event & {
  detail?: { config?: { clientTools?: Record<string, (p: Record<string, unknown>) => unknown> } };
};

export function AtlasVoice() {
  // Rendered after mount so the server HTML never carries the custom element (no
  // hydration mismatch when the script registers it) and the avatar URL is absolute.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => null,
  );
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  // The agent's one tool: when she has the listing details she calls `create_campaign`,
  // the widget hands it to us here, and we build + open the campaign (lib/voice-tools.ts).
  // Lives in the root layout so the call keeps going while the page changes underneath.
  const el = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const onCall = (e: Event) => {
      const ev = e as ConvaiCallEvent;
      if (!ev.detail?.config) return;
      ev.detail.config.clientTools = {
        ...(ev.detail.config.clientTools || {}),
        create_campaign: async (params) => {
          try {
            return await createCampaignFromVoice(params || {}, (href) => routerRef.current.push(href));
          } catch (err) {
            console.error("create_campaign failed", err);
            return "Sorry, the app could not build the campaign just now. Ask the agent to try again, or to use the typed planner on the Plan page.";
          }
        },
      };
    };
    node.addEventListener("elevenlabs-convai:call", onCall);
    return () => node.removeEventListener("elevenlabs-convai:call", onCall);
  }, [origin]);

  if (!origin) return null;
  return (
    <elevenlabs-convai
      ref={el}
      agent-id={ATLAS_AGENT_ID}
      variant="expandable"
      placement="bottom-right"
      action-text="Talk to Atlas"
      start-call-text="Start talking"
      end-call-text="End call"
      expand-text="Talk to Atlas"
      listening-text="Atlas is listening…"
      speaking-text="Atlas is speaking"
      avatar-image-url={`${origin}${POSTER}`}
      avatar-orb-color-1="#1d4ed8"
      avatar-orb-color-2="#f5b700"
    />
  );
}
