"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/brand";
import { Campaign } from "@/lib/types";
import { listCampaigns, deleteCampaign } from "@/lib/store";

export default function CampaignsPage() {
  const [items, setItems] = useState<Campaign[]>([]);

  useEffect(() => {
    setItems(listCampaigns());
  }, []);

  function remove(id: string) {
    deleteCampaign(id);
    setItems(listCampaigns());
  }

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-7">
        <h1 className="font-display text-2xl font-extrabold text-[var(--ink)]">Saved campaigns</h1>
        {items.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center card-shadow">
            <p className="text-[var(--muted)]">Nothing saved yet. Plan a listing and your campaign lands here.</p>
            <Link
              href="/plan"
              className="mt-4 inline-block rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
              style={{ background: "var(--royal)" }}
            >
              Plan a campaign
            </Link>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {items.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-2xl border border-[var(--line)] bg-white p-4 card-shadow"
              >
                <Link href={`/campaign?id=${c.id}`} className="min-w-0 flex-1">
                  <p className="font-display truncate text-[15px] font-bold text-[var(--ink)]">
                    {c.listing.address || c.listing.area || "Listing"}
                  </p>
                  <p className="truncate text-sm text-[var(--muted)]">
                    {[c.listing.price, `${c.listing.days}-day`, `${c.posts.length} posts`].filter(Boolean).join("  ·  ")}
                  </p>
                </Link>
                <button
                  onClick={() => remove(c.id)}
                  className="ml-3 shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--muted)] transition hover:bg-red-50 hover:text-red-600"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
