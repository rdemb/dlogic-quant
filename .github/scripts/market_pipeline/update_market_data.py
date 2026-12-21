"""Public observations only. Python 3.11 and a system IANA time zone database."""
import csv
import hashlib
import io
import json
import math
import os
import random
import re
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from statistics import stdev
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

if __package__:
    from . import quant_stats as stats
else:
    import quant_stats as stats

SCRIPTS = Path(__file__).resolve().parents[1]
OUT = SCRIPTS.parents[1] / "assets/data"
NOW = datetime.now(UTC)
TODAY = NOW.date()
STAMP = NOW.strftime("%Y-%m-%dT%H:%M:%SZ")
NY = ZoneInfo("America/New_York")
FED = "https://markets.newyorkfed.org/api/"
FISCAL = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/"
BLS = "https://www.bls.gov/schedule/news_release/bls.ics"
FX = "USD GBP JPY CHF CAD AUD NZD".split()
FRED = dict(WALCL=6749679, WTREGEN=849676, WRESBAL=2995713, IORB=4.15, DTWEXBGS=125.1602,
            STLFSI4=-.2243, DCOILWTICO=77.73, DCOILBRENTEU=83.33)
WEEKLY = {"WALCL", "WTREGEN", "WRESBAL", "STLFSI4"}
AUCTION_TERMS = {
    "3-Year": "3Y",
    "10-Year": "10Y", "9-Year 11-Month": "10Y", "9-Year 10-Month": "10Y",
    "30-Year": "30Y", "29-Year 11-Month": "30Y", "29-Year 10-Month": "30Y",
}
NOTICE = ("The SOFR and EFFR data is subject to the Terms of Use posted at newyorkfed.org. "
          "The New York Fed is not responsible for publication of the SOFR and EFFR data by "
          "D-LOGIC Quant, does not sanction or endorse any particular republication, "
          "and has no liability for your use.")
CREDITS = [NOTICE, "ECB Data Portal EXR, transformed. U.S. Treasury and Fiscal Data, BLS, "
           "Federal Reserve Board, NY Fed, St. Louis Fed and EIA via FRED, Kraken / Coinbase.",
           "IORB: https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm"]
LIMIT = 1_000_000


def number(x, low=-10, high=50):
    v = float(x)
    if not low <= v <= high:
        raise ValueError("outside range")
    return v


def fetch(url, fmt="json", *, timeout=8):
    headers = {"User-Agent": "D-LOGIC-Quant/1.0 (public data)"}
    if url == BLS:
        headers["User-Agent"] = "D-LOGIC-Quant/1.0 (+https://rdemb.github.io/dlogic-quant/)"
        headers["Accept"] = "text/calendar, text/plain, */*"
    for attempt in range(3):
        try:
            request = Request(url, headers=headers)
            with urlopen(request, timeout=timeout) as response:
                raw = response.read(LIMIT+1)
            if len(raw) > LIMIT:
                raise ValueError("response too large")
            text = raw.decode("utf-8-sig")
            return json.loads(text) if fmt == "json" else text
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(.4 * 2**attempt)


def history(rows, minimum=1, keep=110):
    items = sorted((k, v) for k, v in rows.items() if date.fromisoformat(k) <= TODAY)
    if len(items) < minimum:
        raise ValueError("incomplete observations")
    return dict(as_of=items[-1][0], history=[[k, v] for k, v in items[-keep:]])


def nyfed(name):
    if name == "RRP":
        rows = fetch(FED+"rp/reverserepo/all/results/last/100.json")
        repo = rows.get("repo", rows)
        operations = repo["operations"] if isinstance(repo, dict) else repo
        return history({v["operationDate"]: number(v["totalAmtAccepted"], 0, 5e12)/1e9
                        for v in operations if str(v.get("term", "")).lower() in ("overnight", "o/n")
                        and v.get("operationType", "Reverse Repo").lower().replace(" ", "") == "reverserepo"})
    route = "secured/sofr" if name == "SOFR" else "unsecured/effr"
    return history({v["effectiveDate"]: number(v["percentRate"])
                    for v in fetch(FED+"rates/"+route+"/last/10.json")["refRates"]})


