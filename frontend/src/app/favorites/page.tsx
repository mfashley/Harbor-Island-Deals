"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiDelete, apiGet } from "../../lib/api";
import { fromApiDeal, formatExpiry, type ApiDeal, type Deal } from "../catalog/deals";

type View = "loading" | "login" | "error" | "ready";

export default function FavoritesPage() {
  const [view, setView] = useState<View>("loading");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiGet("/favorites")
      .then((data: ApiDeal[]) => {
        if (cancelled) return;
        setDeals(data.map(fromApiDeal));
        setView("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setView(err instanceof Error && /authenticated|session/i.test(err.message) ? "login" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function remove(deal: Deal) {
    if (deal.apiId == null) return;
    try {
      await apiDelete(`/favorites/${deal.apiId}`);
      setDeals((prev) => prev.filter((d) => d.id !== deal.id));
      setNotice("");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not remove this deal.");
    }
  }

  const box = "rounded-2xl border border-[#254357] bg-[#0D293D] px-6 py-12 text-center";

  return (
    <div className="min-h-screen bg-[#071B2B]">
      <section className="mx-auto max-w-5xl px-6 py-10 md:py-16">
        <p className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-[#D5B779]">Your account</p>
        <h1 className="mb-8 text-4xl font-bold text-white">My Favorites</h1>

        {view === "loading" && <p className="text-[#B8C7D3]">Loading...</p>}

        {view === "login" && (
          <div className={box}>
            <p className="text-[#B8C7D3]">Sign in to see your saved deals.</p>
            <Link href="/login" className="mt-4 inline-block font-bold text-[#D5B779] underline">Sign in</Link>
          </div>
        )}

        {view === "error" && (
          <div className={box} role="alert">
            <p className="text-[#D5B779]">Couldn’t load your favorites. Is the backend running?</p>
          </div>
        )}

        {notice && <p role="alert" className="mb-4 text-sm text-[#D5B779]">{notice}</p>}

        {view === "ready" &&
          (deals.length === 0 ? (
            <div className={box}>
              <p className="text-[#B8C7D3]">You haven’t saved any deals yet.</p>
              <Link href="/catalog" className="mt-4 inline-block font-bold text-[#D5B779] underline">Browse the catalog</Link>
            </div>
          ) : (
            <ul className="grid gap-6 md:grid-cols-2">
              {deals.map((deal) => (
                <li key={deal.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#254357] bg-[#0D293D]">
                  {deal.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={deal.imageUrl} alt={`Photo of deal: ${deal.title}`} loading="lazy" className="h-44 w-full border-b border-[#254357] object-cover" />
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-sm text-[#B8C7D3]">{deal.retailer}</p>
                    <h2 className="mt-1 text-xl font-bold text-white">{deal.title}</h2>
                    <p className="mt-2 text-sm font-semibold text-[#B8C7D3]">
                      {deal.expiresOn ? `Expires: ${formatExpiry(deal.expiresOn)}` : "No expiration listed"}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {deal.url && /^https?:\/\//i.test(deal.url) && (
                        <a href={deal.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-[#D5B779] px-4 font-bold text-[#071B2B] hover:bg-[#E7CB91]">
                          View deal
                        </a>
                      )}
                      <button type="button" onClick={() => remove(deal)} className="inline-flex min-h-11 items-center rounded-lg border border-[#547084] px-4 font-semibold text-[#F4F7FA] hover:bg-[#103A52]">
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}