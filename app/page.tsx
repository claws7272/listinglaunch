import Link from "next/link";
import { Header, AtlasOrb } from "@/components/brand";

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
        {/* Hero — the navy "sign" panel */}
        <section
          className="hero-shadow relative overflow-hidden rounded-[28px] px-6 py-10 sm:px-10 sm:py-14"
          style={{
            background:
              "radial-gradient(130% 120% at 85% 0%, #17336e 0%, var(--navy) 45%, var(--navy-deep) 100%)",
          }}
        >
          {/* faint sign-spotlight */}
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gold)" }}
          />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <div className="flex items-center gap-3">
                <AtlasOrb size={52} />
                <span className="text-sm font-semibold tracking-wide text-[var(--gold-soft)]">
                  Meet Atlas, your listing marketer
                </span>
              </div>
              <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.04] text-white sm:text-5xl">
                Launch your next listing like you&rsquo;ve got a whole marketing team.
              </h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-blue-100/85">
                Tell Atlas about the home. She plans a dated, multi-channel campaign — hooks,
                captions, and a posting schedule — ready to post today.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/plan"
                  className="rounded-xl px-6 py-3.5 text-base font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[.98]"
                  style={{ background: "var(--royal)" }}
                >
                  Plan a listing campaign
                </Link>
                <span className="text-sm text-blue-200/70">No sign-up. Free to try.</span>
              </div>
            </div>

            {/* Sample post card — the characteristic artifact */}
            <SamplePost />
          </div>
        </section>

        {/* The flow — a real sequence, drawn as a connected strip */}
        <section className="mt-12">
          <div className="grid gap-5 sm:grid-cols-3">
            {FLOW.map((s, i) => (
              <div key={s.t} className="relative">
                {i < FLOW.length - 1 && (
                  <div
                    className="absolute right-[-14px] top-7 hidden h-px w-7 sm:block"
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(90deg, var(--line) 0 5px, transparent 5px 10px)",
                    }}
                  />
                )}
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white card-shadow">
                  {s.icon}
                </div>
                <h3 className="font-display mt-4 text-lg font-bold text-[var(--ink)]">{s.t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--muted)]">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="mx-auto mt-14 max-w-2xl text-center text-sm leading-relaxed text-[var(--muted)]">
          Every post stays truthful to your listing and Fair-Housing friendly. Atlas sells the home
          and the lifestyle — she never invents prices, offers, or reviews, and never targets people
          by who they are.
        </p>
      </main>

      <footer className="mt-6 border-t border-[var(--line)] py-6 text-center text-xs text-[var(--muted)]">
        ListingLaunch · built for the AI Orchestrator hackathon
      </footer>
    </>
  );
}

function SamplePost() {
  return (
    <div className="relative mx-auto w-full max-w-sm lg:mx-0">
      <div
        className="rounded-2xl bg-white p-5 card-shadow"
        style={{ transform: "rotate(-2deg)" }}
      >
        <div className="flex items-center justify-between">
          <span
            className="rounded-full px-2.5 py-1 text-xs font-bold text-white"
            style={{ background: "var(--ig)" }}
          >
            Instagram · Day 1
          </span>
          <span className="text-xs font-medium text-[var(--muted)]">9:00 AM</span>
        </div>
        <p className="font-display mt-3 text-lg font-bold leading-snug text-[var(--ink)]">
          This one won&rsquo;t sit long 👀
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
          3 bed, 1 bath on a quiet block in East Mount Airy — renovated kitchen, finished basement,
          off-street parking. First showings this weekend.
        </p>
        <p className="mt-3 text-sm font-bold" style={{ color: "var(--royal)" }}>
          DM me &ldquo;INFO&rdquo; for the full details
        </p>
        <p className="mt-2 text-sm text-slate-400">#phillyrealestate #justlisted #mountairy</p>
      </div>
      <div
        className="absolute -bottom-3 -right-3 rounded-xl px-3 py-1.5 text-xs font-bold text-[var(--ink)] card-shadow"
        style={{ background: "var(--gold)" }}
      >
        written by Atlas
      </div>
    </div>
  );
}

const FLOW = [
  {
    t: "Tell Atlas about it",
    d: "Address, price, what makes it shine, and your goal. She asks, you answer — by voice or text.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--royal)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    t: "Get a full campaign",
    d: "A dated calendar across Facebook, Instagram, and email — every post written and ready.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--royal)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    ),
  },
  {
    t: "Tweak and post",
    d: "Regenerate any post, edit in your voice, then copy or download the whole plan and go.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--royal)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
      </svg>
    ),
  },
];
