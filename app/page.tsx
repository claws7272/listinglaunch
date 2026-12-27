import Link from "next/link";
import { Header, AtlasOrb } from "@/components/brand";
import LiveHomes, { HomePoint } from "@/components/live-homes";

const HOMES: HomePoint[] = [
  { id: "plymouth", address: "1910 Plymouth St", price: "$265,000", meta: "3 bed · 1 bath · Row home · E. Mount Airy", nx: 0.58, ny: 0.22 },
  { id: "mohican", address: "1840 Mohican St", price: "$189,900", meta: "3 bed · 1 bath · Row home · Philadelphia", nx: 0.87, ny: 0.4 },
  { id: "w6th", address: "2100 W 6th St", price: "$155,000", meta: "Single · Chester, PA", nx: 0.68, ny: 0.55 },
  { id: "lancaster", address: "4317 Lancaster Ave", price: "$320,000", meta: "Mixed-use · Philadelphia", nx: 0.86, ny: 0.66 },
];

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        {/* Immersive hero — your listings as live homes over a Philly night sky */}
        <section className="relative h-[78vh] min-h-[520px] w-full overflow-hidden">
          <div className="absolute inset-0">
            <LiveHomes homes={HOMES} />
          </div>

          {/* overlay — passes pointer events through to the canvas except the button */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-6 sm:p-10">
            <div className="max-w-lg">
              <div className="mb-4 inline-flex items-center gap-2.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                <AtlasOrb size={26} />
                <span className="text-sm font-semibold text-[var(--gold-soft)]">Meet Atlas, your listing marketer</span>
              </div>
              <h1 className="font-display text-4xl font-extrabold leading-[1.05] text-white drop-shadow-[0_2px_20px_rgba(8,26,66,0.8)] sm:text-5xl">
                Your listings, launched like you&rsquo;ve got a marketing team.
              </h1>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-blue-100/90 drop-shadow-[0_1px_12px_rgba(8,26,66,0.9)]">
                Drag a home around the skyline. Tap one and Atlas builds its dated, multi-channel
                campaign — hooks, captions and a posting schedule — ready to post today.
              </p>
              <div className="pointer-events-auto mt-7 flex flex-wrap items-center gap-4">
                <Link
                  href="/plan"
                  className="rounded-xl px-6 py-3.5 text-base font-bold text-white shadow-xl transition hover:brightness-110 active:scale-[.98]"
                  style={{ background: "var(--royal)" }}
                >
                  Plan a listing campaign
                </Link>
                <span className="text-sm text-blue-200/80">No sign-up. Free to try.</span>
              </div>
            </div>
          </div>

          {/* drag hint, top area */}
          <div className="pointer-events-none absolute right-5 top-5 hidden rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-blue-100/90 backdrop-blur sm:block">
            Drag a home · tap to launch its campaign
          </div>
        </section>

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
