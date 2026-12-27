# Hackathon knowledge — Outskill "AI Orchestrator"

_The rules, products, judging, and process from the course/hackathon brief. Captured so
Claude Code has the same context the learning gave us. The original master doc lives in Carlos's
Google Drive: `Hackathon Master Knowledge - AI Orchestrator (Carlos)`
(Google Doc id `1--6r3KK6P7TK3KhofLbTx-7DmQiSOzm-vkeCFYKxlhw`)._

## The task
Build **ONE working AI web app**, **solo**, using **any tools**. It must be a **web app** (no
native mobile app, but it must work on a phone screen). Pick **one of 12 preset products** — your
own idea is not accepted, though the product may solve your own problem if it fits one of the 12.

## The 12 products
**Health & wellbeing:** Personal Health Manager · Pet Care Companion · Medicine Reminder.
**Home & money:** Personal Finance Manager · AI Interior Makeover · Bill Splitter for flatmates.
**Work & productivity:** Collaborative Notetaker · Meeting Notes to Tasks App · Proposal Generator.
**Career & business:** Resume‑to‑Interview Coach · **Campaign Planner** (← our choice) · Invoice & Quote Maker.

(We also plan to build **Proposal Generator** later as an internal business tool — separate from the
hackathon submission.)

## Judging — what it's scored on
1. **A real, clear problem.** The app solves something specific for a specific user.
2. **It works and is live.** The main flow runs start‑to‑finish on a **public live link that opens
   with NO login**. Test it in **incognito** and on a **phone**. (This is the most common failure —
   do not gate it behind auth or a deployment‑protection wall.)
3. **Smart use of AI.** AI is used where it genuinely helps, not bolted on.
4. **Design + demo.** Looks good, and a **demo video (≤5 minutes)**.

The badge / LinkedIn post is **optional**.

**AI keys:** any AI inside the app needs its **own API key** (class/shared keys expired). Keys go in
the builder/host's **secrets / environment variables — never in chat or in code.**

## The three stages
1. **PLAN** — a plan doc that ends in a build prompt, plus 2–3 reference screenshots. (Ours:
   `ListingLaunch plan`, Google Doc id `1ze8Q07bk0kspIa4Bh0-Vzr3fia8-x4VGhTpKvAGOz7M`.)
2. **BUILD** — build the core first, build in levels, test twice (e.g. 7 normal cases + a few edge
   cases). Keep a no‑key fallback so the live link always works.
3. **SHIP** — a live link, a demo video, and the **submission Google Form**.

## Deadline
**Sunday, Dec 27, 2026, 11:30 PM Eastern.** Hard deadline. Submit via the Google Form before then.

## Method the course taught (how to build well)
- Vibe‑code in levels: get the core working, then layer on.
- A tight AI "job description" (a few lines) plus a **refuse line** keeps the AI honest and on‑task —
  for us that refuse line is the Fair‑Housing guarantee in Atlas's persona.
- Test with normal cases and a few traps before shipping.
- Ship discipline: a working, live, no‑login link beats a fancy broken one.
