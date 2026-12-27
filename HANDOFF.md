# ListingLaunch — full handoff

_Prepared for continuing this project in Claude Code. Written by the Claude session that
built it in the Claude chat app. Read this top to bottom once; it has everything from the
origin of the project through the current state and what we're continuing._

---

## 0. TL;DR

- **Project:** ListingLaunch — a **Campaign Planner** web app for a solo real‑estate agent.
  "Atlas" (the assistant) turns one new listing into a dated, multi‑channel marketing campaign.
- **Why it exists:** Carlos Laws's submission for the **Outskill "AI Orchestrator" 48‑hour
  hackathon** (one of 12 allowed products — we chose Campaign Planner).
- **Deadline:** **Sunday, Dec 27, 2026, 11:30 PM Eastern.** Hard deadline, Google Form submission.
- **Status:** Live and working at **https://listinglaunch-second-bloom.vercel.app**. Core flow
  (intake → generate → campaign calendar, with edit/regenerate/save/export) runs end‑to‑end on
  the public link with **no login**, including a no‑API‑key fallback so it always works for a judge.
- **Hero history (Dec 27):** v1 three.js ring → v2 three.js sunny city → both rejected by Carlos as
  cartoonish / not real. v3 full‑bleed photography → rejected too: it dropped the 3D city he wanted and
  the photos looked soft. **v4 (current): the real 3D city** — MapLibre over real OpenStreetMap streets
  and building footprints (Google Photorealistic 3D when a Maps key is set), camera flying between his
  listings, their 1536px photos in a card. Direction: *real and premium*, 3D kept, no illustration.
  §6 below is kept as the original brief.
- **Two inspiration artifacts** Carlos gave us are in §7.

---

## 1. Origin — the course and the hackathon

Carlos completed the learning portion of the Outskill "AI Orchestrator" program, then entered its
48‑hour hackathon. The brief: **build ONE working AI web app, solo, with any tools**, choosing from
**12 preset products**. We picked **Campaign Planner**. (We also plan to build a **Proposal
Generator** later as an internal business tool — not part of the hackathon.)

Full hackathon rules, the 12 products, judging criteria, and the PLAN/BUILD/SHIP stages are in
**`docs/hackathon-knowledge.md`**. The original course "master knowledge" and the Stage‑1 plan live
in Carlos's Google Drive:
- Master knowledge doc: `Hackathon Master Knowledge - AI Orchestrator (Carlos)`
  (Google Doc id `1--6r3KK6P7TK3KhofLbTx-7DmQiSOzm-vkeCFYKxlhw`).
- Stage‑1 plan doc: `ListingLaunch plan`
  (Google Doc id `1ze8Q07bk0kspIa4Bh0-Vzr3fia8-x4VGhTpKvAGOz7M`) — product/who/problem/the build prompt.

**Judging (what matters):** (1) a real, clear problem; (2) it works and is **live on a public link
that opens with NO login** (tested in incognito + on a phone); (3) smart use of AI; (4) design +
a demo video (≤5 min). The badge/LinkedIn post is optional.

---

## 2. The product

**Who it's for:** a solo real‑estate agent with no marketing team (this is Carlos himself — he's a
licensed PA real‑estate salesperson in the Philadelphia metro).

**The problem:** marketing a new listing well takes a planned, multi‑day, multi‑channel push, and
solo agents don't have time or a marketer to do it.

**What it does:** Atlas asks about the listing (address, price, beds/baths, type, standout features,
likely buyer, goal, length, channels), then generates a **dated campaign calendar** across
Facebook, Instagram, and Email — each post with a hook, caption, CTA, and hashtags — which the
agent can **regenerate, edit, copy, download, and save**.

**Atlas's persona & hard rules** (`lib/atlas.ts`): warm, sharp, plain‑spoken, never "as an AI."
Her "refuse" line is the Fair‑Housing guarantee — she never invents a property fact, price, offer,
award, or review, and never targets or describes the audience by a protected class.

