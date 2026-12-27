import Link from "next/link";
import { Header, AtlasAvatar } from "@/components/brand";

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <section className="flex flex-col items-center text-center">
          <AtlasAvatar size={88} />
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Launch your next listing like you had a marketing team.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-600">
            Meet <span className="font-semibold text-slate-900">Atlas</span>. Tell her about your
            new listing and she builds a dated, multi-channel campaign — hooks, captions and a
            posting schedule — ready to post today.
          </p>
          <Link
            href="/plan"
            className="mt-7 inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold text-white shadow-lg transition active:scale-[.98]"
            style={{ background: "var(--brand-blue)" }}
          >
            Plan a listing campaign →
          </Link>
          <p className="mt-3 text-sm text-slate-500">No sign-up. Free to try.</p>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            { n: "1", t: "Tell Atlas about it", d: "Address, price, what makes it special, and your goal — she asks, you answer." },
            { n: "2", t: "Get a full campaign", d: "A dated calendar of posts across Facebook, Instagram and email, written for you." },
            { n: "3", t: "Tweak & post", d: "Regenerate any post, then copy or download the whole plan and go." },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-slate-200 bg-white p-5">
              <span
                className="grid h-8 w-8 place-items-center rounded-full text-sm font-bold text-white"
                style={{ background: "var(--brand-yellow)", color: "#1e293b" }}
              >
                {s.n}
              </span>
              <h3 className="mt-3 font-semibold text-slate-900">{s.t}</h3>
              <p className="mt-1 text-sm text-slate-600">{s.d}</p>
            </div>
          ))}
        </section>

        <p className="mt-12 text-center text-xs text-slate-400">
          Every post is written to be truthful to your listing and Fair-Housing friendly. Atlas
          never invents prices, offers or reviews.
        </p>
      </main>
      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-400">
        ListingLaunch · built for the AI Orchestrator hackathon
      </footer>
    </>
  );
}
