"""Automatic maritime deal collector for Harbour Island Deals.

Drop this file next to main.py (backend/collector.py). Standard library only.

Sources (all Shopify stores, read through their public JSON product feeds)
  - TotalBoat
  - RV Part Shop ("marine-parts" collection)
  - Roam & Harbor
  - Marshland Marine
  - Mariners Warehouse
Add a store by adding one line to SHOPIFY_SOURCES. Jamestown Distributors was
evaluated but cannot be read without a headless browser (its product list is
rendered by JavaScript), so it is intentionally not included.

Rules it follows
  - checks robots.txt before every fetch, identifies itself, waits between requests
  - one source failing never stops the others
  - deals are de-duplicated by URL, and deals that disappear from a source are
    deactivated (is_active = False) instead of deleted
"""
import json
import re
import time
import urllib.parse
import urllib.request
import urllib.robotparser
from html import unescape
from typing import Optional

USER_AGENT = "HarbourIslandDealsBot/1.0 (student project; CPS 4301)"
DELAY_SECONDS = 1.0
MIN_DISCOUNT_PERCENT = 10
MAX_PAGES = 5
SYSTEM_EMAIL = "collector@harbourisland.local"

_robots: dict = {}


def allowed(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"
    rp = _robots.get(base)
    if rp is None:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=15) as resp:
                rp.parse(resp.read().decode("utf-8", errors="replace").splitlines())
        except Exception:
            return False  # cannot confirm permission -> do not fetch
        _robots[base] = rp
    return rp.can_fetch(USER_AGENT, url)


def fetch(url: str) -> str:
    if not allowed(url):
        raise PermissionError(f"robots.txt does not allow {url}")
    time.sleep(DELAY_SECONDS)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8", errors="replace")


# ------------------------------------------------------------ Shopify stores

# (retailer name, store address, optional collection to read)
SHOPIFY_SOURCES = [
    ("TotalBoat", "https://www.totalboat.com", None),
    ("RV Part Shop", "https://rvpartshop.com", "marine-parts"),
    ("Roam & Harbor", "https://roamandharbor.com", None),
    ("Marshland Marine", "https://shopmarshlandmarine.com", None),
    ("Mariners Warehouse", "https://marinerswarehouse.com", None),
]
MAX_DEALS_PER_SOURCE = 30  # keep the catalog readable; biggest discounts first


def parse_shopify(products: list, retailer: str, base: str) -> list:
    deals = []
    for p in products:
        best = None
        for v in p.get("variants", []):
            try:
                price = float(v["price"])
                compare = float(v.get("compare_at_price") or 0)
            except (KeyError, ValueError, TypeError):
                continue
            if compare > price > 0 and v.get("available", True):
                pct = round((compare - price) / compare * 100)
                if best is None or pct > best[0]:
                    best = (pct, price, compare)
        if best and best[0] >= MIN_DISCOUNT_PERCENT:
            pct, price, compare = best
            deals.append({
                "title": " ".join(p["title"].split()),
                "url": f"{base}/products/{p['handle']}",
                "retailer": retailer,
                "offer": f"{pct}% off - ${price:.2f} (was ${compare:.2f})",
                "_pct": pct,
            })
    deals.sort(key=lambda d: d["_pct"], reverse=True)
    return deals


def make_shopify_collector(retailer: str, base: str, collection: Optional[str]):
    feed = f"{base}/collections/{collection}/products.json" if collection else f"{base}/products.json"

    def collect() -> list:
        found = []
        for page in range(1, MAX_PAGES + 1):
            data = json.loads(fetch(f"{feed}?limit=250&page={page}"))
            products = data.get("products", [])
            if not products:
                break
            found += parse_shopify(products, retailer, base)
            if len(products) < 250:
                break
        found.sort(key=lambda d: d["_pct"], reverse=True)
        return found[:MAX_DEALS_PER_SOURCE]

    return collect


SOURCES = {name: make_shopify_collector(name, base, coll) for name, base, coll in SHOPIFY_SOURCES}


# ---------------------------------------------------------------- database

def run_collection(db, User, Deal) -> dict:
    """db: SQLAlchemy Session. Returns {retailer: {added, deactivated, error}}."""
    user = db.query(User).filter(User.email == SYSTEM_EMAIL).first()
    if user is None:
        user = User(name="Deal Collector", email=SYSTEM_EMAIL, password_hash="!", is_admin=False)
        db.add(user)
        db.commit()
        db.refresh(user)

    report = {}
    for retailer, collect in SOURCES.items():
        info = {"added": 0, "updated": 0, "deactivated": 0, "error": None}
        try:
            found = collect()
        except Exception as e:  # keep going; leave this source's old deals untouched
            info["error"] = f"{type(e).__name__}: {e}"
            report[retailer] = info
            continue
        urls = set()
        for d in found:
            urls.add(d["url"])
            existing = db.query(Deal).filter(Deal.url == d["url"]).first()
            if existing:
                if existing.source == "auto":
                    existing.offer, existing.title, existing.is_active = d["offer"], d["title"], True
                    info["updated"] += 1
                continue
            db.add(Deal(title=d["title"][:150], url=d["url"], source="auto", submitted_by=user.id,
                        retailer=d["retailer"], offer=d["offer"]))
            info["added"] += 1
        if found:  # only deactivate when the fetch clearly worked
            stale = db.query(Deal).filter(Deal.source == "auto", Deal.retailer == retailer,
                                          Deal.is_active == True, Deal.url.notin_(urls)).all()  # noqa: E712
            for s in stale:
                s.is_active = False
            info["deactivated"] = len(stale)
        db.commit()
        report[retailer] = info
    return report