---

## 3. What's built (current state)

A complete Next.js app. Routes and pieces:

**Routes**
- `/` — landing. **Hero v4 (Dec 27, night): the real 3D city.** `components/city-hero.tsx` fills the
  viewport with a 3D map of the real Philadelphia (MapLibre GL + OpenFreeMap tiles = OpenStreetMap
  streets and building footprints, extruded and lit by a low sun). The camera flies to the focused
  listing's actual block and slowly orbits it; gold price pins mark every listing; a glass card carries
  the address, price, MLS attribution and "Launch this listing's campaign" (pre‑fills `/plan`); a photo
  card shows the listing's own 1536px photography with a filmstrip. Arrows / ← → / pins / progress bar
  move between listings; the tour auto‑advances when idle and pauses while the user drives the map.
  With `NEXT_PUBLIC_GOOGLE_MAPS_KEY` set the engine is Google Photorealistic 3D (aerial photography);
  without WebGL/tiles it falls back to the photography hero (`homes-hero.tsx`). Then the 3‑step "how
  it works" flow and the Fair‑Housing trust line.
- `/api/photo` — same‑origin image proxy (WebGL textures need same origin). `?id=<key>` serves one
  of the allow‑listed Zillow CDN photos of **Carlos's own listings** (`PHOTO_SOURCES` in
  `lib/homes.ts`) at the largest size the CDN has (tries `uncropped_scaled_within_1536_1152` →
  `cc_ft_1536` → … and reports the winner in `X-Photo-Variant`); `?address=` serves Google Street View
  Static **only when `GOOGLE_MAPS_API_KEY` or `NEXT_PUBLIC_GOOGLE_MAPS_KEY`** is set in Vercel env
  (metadata check first, so no grey "no imagery" tiles; the site is sent as Referer so a
  referrer‑restricted key works). Anything else → 404 and
  the client draws a navy/gold placeholder card, so the page never breaks without photos.
- `/plan` — conversational intake with Atlas. Two modes: AI chat (when a key is set) and a scripted
  guided mode (no key). Includes **browser voice**: Atlas reads replies aloud (speechSynthesis) and
  a **press‑to‑talk mic** (SpeechRecognition), both free, feature‑detected, degrade gracefully.
  Also a "Quick form" toggle.
- `/campaign` — the generated campaign as a **day‑spine timeline** (each day a node on a vertical
  line, posts as platform‑tinted cards). Per‑post Copy / Regenerate / Edit. Top actions:
  Save / Copy all / Download (.txt) / New campaign. Plus a **"Market Signals — where Atlas tuned
  this"** panel (illustrative, Fair‑Housing‑safe — framed by home/price/posting behavior, never
  demographics).
- `/campaigns` — saved campaigns (localStorage), with delete.

**API handlers** (`app/api/*`)
- `health` — `{ai: boolean, provider}` so the UI knows whether a key is present.
- `generate` — POST `{listing}`; with a key → LLM returns a JSON post array (validated, falls back
  to template on any error); no key → deterministic template planner. `maxDuration = 60`.
- `chat` — AI‑only conversational intake (503 when no key; UI uses scripted mode instead).
- `edit` — AI rewrite of a single post; falls back to a deterministic variant.

