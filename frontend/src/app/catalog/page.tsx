"use client";

import { useEffect, useState } from "react";
import UiIcon from "../../components/UiIcon";
import { API_URL, apiDelete, apiGet, apiPost } from "../../lib/api";
import {
  categories, productTypes, sampleDeals, filterDeals,
  fromApiDeal, formatFileSize, formatPhotoDate, formatExpiry, type ApiDeal, type Deal,
} from "./deals";

import Link from "next/link";

const control =
  "min-h-12 w-full rounded-lg border border-[#547084] bg-[#071B2B] px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D5B779]";

export default function CatalogPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [productType, setProductType] = useState("All");
  const [communityDeals, setCommunityDeals] = useState<Deal[]>([]);
  const [loadError, setLoadError] = useState(false);

  const [loggedIn, setLoggedIn] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());
  const [saveNotice, setSaveNotice] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/deals`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data: ApiDeal[]) => setCommunityDeals(data.map(fromApiDeal)))
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
  apiGet("/favorites")
    .then((data: ApiDeal[]) => {
      setLoggedIn(true);
      setSavedIds(new Set(data.map((d) => d.id)));
    })
    .catch(() => setLoggedIn(false)); // 401 just means not signed in
}, []);

  const deals = filterDeals(
    [...communityDeals, ...sampleDeals],
    query,
    category,
    productType,
  );
  const hasFilters = Boolean(
    query || category !== "All" || productType !== "All",
  );

  function resetFilters() {
    setQuery("");
    setCategory("All");
    setProductType("All");
  }

  async function toggleSave(deal: Deal) {
  if (deal.apiId == null) return;
  if (!loggedIn) {
    setSaveNotice({ id: deal.id, text: "Sign in to save deals." });
    return;
  }
  const id = deal.apiId;
  const wasSaved = savedIds.has(id);
  setSaveNotice(null);
  setPendingIds((prev) => new Set(prev).add(id));
  try {
    if (wasSaved) await apiDelete(`/favorites/${id}`);
    else await apiPost(`/favorites/${id}`, {});
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(id);
      else next.add(id);
      return next;
    });
  } catch (err) {
    setSaveNotice({
      id: deal.id,
      text: err instanceof Error ? err.message : "Could not update favorites.",
    });
  } finally {
    setPendingIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }
}

  return (
    <div className="min-h-screen harbor-catalog">
      <section
        aria-labelledby="catalog-title"
        className="mx-auto max-w-7xl px-6 py-10 md:py-16"
      >
        <div className="mb-8 flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-[white]">
              Harbour Island Marina of Sewaren
            </p>
            <h1 id="catalog-title" className="home-hero__title">
              Find your next <span>great deal.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[white]">
              Browse coupons for your boat, your dock, and your next day on the
              water.
            </p>
          </div>
        </div>

        {loadError && (
          <p role="status" className="mb-4 text-sm text-[white]">
            Community deals are temporarily unavailable.
          </p>
          
        )}
        

        <div
          role="search"
          aria-label="Search and filter coupons"
          className="mb-8 rounded-2xl border border-[#254357] bg-[#0D293D] p-5 md:p-6"
        >
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            <div className="md:col-span-2">
              <label
                htmlFor="deal-search"
                className="mb-2 block font-bold text-white"
              >
                Search coupons
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-4 text-[#B8C7D3]">
                  <UiIcon name="search" size={20} />
                </span>
                <input
                  id="deal-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Try propeller, trailer winch, or fishing…"
                  className={`${control} pl-12 placeholder:text-[#B8C7D3]`}
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="deal-category"
                className="mb-2 block font-bold text-white"
              >
                Category
              </label>
              <select
                id="deal-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={control}
              >
                <option value="All">All categories</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="deal-type"
                className="mb-2 block font-bold text-white"
              >
                Product type
              </label>
              <select
                id="deal-type"
                value={productType}
                onChange={(event) => setProductType(event.target.value)}
                className={control}
              >
                <option value="All">All types</option>
                {productTypes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#B8C7D3]">
              Results update as you type. Combine a search with either filter.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="min-h-12 rounded-lg px-4 font-bold text-[#D5B779] hover:bg-[#103A52] focus-visible:outline-2 focus-visible:outline-[#D5B779] disabled:cursor-default disabled:opacity-50"
            >
              Clear filters
            </button>
          </div>
        </div>

        <div className="mb-5 flex items-center gap-3">
          <UiIcon name="tag" size={22} />
          <h2 className="text-xl font-bold text-white">
            {category === "All" ? "All coupons" : category}
          </h2>
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="text-sm text-white"
          >
            {deals.length} {deals.length === 1 ? "result" : "results"}
          </p>
        </div>

        {deals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#547084] bg-[#0D293D] px-6 py-16 text-center">
            <div className="mb-4 flex justify-center text-[#D5B779]">
              <UiIcon name="search" size={40} />
            </div>
            <h3 className="text-2xl font-bold text-white">
              No deals match your search
            </h3>
            <p className="mx-auto mt-3 max-w-md break-words text-[#B8C7D3]">
              {query.trim()
                ? `We couldn’t find coupons for “${query.trim()}” with your selected filters.`
                : "No coupons match your selected filters."}{" "}
              Try another keyword or choose All categories and All types.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 min-h-12 rounded-lg bg-[#D5B779] px-6 py-3 font-bold text-[#071B2B] hover:bg-[#E7CB91] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Reset search and filters
            </button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {deals.map((deal) => (
              <article
                key={deal.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#254357] bg-[#0D293D]"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[#254357] bg-[#103A52] px-6 py-5">
                  <span className="text-3xl font-bold text-[#D5B779]">
                    {deal.offer}
                  </span>
                  <span className="rounded-full border border-[#547084] px-3 py-1 text-xs font-bold text-white">
                    {deal.auto ? "AUTO-COLLECTED" : deal.community ? "COMMUNITY" : "SAMPLE"}
                  </span>
                </div>

                {deal.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={deal.imageUrl}
                    alt={`Photo of deal: ${deal.title}`}
                    loading="lazy"
                    className="h-48 w-full border-b border-[#254357] object-cover"
                  />
                )}

                <div className="flex flex-1 flex-col p-6">
                  <p className="mb-2 text-sm text-[#B8C7D3]">{deal.retailer}</p>
                  <h3 className="text-xl font-bold leading-snug text-white">
                    {deal.title}
                  </h3>
                  <p className="mt-3 flex-1 leading-relaxed text-[#B8C7D3]">
                    {deal.description}
                  </p>
                  <div className="my-5 flex flex-wrap gap-2 text-xs font-bold">
                    <span className="rounded-full bg-[#103A52] px-3 py-2 text-[#F4F7FA]">
                      {deal.category}
                    </span>
                    <span className="rounded-full border border-[#547084] px-3 py-2 text-[#B8C7D3]">
                      {deal.productType}
                    </span>
                  </div>
                  <div className="rounded-lg border border-dashed border-[#547084] bg-[#071B2B] p-3">
                    <p
                      className={`mb-3 text-sm font-semibold ${deal.expired ? "text-red-300" : "text-[#B8C7D3]"}`}
                    >
                      {deal.expiresOn
                        ? `${deal.expired ? "Expired" : "Expires"}: ${formatExpiry(deal.expiresOn)}`
                        : "No expiration listed"}
                    </p>

                {deal.photo && (
                  <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border border-[#254357] bg-[#071B2B] p-3 text-sm">
                    <dt className="text-[#B8C7D3]">Taken</dt>
                    <dd className="text-right font-semibold text-[#F4F7FA]">{formatPhotoDate(deal.photo.takenAt)}</dd>
                    <dt className="text-[#B8C7D3]">Camera</dt>
                    <dd className="text-right font-semibold text-[#F4F7FA]">{deal.photo.cameraModel ?? "Not available"}</dd>
                    <dt className="text-[#B8C7D3]">File size</dt>
                    <dd className="text-right font-semibold text-[#F4F7FA]">{formatFileSize(deal.photo.fileSize)}</dd>
                    <dt className="text-[#B8C7D3]">Dimensions</dt>
                    <dd className="text-right font-semibold text-[#F4F7FA]">
                      {deal.photo.width && deal.photo.height ? `${deal.photo.width} × ${deal.photo.height} px` : "Not available"}
                    </dd>
                  </dl>
                )}

                  {!deal.community && !deal.auto && (
                    <p className="text-xs text-[#B8C7D3]">{deal.code ? "Sample coupon code" : "Coupon details"}</p>
                    )}
                    <p className="mt-1 break-all font-bold tracking-wide text-[#D5B779]">
                      {deal.code ?? "No code required"}
                    </p>
                  </div>
                  {deal.url && /^https?:\/\//i.test(deal.url) ? (
                    <a
                      href={deal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#D5B779] px-4 font-bold text-[#071B2B] hover:bg-[#E7CB91] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                      aria-label={`View ${deal.title} deal (opens in a new tab)`}
                    >
                      View deal <UiIcon name="chevron-right" size={18} />
                    </a>
                  ) : (
                    <p className="mt-4 text-sm text-[#B8C7D3]">
                      Demo offer — redemption unavailable.
                    </p>
                  )}
                  {deal.apiId != null && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSave(deal)}
                        disabled={pendingIds.has(deal.apiId)}
                        aria-pressed={savedIds.has(deal.apiId)}
                        aria-label={savedIds.has(deal.apiId) ? `Remove ${deal.title} from favorites` : `Save ${deal.title} to favorites`}
                        className={`mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-lg border px-4 font-bold transition-colors disabled:opacity-60 ${
                          savedIds.has(deal.apiId)
                            ? "border-[#D5B779] bg-[#103A52] text-[#D5B779]"
                            : "border-[#547084] text-[#F4F7FA] hover:bg-[#103A52]"
                        }`}
                      >
                  {savedIds.has(deal.apiId) ? "Saved" : "Save Deal"}
                </button>

                {saveNotice?.id === deal.id && (
                  <p role="alert" className="mt-2 text-center text-sm text-[#D5B779]">
                    {saveNotice.text}{" "}
                    {!loggedIn && (
                      <Link href="/login" className="font-bold underline">
                        Sign in
                      </Link>
                    )}
                  </p>
                )}
              </>
            )}

              
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}