def treasury(real):
    kind = "daily_treasury_" + ("real_" if real else "") + "yield_curve"
    out = {}
    for year in (TODAY.year, TODAY.year-1):
        url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
               f"daily-treasury-rates.csv/{year}/all?type={kind}&field_tdr_date_value={year}"
               "&page&_format=csv")
        for row in csv.DictReader(io.StringIO(fetch(url, "csv"))):
            r = {label.strip().title(): val for label, val in row.items() if label}
            if not r.get("Date"):
                continue
            d = datetime.strptime(r["Date"], "%m/%d/%Y").date()
            keys = ("5Y", "10Y", "30Y") if real else ("3M", "2Y", "5Y", "10Y", "30Y")
            labels = {k: k[:-1] + (" Mo" if k.endswith("M") else " Yr") for k in keys}
            if all(r.get(label) not in (None, "", "N/A") for label in labels.values()):
                out[d.isoformat()] = {k: number(r[label]) for k, label in labels.items()}
        if len(out) >= 95 or (real and out):
            break
    return history(out, 1 if real else 80)


def fiscal(kind):
    tga = kind == "TGA"
    route = "v1/accounting/dts/operating_cash_balance" if tga else "v1/accounting/od/auctions_query"
    query = {"fields": "record_date,account_type,open_today_bal" if tga else
             "auction_date,security_term,high_yield,bid_to_cover_ratio,total_accepted,inflation_index_security",
             "sort": "-record_date" if tga else "-auction_date", "page[size]": 250}
    if not tga:
        query["filter"] = "security_type:in:(Note,Bond)"
    rows = fetch(FISCAL+route+"?"+urlencode(query))["data"]
    if tga:
        return history({r["record_date"]: number(r["open_today_bal"], 0, 5e6)
                        for r in rows if r["account_type"].strip() ==
                        "Treasury General Account (TGA) Closing Balance"})
    auctions = []
    for r in rows:
        term = AUCTION_TERMS.get(r["security_term"])
        if term is None or r["inflation_index_security"] == "Yes":
            continue
        d = date.fromisoformat(r["auction_date"])
        a = dict(auction_date=d.isoformat(), term=term)
        for k in ("high_yield", "bid_to_cover_ratio", "total_accepted"):
            a[k] = None if r[k] in (None, "null", "") else number(r[k], -1, 5e11 if k == "total_accepted" else 30)
        auctions.append(a)
    if len({r["term"] for r in auctions}) != 3:
        raise ValueError("incomplete auctions")
    return dict(as_of=TODAY.isoformat(), auctions=auctions[:15])


def ecb():
    url = ("https://data-api.ecb.europa.eu/service/data/EXR/D." + "+".join(FX) +
           ".EUR.SP00.A?format=csvdata&startPeriod="+str(TODAY-timedelta(days=155)))
    rows = {}
    for r in csv.DictReader(io.StringIO(fetch(url, "csv", timeout=15))):
        if r["CURRENCY"] in FX:
            rows.setdefault(r["TIME_PERIOD"], {"EUR": 1.})[r["CURRENCY"]] = number(r["OBS_VALUE"], .01, 500)
    return history({k: v for k, v in rows.items() if len(v) == 8}, 85)


def fred(name):
    query = urlencode(dict(series_id=name, api_key=os.environ["FRED_API_KEY"],
                           file_type="json", sort_order="desc", limit=24))
    rows = fetch("https://api.stlouisfed.org/fred/series/observations?"+query)
    return history({r["date"]: number(r["value"], *(
        (1000, 2e7) if name in ("WALCL", "WTREGEN", "WRESBAL") else (-120, 500)))
                    for r in rows["observations"] if r["value"] != "."}, 13)


def candles(name):
    for venue in ("Kraken", "Coinbase"):
        try:
            if venue == "Kraken":
                obj = fetch("https://api.kraken.com/0/public/OHLC?interval=1440&pair="+name+"USD")
                data = next(v for k, v in obj["result"].items() if k != "last")
            else:
                data = fetch(f"https://api.exchange.coinbase.com/products/{name}-USD/candles?granularity=86400")
            points = {datetime.fromtimestamp(v[0], UTC).date().isoformat(): number(v[4], 1, 1e7)
                      for v in data if v[0] < int(NOW.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())}
            h = history(points, 100, 160)
            if (date.fromisoformat(h["as_of"])-date.fromisoformat(h["history"][-91][0])).days != 90:
                raise ValueError("gap")
            return dict(venue=venue, **h)
        except (KeyError, StopIteration, ValueError, OSError, TypeError, IndexError):
            if venue == "Coinbase":
                raise


def event(kind, d, title, source):
    return dict(id=kind.lower()+"-"+d.date().isoformat(), category=kind, title=title,
                impact="high" if kind in ("CPI", "NFP") else "medium",
                source_url=source, date_utc=d.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))