**lib/**
- `homes.ts` — `SEED_HOMES` (the four real listings + a 3D `kind`) and `seedToListing()` for the planner pre‑fill.
- `types.ts` — `Channel`, `Listing`, `Post`, `Campaign`, `MarketFact`, `EMPTY_LISTING`.
- `atlas.ts` — `ATLAS_SYSTEM` (persona + Fair‑Housing refuse line), `COPY_FRAMEWORK`, `INTAKE_FIELDS`.
- `llm.ts` — provider‑flexible LLM: Anthropic (`ANTHROPIC_API_KEY`, default `claude-3-5-sonnet-latest`)
  or OpenAI (`OPENAI_API_KEY`, default `gpt-4o-mini`), `LLM_MODEL` override. Uses `fetch`, no SDK.
- `generator.ts` — deterministic no‑AI campaign (a 14‑day cadence + copy templates for 7 post beats).
- `edit-fallback.ts` — deterministic single‑post "regenerate".
- `store.ts` — localStorage helpers (list/get/save/delete campaigns, draft handoff between pages,
  `setPrefill`/`takePrefill` for hero → planner).
- `market.ts` — deterministic, Fair‑Housing‑safe "Market Signals" readout from the listing.
- `voice.ts` — browser speech (speak + listen), feature‑detected.

**components/**
- `brand.tsx` — `AtlasOrb` (an animated gradient orb that **visibly pulses while she speaks**),
  `Header`, `Logo`. Back‑compat alias `AtlasAvatar = AtlasOrb`.
- `city-hero.tsx` — the real‑city hero: MapLibre engine (style, extruded `ll-buildings` layer, sky, light,
  pins as `Marker`s, flyTo + orbit), Google photoreal engine (`gmp-map-3d` via `importLibrary("maps3d")`,
  `flyCameraTo` + `flyCameraAround`, `Marker3DInteractiveElement`s), shared overlay (listing card, photo
  card, arrows, progress bars), fallbacks (`photo` engine = `HomesHero`).
- `homes-hero.tsx` — the photography hero (v3), now the fallback: background `<img>` layers per listing
  (crossfade + drift), copy block, filmstrip, progress bars, swipe/keyboard/auto‑advance.
- `public/maplibre/maplibre-gl-worker.mjs` — MapLibre's web worker, served by us (`setWorkerUrl`), because
  Turbopack can't resolve the worker URL inside the package. Re‑copy it from
  `node_modules/maplibre-gl/dist/` whenever `maplibre-gl` is upgraded.
- (`live-homes.tsx` 2D night hero and `homes-world.tsx` three.js city were both rejected and removed — git history only.)

**Styling:** `app/globals.css` holds the navy/gold tokens, Atlas orb keyframes, and reduced‑motion
rules. `app/layout.tsx` loads the fonts via a runtime `<link>`.

**Git history** (useful rollback points):
- `6ddab2c` core app · `480a680` design overhaul (navy/gold, speaking orb, voice, market panel,
  day‑spine) · `fe92f84` + `2b4f524` the 2D night hero (the part to replace).

---

## 4. How to run and deploy

See `CLAUDE.md` for the exact commands. Short version:
- **Run:** `npm install && npm run dev` → http://localhost:3000. Works with no key (fallback mode).
- **AI key:** put `ANTHROPIC_API_KEY` **or** `OPENAI_API_KEY` in `.env.local` (gitignored) locally,
  and in Vercel env settings for production. Never in code or chat.
- **Deploy:** `vercel --prod` (Vercel CLI, account claws7272@gmail.com, team second‑bloom, project
  listinglaunch). Keep SSO/deployment protection OFF (the "no login" rule).
- **Fonts note:** we use a runtime `<link>` to Google Fonts because `next/font/google` failed to
  fetch at build in the cloud sandbox. On your laptop `next/font/google` will work too if you'd
  rather self‑host — either is fine.

---

## 5. The AI‑key upgrade (one thing Carlos needs to do)

The app ships judge‑proof with the no‑key fallback. To upgrade Atlas to **live AI** (real
conversational intake + AI‑written copy), Carlos creates ONE key — Anthropic
(console.anthropic.com) or OpenAI (platform.openai.com, ~$5 minimum) — and pastes it into the
Vercel project's Environment Variables as `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`. The app
auto‑detects which provider is present. **Never put the key in code or in chat.**

---

## 6. The immersive 3D "live homes" world — SHIPPED (Dec 27, 2026)

**Status:** built in Claude Code as a blend of directions 1 + 2 + 4 below: a bright blue + gold 3D world,
the four listings as glass homes on floating navy pads, gold light‑dust, drag/swipe to orbit, tap to launch a
pre‑filled campaign. The look is Claude's call under the deadline — Carlos can still steer it (see the
"look" options below); the scene is self‑contained in `components/homes-world.tsx`.

The original brief follows for context. Carlos wanted a **genuinely ambitious,
full 3D / WebGL** experience, not a 2D canvas and not a "safe" version.

**The vision:** the agent's listings appear as **live "homes" you can move around** in a beautiful
immersive scene, and **tapping a home launches that listing's campaign** — beauty tied straight to
the product. (It replaces the current 2D night‑scene hero in `components/live-homes.tsx` /
`app/page.tsx`. Keep the `/plan` and `/campaign` flow intact underneath — build additively.)

**Requirements**
- ~~Full three.js / WebGL~~ — tried twice (ring, sunny city); Carlos rejected both as cartoonish.
  The bar is now **real photography + premium polish**, not 3D illustration.
- **Carlos's blue + gold brand**, NOT a dark/night palette (he rejected the night scene). Bright,
  modern, premium.
- Must still open with **no login** and **work on a phone** (touch to orbit/drag/tap). Judge‑proof.
- **Tie it to function:** tapping/selecting a home routes into the planner (ideally pre‑filled with
  that listing) and/or shows its campaign.
- Keep the core campaign generator working the whole time.

**The look — Carlos has NOT locked this yet.** He was shown four directions and moved to the Claude
Code handoff before picking. Confirm with him first:
1. **3D neighborhood you fly through** — listings as houses on a daylight street; orbit/zoom, click a
   house to launch its campaign.
2. **Floating glass property cards in 3D space** — sleek glowing 3D cards drifting in a bright,
   clean space you orbit and drag (Apple‑keynote feel).
3. **Interactive map‑world of glowing homes** — a stylized 3D Philadelphia; listings as glowing
   pins/homes you tilt, pan, tap (a living map of his market).
4. **Getaway‑style particle world, but homes** — homes built from drifting light/particles in a
   bright dreamlike space, drag to orbit, tap to "launch." Most artistic, heaviest build.

_Recommendation to offer Carlos:_ option **2 (floating glass cards)** or **1 (3D neighborhood)** give
the strongest result fastest and run smoothly on phones; option **4** is the dream showpiece but the
heaviest — good as a stretch once a solid version ships. His instinct leans toward the Getaway
particle magic, so if time allows, push toward that polish.

**Seed data for the homes** (`lib/homes.ts`, checked against Zillow / Bright MLS on Dec 27, 2026):
- 1910 Plymouth St — **$270,000** — 3 bed / 2.5 bath · Row home · West Oak Lane — Bright MLS
  PAPH2696084, **listed by Carlos Laws, Philadelphia House.Com** → 6 real photos (plymouth‑1..6).
- 1840 Mohican St — **$225,000** — 3 bed / 2 bath · Row home · East Germantown — Bright MLS
  PAPH2696080, **listed by Carlos Laws** → 6 real photos (mohican‑1..6).
- 2100 W 6th St — $155,000 — Single · Chester, PA — Zillow shows the listing removed Dec 8, 2026 and
  has no real photos → Street View (needs key) or placeholder.
- 4317 Lancaster Ave — $320,000 — Mixed‑use · Philadelphia — Zillow attributes this listing to another
  brokerage (Action Commercial Group, $365,000 vacant lot), so **its photos were not used** →
  Street View (needs key) or placeholder. Carlos should confirm this one is his before the demo.

---

## 7. The two inspiration artifacts

Carlos linked two Claude artifacts as the look/ambition he's after. **Read them for inspiration, not
as code to drop in.**

1. **"Getaway"** — https://claude.ai/artifact/9KA4ybgmH9e3MA5YCTBcqQ — **Carlos owns this.** A
   gorgeous **WebGL particle art** piece: twenty scrolls from Chinese classics drawn in drifting
   star‑dust over a (moonlit) sea; drag to orbit, tap for ripples, press a button to transform a
   creature (Kun whale → Peng bird). It's an *art viewer*, not real estate — but it's the **quality
   bar and the interaction feel** (immersive WebGL, drag‑to‑explore, transformation) Carlos wants for
   the homes. Note: it IS a night/moonlit palette, but Carlos wants the homes world in his bright
   blue+gold brand, not night — he linked it for the *technique and polish*, not the palette.
2. **"The Grand Markup"** — https://claude.ai/artifact/WgPzNowvy1DGy3jeXhzNMD — **public, not
   Carlos's.** An experimental **HTML‑in‑Canvas** demo: a "doll's‑house hotel" built from *live HTML
   form controls* rendered inside a canvas. **Caveat: HTML‑in‑Canvas only runs in Chrome 157+ / the
   Claude desktop app** — it will NOT work in a normal browser or most phones, so it **cannot** be
   the basis of the public hackathon site. Use it only as conceptual inspiration ("homes made of live
   interactive pieces"); achieve the feel with standard WebGL/DOM that works everywhere.

---

## 8. Stretch / remaining work

- **Immersive 3D world** (§6) — the main continuation.
- **Live AI** — Carlos adds one API key (§5).
- **Demo video** (≤5 min): 30s problem / 30s what you built / 2–3 min live walkthrough / 30s next.
- **Submit the Google Form** before 11:30 PM ET Sunday Dec 27.
- Already done (keep): the navy/gold design system, the speaking Atlas orb, browser voice
  (speak + press‑to‑talk), the Market Signals panel, the day‑spine campaign timeline.

### Ship checklist
- [x] Immersive 3D hero built, core flow intact (tap a home → pre‑filled planner → campaign; tested desktop + phone).
- [x] v2: sunny city boulevard, real listing photos via `/api/photo`, optional photo on `/plan` + `/campaign`.
- [x] v3: hero rebuilt as full‑bleed real photography after Carlos called the 3D city cartoonish.
- [x] v4: the real 3D city (MapLibre + OpenStreetMap buildings), 1536px photos, Google photoreal engine wired.
- [x] Atlas face + voice: `public/atlas-greeting.mp4` bubble in the hero and on /plan; ElevenLabs ConvAI
      widget ("Talk to Atlas", public agent id) on / and /plan. Widget look/text beyond the HTML attributes
      is set in the ElevenLabs dashboard → agent → Widget tab.
- [ ] (Optional, big upgrade) `NEXT_PUBLIC_GOOGLE_MAPS_KEY` in Vercel env — a Google Maps Platform key with
      **Maps JavaScript API** (Photorealistic 3D) and **Street View Static API** enabled, HTTP‑referrer
      restricted to the Vercel domains → the hero becomes Google's photoreal 3D city and every address gets
      a Street View photo. Unverified until a key exists: the Google engine code path has not been run.
- [ ] Opens in incognito with **no login**; works on a phone.
- [ ] `npm run build` green; deployed to production.
- [ ] (Optional) live AI key set in Vercel env.
- [ ] Demo video recorded.
- [ ] Google Form submitted before the deadline.

---

## 9. Carlos's working preferences (relevant to this project)

- Direct, warm, human‑sounding tone — never stiff or "AI‑sounding."
- Do the work end‑to‑end; don't hand him step lists he can do himself. Only bring him in for
  logins, passwords, one‑time codes, and approvals before anything is sent/posted/paid.
- No confident guesses on his files/accounts — verify, and say plainly what's verified vs not.
- He wants ambition, not timid "safe" scope. Go bold; git lets us roll back if needed.
- Fair Housing and truthfulness are non‑negotiable in anything Atlas generates.
