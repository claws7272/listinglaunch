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
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="text-xl font-extrabold text-slate-900">Saved campaigns</h1>
        {items.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-slate-600">No saved campaigns yet.</p>
            <Link href="/plan" className="mt-3 inline-block rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: "var(--brand-blue)" }}>
              Plan one now →
            </Link>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {items.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
                <Link href={`/campaign?id=${c.id}`} className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{c.listing.address || c.listing.area || "Listing"}</p>
                  <p className="truncate text-sm text-slate-500">
                    {[c.listing.price, `${c.listing.days}-day`, `${c.posts.length} posts`].filter(Boolean).join(" · ")}
                  </p>
                </Link>
                <button onClick={() => remove(c.id)} className="ml-3 shrink-0 text-sm text-slate-400 hover:text-red-500">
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