def bls():
    events = {}
    for block in re.sub(r"\r?\n[ \t]", "", fetch(BLS, "ics")).split("BEGIN:VEVENT")[1:]:
        title = re.search(r"(?im)^SUMMARY:(.*)", block)
        start = re.search(r"(?im)^DTSTART([^:]*):(\d{8}T\d{6})(Z?)", block)
        if not title or not start or "STATUS:CANCELLED" in block:
            continue
        for key, label in [("NFP", "Employment Situation"), ("CPI", "Consumer Price Index")]:
            if label.lower() in title[1].lower():
                dt = datetime.strptime(start[2], "%Y%m%dT%H%M%S").replace(tzinfo=UTC if start[3] else NY)
                e = event(key, dt, key+" | "+label, BLS)
                events[e["id"]] = e
    future = [v for v in events.values() if v["date_utc"] >= STAMP]
    if len({v["category"] for v in future}) < 2:
        raise ValueError("no release dates")
    return dict(as_of=TODAY.isoformat(), events=future)


def seed():
    # Fixed public reference points, never re-dated on offline runs.
    # History needed for covariance and RV is simulated backward from fixed levels.
    ref = date(2026, 12, 18)
    rng = random.Random(20261218)
    fx = dict(zip(FX, [1.0704, .83648, 172.87, .9293, 1.5453, 1.6548, 1.9989]), EUR=1.)
    curve = {"3M": 4.42, "2Y": 4.81, "5Y": 4.82, "10Y": 4.94, "30Y": 5.41}
    values = {"BTC": 76300., "ETH": 2420., "ECB": fx, "UST": curve}
    series = {k: {} for k in values}
    for i in range(160):
        d = ref-timedelta(days=i)
        for k in values:
            if k in ("BTC", "ETH") or d.weekday() < 5:
                series[k][str(d)] = values[k]
        factor = rng.gauss(0, 1)
        for k in ("BTC", "ETH"):
            values[k] *= math.exp(.018*factor+rng.gauss(0, .016 if k == "BTC" else .026))
        factor = rng.gauss(0, .04)
        values["UST"] = {k: v+factor+rng.gauss(0, .027) for k, v in values["UST"].items()}
        factor = rng.gauss(0, .003)
        values["ECB"] = {k: v*math.exp(factor+rng.gauss(0, .004)) if k != "EUR" else 1.
                         for k, v in values["ECB"].items()}
    sources = {k: history(v, keep=160) for k, v in series.items()}
    for k, v in dict(FRED, SOFR=4.17, EFFR=4.14, RRP=.468, TGA=855000,
                     TIPS={"5Y": 2.26, "10Y": 2.46, "30Y": 2.93}).items():
        day = 16 if k in WEEKLY else 18
        day = dict(SOFR=17, EFFR=17, IORB=10, TGA=17, DTWEXBGS=11, STLFSI4=11,
                   DCOILWTICO=15, DCOILBRENTEU=15).get(k, day)
        sources[k] = history({f"2026-12-{day}": v})
    # Public Wednesday levels, millions of USD (H.4.1 via FRED).
    for key, levels in {
        "WALCL": [6747704, 6743031, 6747560, 6755639, 6753604, 6745635, 6748145,
                  6758867, 6741452, 6732044, 6737773, 6743107, 6749679],
        "WTREGEN": [977084, 948674, 880253, 883373, 952002, 999727, 957175,
                    914370, 916613, 902038, 962700, 867519, 849676]
    }.items():
        sources[key] = history({str(date(2026, 9, 23)+timedelta(weeks=i)): v for i, v in enumerate(levels)})
    sources["BLS"] = dict(as_of="2026-11-09", events=[
        event(k, datetime(2027, m, d, 8, 30, tzinfo=NY), k+" | USA", "https://www.bls.gov/schedule/2027/home.htm")
        for k, m, d in [("NFP", 1, 8), ("CPI", 1, 13), ("NFP", 2, 5), ("CPI", 2, 11)]])
    sources["Auctions"] = dict(as_of=str(ref), auctions=[
        dict(auction_date=f"2026-12-{day:02d}", term=k, high_yield=y, bid_to_cover_ratio=b, total_accepted=a*1e9)
        for day, k, y, b, a in [(8,"3Y",4.64,2.6,58),(9,"10Y",4.78,2.47,39),(10,"30Y",5.2,2.33,22)]])
    for month, start in ((1, 11), (2, 9), (3, 9)):
        for i, term in enumerate(("3Y", "10Y", "30Y")):
            sources["Auctions"]["auctions"].append(dict(
                auction_date=str(date(2027, month, start+i)), term=term, high_yield=None,
                bid_to_cover_ratio=None, total_accepted=None, tentative=True))
    return sources


