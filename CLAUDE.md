# ListingLaunch — project guide for Claude Code

**What this is:** ListingLaunch is Carlos Laws's entry for the Outskill "AI Orchestrator"
48‑hour hackathon. The chosen product is a **Campaign Planner**: a solo real‑estate agent
tells "Atlas" about a new listing and gets a dated, multi‑channel marketing campaign
(hooks, captions, a posting schedule) ready to post.

**Read `HANDOFF.md` next** — it has the full story (origin, what's built, the roadmap, the
immersive 3D direction we're continuing, and the two inspiration artifacts). Hackathon rules
and judging are in `docs/hackathon-knowledge.md`.

## The hard rules (do not break these)
1. **The live link must open with NO login and work on a phone.** Judges test it in incognito
   and on mobile. The Vercel project's SSO/deployment protection is OFF — keep it off.
2. **Keep the core campaign flow working at all times.** The intake → generate → campaign
   calendar flow (`/plan`, `/campaign`) is the actual product the judges score. Build new
   things (like the immersive hero) **additively** so this never breaks. Every version is in
   git — roll back if an ambitious change isn't landing.
3. **No‑AI fallback must stay.** The app runs with no API key (deterministic template planner +
   scripted intake) so the live link always works for a judge. A real key upgrades it to live AI.
4. **Never commit secrets.** API keys go in Vercel env settings / `.env.local` (gitignored),
   never in code or chat.
5. **Fair Housing is baked in.** Atlas never invents prices/offers/reviews and never targets by
   protected class. Keep that in the persona and anywhere AI copy is generated.

## Stack
Next.js 16.5.3 (App Router, Turbopack) · React 19.3.1 · Tailwind CSS v4 · TypeScript 5 · Node 22.
Hero v4 (`components/city-hero.tsx`, client component): the agent's listings pinned in the **real 3D
city**. MapLibre GL over OpenFreeMap vector tiles (OpenStreetMap data, no key): real streets and extruded
building footprints under a low sun, the camera flies from listing to listing and orbits each block, gold
price pins sit on the real coordinates (`lat`/`lng` in `lib/homes.ts`), and the focused listing's own
photography sits in a card with a filmstrip. When `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is set (Vercel env only)
the engine switches to **Google Photorealistic 3D** (aerial photography of the actual blocks). The key needs **Maps JavaScript API** enabled (Map Tiles API alone is not enough) and a referrer lock on the production domain. Google's loader defines `importLibrary` only after the API boots, so the hero loads the script with `callback=` and waits for it; a refused key paints Google's "Oops" overlay with no `gmp-error`, so the hero watches Google's `console.error` and only trusts the map after a steady frame (30s budget), falling back to MapLibre otherwise. The photoreal camera is **clamped** (`G_CLAMP`: tilt 42–68°, camera 95–1600 m up, roll 0, a ~650 m fence around the listing) because Google's tiles smear near the ground; there is no free orbit — the camera eases into one held frame per listing (`G_FRAME`), a drag pauses the tour and nothing flies while the pointer is down, and a few idle seconds after release it eases back to the frame. If WebGL or
the tiles are unavailable it falls back to the photography hero (`components/homes-hero.tsx`), so the
campaign flow always has a front door. MapLibre's worker is served from `public/maplibre/` because the
bundler can't resolve its URL. Photos come through the same-origin proxy `app/api/photo/route.ts`:
allow-listed Zillow photos of Carlos's own listings (`PHOTO_SOURCES`), served at the largest variant the
CDN has (1536px, reported in `X-Photo-Variant`), and Google Street View for any address when a Maps key is
set. Carlos's bar for the hero: **real and premium** — real streets, real photos, real facts. The earlier
illustrated three.js city (commit 8574e45 and earlier) was rejected as cartoonish; don't bring it back.
**Atlas has a face and a voice** (`components/atlas.tsx`): `public/atlas-greeting.mp4` is her 8-second
on-camera greeting (committed, 720p, served same-origin; `atlas-greeting.jpg` is the poster) shown as a
round bubble in the hero chip and the /plan Atlas bar: it plays once muted on load, rests on a still
frame (never a silent loop), and a tap replays it once with sound; orb fallback. `AtlasVoice`
renders the ElevenLabs Conversational AI widget (`<elevenlabs-convai>`, script loaded once in
`app/layout.tsx` from unpkg) on `/` and `/plan` with the PUBLIC agent id `agent_1401mawm4qkjefysm7zq3qgz2veb`
— no key, nothing secret. If the script never loads the element is inert and the text intake carries on.

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000  (works with no API key — fallback mode)
npm run build      # production build (must stay green)
```
To enable live AI, create `.env.local` with ONE of:
```
ANTHROPIC_API_KEY=sk-ant-...      # default model claude-3-5-sonnet-latest
# or
OPENAI_API_KEY=sk-...             # default model gpt-4o-mini
# optional: LLM_MODEL=...         # override the model
```

## Deploy
Repo: **github.com/claws7272/listinglaunch** (branch `main`).
Vercel account **claws7272@gmail.com**, team **second-bloom**, project **listinglaunch**
(`prj_0N5xjkLygcUrzl4J2tBGG8EomJB8`, team `team_ZmsPcRG0Z3kmhuE5t0H5yD8L`).
Live: **https://listinglaunch-second-bloom.vercel.app**

Deploy with the Vercel CLI from the project root:
```bash
npm i -g vercel
vercel login          # claws7272@gmail.com
vercel link           # select team "second-bloom", project "listinglaunch"
vercel --prod
```
Set the AI key as a Vercel env var (Project → Settings → Environment Variables), never in code.

## Design system
Brand is **blue + gold** (Carlos's real brand colors). Tokens live in `app/globals.css`:
navy `#0b2559`, royal `#1d4ed8`, gold `#f5b700`, ink `#0c1322`, paper `#f5f7fc`.
Fonts: **Bricolage Grotesque** (display) + **Inter** (body), loaded via a runtime `<link>` in
`app/layout.tsx` (NOT `next/font/google`, which failed to fetch at build in the cloud sandbox;
locally `next/font/google` would also work if you prefer self‑hosting).

## Conventions
- App Router, server components by default; client components marked `"use client"`.
- Keep `npm run build` green before every deploy.
- `lib/` holds logic, `components/` holds UI, `app/` holds routes and API handlers.

**Voice call → real campaign.** The ElevenLabs agent has one client tool, `create_campaign`
(ElevenLabs tool id `tool_9801max449csevg9j7bthyxcnc6s`). `components/atlas.tsx` registers it on
the widget's `elevenlabs-convai:call` event; `lib/voice-tools.ts` builds the campaign through the
same `/api/generate` route as the typed planner, saves it, and opens `/campaign?id=…`. The widget
is mounted ONCE in `app/layout.tsx` so the call survives the page change. `lib/share.ts` is how a
plan leaves the app: "Post to Facebook/Instagram" copies the post and opens the site, "Send email"
opens a mailto, "Add to calendar" downloads an .ics with one event per post. There are no social
logins or posting APIs in the app — never claim it auto-posts.
