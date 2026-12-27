import { Header } from "@/components/brand";
import CityHero from "@/components/city-hero";
import { AtlasVoice } from "@/components/atlas";

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        {/* Immersive hero — the agent's listings pinned in the real 3D city, their own photography up front */}
        <CityHero />
        <AtlasVoice />

        {/* The flow */}
        <section className="mx-auto w-full max-w-5xl px-5 py-14">
          <div className="grid gap-5 sm:grid-cols-3">
            {FLOW.map((s, i) => (
              <div key={s.t} className="relative">
                {i < FLOW.length - 1 && (
                  <div
                    className="absolute right-[-14px] top-7 hidden h-px w-7 sm:block"
                    style={{ backgroundImage: "repeating-linear-gradient(90deg, var(--line) 0 5px, transparent 5px 10px)" }}
                  />
                )}
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white card-shadow">{s.icon}</div>
                <h3 className="font-display mt-4 text-lg font-bold text-[var(--ink)]">{s.t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--muted)]">{s.d}</p>
              </div>
            ))}
          </div>

          <p className="mx-auto mt-14 max-w-2xl text-center text-sm leading-relaxed text-[var(--muted)]">
            Every post stays truthful to your listing and Fair-Housing friendly. Atlas sells the home
            and the lifestyle — she never invents prices, offers, or reviews, and never targets people
            by who they are.
          </p>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] py-6 text-center text-xs text-[var(--muted)]">
        ListingLaunch · built for the AI Orchestrator hackathon
      </footer>
    </>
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