def canonical(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def digest(data):
    return hashlib.sha256(canonical(data).encode()).hexdigest()


def read(name):
    path = OUT / (name+".json")
    if not path.exists():
        return {}
    doc = json.loads(path.read_text(encoding="utf-8"))
    if digest(doc["data"]) != doc["checksum_sha256"]:
        raise ValueError(f"{name}: damaged snapshot")
    return doc


def atomic(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(content)
    try:
        os.chmod(tmp.name, 0o644)
        os.replace(tmp.name, path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def get_source(k):
    if k in FRED:
        return fred(k)
    if k in ("SOFR", "EFFR", "RRP"):
        return nyfed(k)
    if k in ("TGA", "Auctions"):
        return fiscal(k)
    if k in ("BTC", "ETH"):
        return candles(k)
    if k in ("UST", "TIPS"):
        return treasury(k == "TIPS")
    return {"BLS": bls, "ECB": ecb}[k]()


def refresh(baseline, previous, status):
    payload, flags = {}, {}

    def load(k):
        old = status.get(k, {})
        reason = "ok"
        missing = k in FRED and not os.getenv("FRED_API_KEY")
        try:
            if missing:
                reason = "no_key"
                raise LookupError()
            value = get_source(k)
            if value["as_of"] < old.get("as_of", "") and not old.get("seed"):
                raise ValueError("date regression")
            is_seed = False
        except Exception as error:
            if k == "IORB":
                reason = "versioned"
            elif reason == "ok":
                reason = type(error).__name__  # No request URLs or tokens in public logs.
            is_seed = k == "IORB" or k not in previous or old.get("seed", True)
            value = baseline[k] if is_seed else previous[k]
        age = (TODAY-date.fromisoformat(value["as_of"])).days
        ttl = 10 if k in WEEKLY or k == "DTWEXBGS" else 2 if k in ("BTC", "ETH") else 4
        if reason == "versioned":
            ttl = 60  # FOMC decision between meetings.
        failed = reason not in ("ok", "versioned", "no_key")
        same = value == previous.get(k)
        flag = dict(as_of=value["as_of"], seed=is_seed and k != "IORB",
                    carried_forward=reason != "ok" and not is_seed,
                    stale=age > ttl or age < 0 or failed or (is_seed and k != "IORB"),
                    status=reason, consecutive_failures=old.get("consecutive_failures", 0)+1 if failed else 0,
                    last_success_utc=(old.get("last_success_utc") if same or reason != "ok" else STAMP))
        return k, value, flag

    with ThreadPoolExecutor(max_workers=8) as pool:
        for k, v, flag in pool.map(load, baseline):
            payload[k], flags[k] = v, flag
            print(k, flag["status"], flag["as_of"], "seed" if flag["seed"] else "")
    return payload, flags


def basket_for(s):
    fx = dict(s["ECB"]["history"])
    basket = {k: {d: row["USD"]/row[k] for d, row in fx.items()} for k in ("EUR", "GBP", "JPY", "CHF", "AUD")}
    for term in ("2Y", "10Y"):
        basket["US"+term] = {d: row[term] for d, row in s["UST"]["history"]}
    basket.update({k: dict(s[k]["history"]) for k in ("BTC", "ETH")})
    return basket


def assemble(s, flags):
    records = {k: dict(v["history"]) for k, v in s.items() if "history" in v}
    last = {k: list(v.values())[-1] for k, v in records.items()}
    curves = records["UST"]
    rate_series = {"US"+term: {d: row[term] for d, row in curves.items()} for term in ("2Y", "10Y")}
    rates = {k: stdev([100*(y-x) for x, y in zip(list(r.values())[-21:], list(r.values())[-20:])])
             for k, r in rate_series.items()}
    liq = stats.net_liquidity(last["WALCL"], last["WTREGEN"], last["RRP"])
    common = sorted(records["WALCL"].keys() & records["WTREGEN"].keys() & records["RRP"].keys())
    series = [stats.net_liquidity(*(records[k][d] for k in ("WALCL", "WTREGEN", "RRP"))) for d in common]
    # Do not backfill missing historical RRP with today's balance.
    basis = "Net Fed Liquidity" if len(series) >= 13 else "WALCL"
    if basis == "WALCL":
        series = list(records["WALCL"].values())
    macro = dict(z_basis=basis, levels={k: v for k, v in last.items() if k not in ("BTC", "ETH", "ECB")},
                 rate_rv_bp=rates, net_liquidity=liq, z4w=stats.zscore(series, 4), z13w=stats.zscore(series, 13),
                 auctions=s["Auctions"]["auctions"], **stats.spreads(last["UST"], last["TIPS"], last["SOFR"], last["IORB"]))
    crypto = {k: dict(close=last[k], as_of=s[k]["as_of"], **{
        f"RV{n}D": stats.realized_volatility(list(records[k].values()), n) for n in (7, 30, 90)})
        for k in ("BTC", "ETH")}
    fx = records["ECB"]
    basket = basket_for(s)
    cross = dict(labels=list(basket), crypto=crypto, strength=stats.fx_strength(fx), fx=last["ECB"])
    for n in (20, 60):
        try:
            cross[f"D{n}"] = stats.cross_asset(basket, n)
        except (ValueError, ArithmeticError):
            # Keep the last complete aligned matrix if one market is too far behind.
            old = read("cross_asset").get("data", {}).get(f"D{n}")
            if not old:
                old = dict(stats.cross_asset(basket_for(seed()), n), seed=True)
            cross[f"D{n}"] = dict(old, carried_forward=True)

    official = json.loads((SCRIPTS/"data_seeds/macro_calendar_seed.json").read_text(encoding="utf8"))
    events = official+s["BLS"]["events"]
    for a in macro["auctions"]:
        d = datetime.fromisoformat(a["auction_date"]).replace(hour=13, tzinfo=NY)
        provisional = a.get("tentative")
        title = "Aukcja USA "+a["term"]+(" (plan wstępny)" if provisional else " (czas orientacyjny)")
        url = ("https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf" if provisional else
               "https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/")
        events.append(event("UST"+a["term"], d, title, url))
    events = sorted((e for e in events if e["date_utc"] >= STAMP), key=lambda e: e["date_utc"])
    horizon = min(max([(date.fromisoformat(e["date_utc"][:10])-TODAY).days
                       for e in events if e["category"] == k], default=0) for k in ("FOMC", "ECB", "CPI", "NFP"))
    calendar = dict(events=events, horizon_days_remaining=horizon, horizon_warning=horizon < 30)
    summary = dict(**macro, **{k: cross[k] for k in ("crypto", "strength", "fx")}, events=events[:10],
                   horizon_warning=horizon < 30, history={k: s[k]["history"][-20:] for k in ("BTC", "ETH", "UST")})
    group = {"BTC", "ETH", "ECB"}
    macro["sources"] = {k: v for k, v in s.items() if k not in group and k != "BLS"}
    cross["sources"] = {k: v for k, v in s.items() if k in group}
    calendar["sources"] = {"BLS": s["BLS"]}
    return dict(market_snapshot=summary, macro_liquidity=macro, cross_asset=cross,
                calendar=calendar, health=dict(sources=flags))


def main():
    OUT.mkdir(exist_ok=True, parents=True)
    old = {}
    for name in ("macro_liquidity", "cross_asset", "calendar"):
        old.update(read(name).get("data", {}).get("sources", {}))
    s, flags = refresh(seed(), old, read("health").get("source_status", {}))
    seed_names = [k for k, v in flags.items() if v["seed"]]
    stale = [k for k, v in flags.items() if v["stale"]]
    simulation = sorted(set(seed_names) & {"BTC", "ETH", "ECB", "UST", "TIPS", "TGA", "Auctions"})
    quality = dict(seed_sources=seed_names, stale_sources=stale, simulated_sources=simulation,
                   note="Wariant bazowy. Serie symulowane wymagają odróżnienia od odczytów." if seed_names else "OBSERVE_ONLY")
    pending = {}
    for name, payload in assemble(s, flags).items():
        data = json.loads(canonical(payload), parse_float=lambda x: round(float(x), 8))
        # A retry changes the health ledger, not the four market publications.
        status = flags if name == "health" else {
            k: {field: value for field, value in v.items() if field != "consecutive_failures"}
            for k, v in flags.items()}
        doc = dict(schema_version=1, generated_at_utc=STAMP, source_status=status, data_quality=quality,
                   attribution=CREDITS, checksum_sha256=digest(data), data=data, is_seed_fallback=bool(seed_names))
        old_doc = read(name)
        if old_doc and dict(old_doc, generated_at_utc=STAMP) == doc:
            continue
        pending[OUT/(name+".json")] = (canonical(doc)+"\n").encode()
    for path, content in pending.items():
        atomic(path, content)
    print(f"MARKET_PIPELINE=PASS changed={len(pending)} fallback={len(seed_names)}")


if __name__ == "__main__":
    main()
