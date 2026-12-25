"""Public observations only. Python 3.11 and a system IANA time zone database."""
import csv
import hashlib
import io
import json
import math
import os
import random
import tempfile
import time
import sys
from threading import local
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from statistics import fmean, stdev
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from market_pipeline import news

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
# Numer publikacji w FRED i strona harmonogramu dla czytelnika.
BLS = {"NFP": (50, "https://www.bls.gov/schedule/news_release/empsit.htm"),
       "CPI": (10, "https://www.bls.gov/schedule/news_release/cpi.htm")}
FX = "USD GBP JPY CHF CAD AUD NZD PLN".split()
FRED = dict(WALCL=6749679, WTREGEN=849676, WRESBAL=2995713, IORB=4.15, DTWEXBGS=125.1602,
            STLFSI4=-.2243, DCOILWTICO=77.73, DCOILBRENTEU=83.33, CPIAUCSL=335.2,
            CPILFESL=342.8, PCEPILFE=130.6, PAYEMS=160252, UNRATE=4.4, A191RL1Q225SBEA=2.3,
            FEDFUNDS=4.14, BAMLH0A0HYM2=3.45, NFCI=-.41, VIXCLS=18.45, VXVCLS=20.72, VXNCLS=24.6)
WEEKLY = {"WALCL", "WTREGEN", "WRESBAL", "STLFSI4", "NFCI"}
MONTHLY = set("CPIAUCSL CPILFESL PCEPILFE PAYEMS UNRATE FEDFUNDS".split())
QUARTERLY = {"A191RL1Q225SBEA"}
INDICES = dict(NDX="^NDX", SPX="^GSPC", RUT="^RUT", DAX="^GDAXI", N225="^N225")
LEADERS = "NVDA AAPL MSFT AMZN META GOOGL TSLA SMH".split()
SECTORS = "XLK XLF XLE XLV XLY XLI XLU XLP XLC XLB XLRE".split()
CREDIT = ["TLT", "HYG", "LQD"]
COMMODITIES = dict(GOLD="GC=F", SILVER="SI=F", WTI="CL=F", BRENT="BZ=F", NATGAS="NG=F", COPPER="HG=F")
PAIRS = "EURUSD USDJPY GBPUSD USDCHF AUDUSD USDCAD USDPLN EURPLN".split()
YAHOO = {**INDICES, **{k: k for k in LEADERS+SECTORS+CREDIT}, **COMMODITIES, "DXY": "DX-Y.NYB",
         **{k: k+"=X" for k in PAIRS}}
CBOE = "VIX9D VIX VIX3M VXN VVIX SKEW".split()
ALTERNATE = dict(VIX="VIXCLS", VIX3M="VXVCLS", VXN="VXNCLS", WTI="DCOILWTICO", BRENT="DCOILBRENTEU")
LABELS = "SPX NDX US2Y US10Y DXY EURUSD USDJPY USDPLN GOLD WTI HYG BTC".split()
EQUITY = list(INDICES)+LEADERS+SECTORS
MACRO = list(FRED)+CREDIT+" SOFR EFFR RRP TGA Auctions UST TIPS".split()
CROSS = list(COMMODITIES)+PAIRS+["DXY", "BTC", "ETH", "ECB"]
DOMAIN_SOURCES = dict(
    equities_sectors=set(EQUITY), options_vol=set(CBOE+["NDX", "SPX"]),
    macro_liquidity=set(MACRO), news_geo=set(news.FEEDS), calendar={"BLS", "Auctions"},
    cross_asset=set(CROSS+["HYG", "UST", "SPX", "NDX"]),
    market_snapshot=set(CBOE+list(INDICES)+["BTC", "ETH", "ECB", "DXY", "GOLD", "WTI", "EURUSD", "USDPLN",
                        "UST", "TIPS", "BLS", "Auctions", "WALCL", "WTREGEN", "SOFR", "IORB", "RRP",
                        "CPIAUCSL", "PCEPILFE", "BAMLH0A0HYM2", "UNRATE", "EFFR", "STLFSI4", "TGA", "WRESBAL"]+list(MONTHLY | QUARTERLY)+list(news.FEEDS)))
DOMAIN_SOURCES["health"] = set().union(*DOMAIN_SOURCES.values())
LANE = local()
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
           "Federal Reserve Board, NY Fed, St. Louis Fed and EIA via FRED, Kraken / Coinbase, Yahoo Finance, Cboe, Frankfurter, RSS.",
           "IORB: https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a1.htm"]
LIMIT = 1_000_000


def number(x, low=-10, high=50):
    v = float(x)
    if not low <= v <= high:
        raise ValueError("outside range")
    return v


def fetch(url, fmt="json", *, timeout=8, limit=LIMIT):
    headers = {"User-Agent": "D-LOGIC-Quant/1.0 (public data)"}
    if "finance.yahoo.com" in url:
        headers["User-Agent"] = "Mozilla/5.0 (compatible; D-LOGIC Quant/2.0)"
    deadline = getattr(LANE, "deadline", None)
    for attempt in range(1 if deadline else 3):
        try:
            if deadline:
                timeout = min(timeout, deadline-time.monotonic())
                if timeout <= .05:
                    raise TimeoutError()
            request = Request(url, headers=headers)
            with urlopen(request, timeout=timeout) as response:
                raw = response.read(limit+1)
            if len(raw) > limit:
                raise ValueError("response too large")
            text = raw.decode("utf-8-sig")
            return json.loads(text) if fmt == "json" else text
        except (OSError, ValueError):
            if deadline or attempt == 2:
                raise
            time.sleep(.4 * 2**attempt)


def history(rows, minimum=1, keep=110):
    items = sorted((k, v) for k, v in rows.items() if date.fromisoformat(k) <= TODAY)
    if len(items) < minimum:
        raise ValueError("incomplete observations")
    return dict(as_of=items[-1][0], history=[[k, v] for k, v in items[-keep:]])


def nyfed(name):
    if name == "RRP":
        try:
            rows = fetch(FED+"rp/reverserepo/all/results/last/160.json")
        except (ValueError, OSError):
            rows = fetch(FED+"rp/reverserepo/all/results/last/100.json")
        repo = rows.get("repo", rows)
        operations = repo["operations"] if isinstance(repo, dict) else repo
        return history({v["operationDate"]: number(v["totalAmtAccepted"], 0, 5e12)/1e9
                        for v in operations if str(v.get("term", "")).lower() in ("overnight", "o/n")
                        and v.get("operationType", "Reverse Repo").lower().replace(" ", "") == "reverserepo"}, keep=160)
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
    for r in csv.DictReader(io.StringIO(fetch(url, "csv", timeout=4))):
        if r["CURRENCY"] in FX:
            rows.setdefault(r["TIME_PERIOD"], {"EUR": 1.})[r["CURRENCY"]] = number(r["OBS_VALUE"], .01, 500)
    return history({k: v for k, v in rows.items() if len(v) == len(FX)+1}, 85)


def fred(name):
    query = urlencode(dict(series_id=name, api_key=os.environ["FRED_API_KEY"],
                           file_type="json", sort_order="desc", limit=100 if name in ALTERNATE.values() else 32))
    rows = fetch("https://api.stlouisfed.org/fred/series/observations?"+query)
    return history({r["date"]: number(r["value"], *(
        (1000, 2e7) if name in ("WALCL", "WTREGEN", "WRESBAL") else (1e4, 1e6) if name == "PAYEMS" else (-120, 1000)))
                    for r in rows["observations"] if r["value"] != "."}, 61 if name in ALTERNATE.values() else 20)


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


def bls(key):
    """Terminy NFP i CPI. BLS zabrania automatom pobierania, więc jego plan na cały rok leży w repozytorium.
    Do ostatniej daty, którą zna FRED, obowiązuje FRED, bo tam trafiają przesunięcia. Dalej obowiązuje plan."""
    plan = json.loads((SCRIPTS/"data_seeds/bls_schedule.json").read_text(encoding="utf8"))
    events, confirmed = [], []
    for kind, (release, link) in BLS.items():
        known = []
        if key:
            query = urlencode(dict(release_id=release, api_key=key, file_type="json", realtime_start=TODAY-timedelta(days=120),
                                   include_release_dates_with_no_data="true", sort_order="desc", limit=1000))
            known = sorted({r["date"] for r in fetch("https://api.stlouisfed.org/fred/release/dates?"+query)["release_dates"]})
            if not known:
                raise ValueError("no release dates")
        last = date.fromisoformat(known[-1]) if known else date.min
        confirmed.append(last > TODAY)
        # Publikacje dzielą ponad trzy tygodnie, więc termin z planu do tygodnia po dacie z FRED to ta sama, przesunięta publikacja.
        for day in known+[d for d in plan[kind] if date.fromisoformat(d) > last+timedelta(days=7)]:
            events.append(event(kind, datetime.fromisoformat(day).replace(hour=8, minute=30, tzinfo=NY), kind+" | USA", link))
    return dict(as_of=TODAY.isoformat() if all(confirmed) else plan["checked"],
                events=[e for e in events if e["date_utc"] >= STAMP])


def seed():
    # Fixed public reference points, never re-dated on offline runs.
    # History needed for covariance and RV is simulated backward from fixed levels.
    ref = date(2026, 12, 18)
    rng = random.Random(20261218)
    fx = dict(zip(FX, [1.0704, .83648, 172.87, .9293, 1.5453, 1.6548, 1.9989, 4.26]), EUR=1.)
    curve = {"3M": 4.42, "2Y": 4.81, "5Y": 4.82, "10Y": 4.94, "30Y": 5.41}
    values = {"BTC": 76300., "ETH": 2420., "ECB": fx, "UST": curve}
    series = {k: {} for k in values}
    for i in range(210):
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
    sources["BLS"] = bls(None)
    sources["Auctions"] = dict(as_of=str(ref), auctions=[
        dict(auction_date=f"2026-12-{day:02d}", term=k, high_yield=y, bid_to_cover_ratio=b, total_accepted=a*1e9)
        for day, k, y, b, a in [(8,"3Y",4.64,2.6,58),(9,"10Y",4.78,2.47,39),(10,"30Y",5.2,2.33,22)]])
    sources["Auctions"]["auctions"].extend(tentative_auctions())
    extend_seed(sources, ref, rng)
    return sources


def tentative_auctions():
    plans = []
    for month, start in ((1, 11), (2, 9), (3, 9)):
        for i, term in enumerate(("3Y", "10Y", "30Y")):
            plans.append(dict(
                auction_date=str(date(2027, month, start+i)), term=term, high_yield=None,
                bid_to_cover_ratio=None, total_accepted=None, tentative=True))
    return plans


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
    if k in news.FEEDS:
        xml = fetch(news.FEEDS[k][0], "xml", timeout=5, limit=news.LIMIT)
        items = news.parse_rss(k, xml, NOW)
        return dict(as_of=items[0]["published_utc"][:10], items=items)
    if k in YAHOO:
        return yahoo(k)
    if k in CBOE:
        return cboe(k)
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
    return bls(os.getenv("FRED_API_KEY")) if k == "BLS" else ecb()


def extend_seed(s, ref, rng):
    dates = [d for d, _ in s["UST"]["history"]]
    levels = dict(zip(YAHOO, [
        25746, 7038, 2484, 24632, 51361, 185, 272, 487, 229, 648, 314, 431, 365,
        148, 55, 47, 153, 122, 161, 46, 81, 115, 49, 42, 84, 79, 108,
        4268, 62, 77.73, 83.33, 3.45, 5.3, 102.6, 1.0704, 161.5, 1.28, .868, .647, 1.444, 3.98, 4.26
    ], strict=True))
    levels.update(VIX9D=17.82, VIX=18.45, VIX3M=20.72, VXN=24.6, VVIX=96.4, SKEW=142.3)
    factors = [rng.gauss(0, .009) for _ in dates]
    for k, price in levels.items():
        rows = {}
        for d, factor in zip(reversed(dates[-85:]), factors):
            rows[d] = round(price, 5)
            if k in EQUITY:
                r = factor+rng.gauss(0, .014 if k in LEADERS else .006)
            elif k in CBOE:
                r = -3*factor+rng.gauss(0, .025)
            else:
                r = rng.gauss(0, .015 if k in COMMODITIES else .004)
            price *= math.exp(-r)
        s[k] = history(rows, keep=60 if k in CBOE else 80)
    for k in PAIRS:
        s[k] = history({d: row[k[3:]]/row[k[:3]] for d, row in s["ECB"]["history"]}, keep=80)
    for k, v in FRED.items():
        if k in MONTHLY:
            def month(i):
                y, m = divmod(2026*12+10-i, 12)
                return str(date(y, m+1, 1))
            s[k] = history({month(i): round(v-132*i if k == "PAYEMS" else v if k in ("UNRATE", "FEDFUNDS")
                                           else v/(1.0023**i), 4) for i in range(18)})
        elif k in QUARTERLY:
            s[k] = history({"2026-07-01": v})
        elif k in WEEKLY:
            rows = {str(date(2026, 12, 16)-timedelta(weeks=i)): round(v*(1+rng.gauss(0, .008)), 4)
                    for i in range(1, 27)}
            s[k] = history(rows | dict(s[k]["history"]))
        elif k in ALTERNATE.values():
            s[k] = s[next(key for key, value in ALTERNATE.items() if value == k)]
        else:
            s[k] = history({d: round(v+(rng.gauss(0, .13) if i and k != "IORB" else 0), 5)
                            for i, d in enumerate(reversed(dates[-32:]))})
    s["RRP"] = history({d: round(.468 if d == dates[-1] else abs(rng.gauss(2, 1)), 4) for d in dates}, keep=160)
    titles = [
        "Fed i koszt pieniądza w USA", "ECB i stopy w strefie euro", "Semiconductors | Chiny i chipy AI",
        "Brent i transport przez cieśninę Hormuz", "Wall Street | przegląd sesji i sektorów",
        "Ukraina i rozmowy o rozejmie", "Cła i handel międzynarodowy",
    ]
    for i, (k, title) in enumerate(zip(news.FEEDS, titles, strict=True)):
        dt = datetime(2026, 12, 18, 19-i, tzinfo=UTC)
        homepage = "https://www."+news.FEEDS[k][1]+"/"
        if k == "CNBC_MARKETS":
            homepage += "markets/"
        item = news.sanitize_item(k, homepage, "Przykład | "+title,
                                  "Wpis testowy offline. Link otwiera stronę wydawcy.", dt)
        s[k] = dict(as_of=str(ref), items=[item])
    s["CNBC_MARKETS"]["items"].append(news.sanitize_item(
        "CNBC_MARKETS", "https://www.cnbc.com/economy/", "Przykład | Inflacja i rynek pracy w USA",
        "Wpis testowy offline. Link otwiera dział gospodarczy.", datetime(2026, 12, 18, 12, tzinfo=UTC)))


def cboe(k):
    url = f"https://cdn.cboe.com/api/global/us_indices/daily_prices/{k}_History.csv"
    lines = fetch(url, "csv", timeout=3, limit=2_000_000).splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip().upper().startswith("DATE,"))
    rows = {}
    for row in csv.DictReader(lines[start:]):
        row = {key.strip().upper(): v for key, v in row.items() if key}
        try:
            d = datetime.strptime(row["DATE"].strip(), "%m/%d/%Y")
            rows[str(d.date())] = number(row.get("CLOSE") or row.get(k) or list(row.values())[-1], .01, 300)
        except (ValueError, TypeError, KeyError):
            continue
    return dict(history(rows, 60, 60), venue="Cboe")


def yahoo(k, period="3mo"):
    symbol = quote(YAHOO[k], safe="")
    for host in ("query1", "query2"):
        if getattr(LANE, "deadline", math.inf)-time.monotonic() < .2:
            raise TimeoutError()
        time.sleep(random.uniform(.06, .14))
        try:
            url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{symbol}?range={period}&interval=1d"
            chart = fetch(url, timeout=2)["chart"]["result"][0]
            zone = ZoneInfo(chart["meta"]["exchangeTimezoneName"])
            values = chart["indicators"]["quote"][0]["close"]
            points = {str(datetime.fromtimestamp(t, zone).date()): round(number(v, .00001, 1e7), 6)
                      for t, v in zip(chart["timestamp"], values) if v is not None}
            return dict(history(points, 50, 80), venue=host)
        except Exception as exc:
            if host == "query2":
                raise
            if getattr(exc, "code", 0) == 429:
                time.sleep(.15)


def frankfurter():
    url = f"https://api.frankfurter.app/{TODAY-timedelta(days=140)}..{TODAY}?from=EUR&to="+",".join(FX)
    rates = fetch(url, timeout=3)["rates"]
    return history({k: {c: number(row[c], .01, 500) for c in FX} | {"EUR": 1.}
                    for k, row in rates.items() if set(FX) <= row.keys()}, 65)


def ttl(k):
    if k in MONTHLY:
        return 75
    if k in QUARTERLY:
        return 150
    if k in WEEKLY or k == "DTWEXBGS":
        return 10
    if k == "BLS":
        return 45
    return 2 if k in ("BTC", "ETH") else 4


def refresh(baseline, previous, status, deadline=None):
    payload, flags = {}, {}
    deadline = deadline or time.monotonic()+10.8

    def load(k):
        old = status.get(k, {})
        reason = "ok"
        try:
            if k in FRED and not os.getenv("FRED_API_KEY"):
                reason = "no_key"
                raise LookupError()
            try:
                value = get_source(k)
            except OSError:
                if k not in FRED or deadline-time.monotonic() < 1:
                    raise
                time.sleep(.15)
                value = get_source(k)
            if value["as_of"] < old.get("as_of", "") and not old.get("seed", True):
                raise ValueError("date regression")
            if k == "RRP" and k in previous and not old.get("seed", True):
                value.update(history(dict(previous[k]["history"]) | dict(value["history"]), keep=160))
            if k in YAHOO and not old.get("seed", True) and old.get("venue") in ("query1", "query2"):
                value.update(history(dict(previous[k]["history"]) | dict(value["history"]), keep=80))
            is_seed = False
        except Exception as error:
            if reason == "ok":
                reason = "HTTP429" if getattr(error, "code", 0) == 429 else type(error).__name__
            is_seed = k not in previous or old.get("seed", True)
            value = baseline[k] if is_seed else previous[k]
        age = (TODAY-date.fromisoformat(value["as_of"])).days
        failed = reason not in ("ok", "no_key")
        payload[k] = value
        flags[k] = dict(as_of=value["as_of"], seed=is_seed, venue=value.get("venue", k),
                        carried_forward=reason != "ok" and not is_seed, stale=age > ttl(k) or age < 0 or is_seed,
                        status=reason, consecutive_failures=old.get("consecutive_failures", 0)+1 if failed else 0,
                        last_success_utc=STAMP if reason == "ok" else old.get("last_success_utc"))

    def lane(keys):
        LANE.deadline = deadline
        for key in keys:
            load(key)

    general = sorted((k for k in baseline if k not in YAHOO),
                     key=lambda k: (0 if k in FRED else 2 if k in news.FEEDS else 1, k))
    stocks = [k for k in YAHOO if k in baseline]

    def extend_lane(keys):
        LANE.deadline = deadline
        for k in keys:
            try:
                extra = yahoo(k, "6mo")
                points = dict(extra["history"]) | dict(payload[k]["history"])
                payload[k].update(history({d: v for d, v in points.items() if d <= payload[k]["as_of"]}, keep=80))
            except (OSError, ValueError, TypeError, LookupError):
                continue

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lane, [group[i::4] for group in (stocks, general) for i in range(4)]))

        # On a cold start, holidays can leave fewer than 61 shared dates in three months.
        if set(LABELS)-{"US2Y", "US10Y"} <= payload.keys() and "UST" in payload:
            basket = basket_for(payload)
            if len(set.intersection(*(set(v) for v in basket.values()))) < 61:
                short = [k for k in stocks if k in basket and flags[k]["status"] == "ok" and len(basket[k]) < 72]
                list(pool.map(extend_lane, [short[i::4] for i in range(4)]))

    def use(k, h, provider):
        if not flags[k]["seed"] and flags[k]["as_of"] >= h["as_of"]:
            return
        payload[k] = dict(h, venue=provider)
        flags[k].update(as_of=h["as_of"], venue=provider, stale=(TODAY-date.fromisoformat(h["as_of"])).days > ttl(k),
                        seed=False, status="fallback", carried_forward=False, last_success_utc=STAMP)

    for k, alt in ALTERNATE.items():
        if k in flags and flags[k]["status"] != "ok" and flags.get(alt, {}).get("status") == "ok":
            use(k, payload[alt], alt)
    missing = [k for k in PAIRS if k in flags and flags[k]["status"] != "ok"]
    if missing:
        LANE.deadline = deadline
        try:
            rates = frankfurter()
        except Exception:
            rates = None
        finally:
            del LANE.deadline
        for k in missing:
            for provider, h in [("Frankfurter", rates), ("ECB", payload["ECB"] if flags.get("ECB", {}).get("status") == "ok" else None)]:
                if h:
                    use(k, history({d: row[k[3:]]/row[k[:3]] for d, row in h["history"]}), provider)
    return payload, flags


def holiday(d):
    # Only Good Friday and observed Juneteenth can affect the mid-month dates here.
    y = d.year
    a, b, c = y % 19, y//100, y % 100
    h = (19*a+b-b//4-(b-(b+8)//25+1)//3+15) % 30
    l = (32+2*(b % 4)+2*(c//4)-h-c % 4) % 7
    n = h+l-7*((a+11*h+22*l)//451)+114
    good_friday = date(y, n//31, n % 31+1)-timedelta(days=2)
    june = date(y, 6, 19)
    return d in (good_friday, june+timedelta(days={5: -1, 6: 1}.get(june.weekday(), 0)))


def opex_dates(start, months=6):
    out = []
    url = "https://www.cboe.com/tradable_products/vix/vix_options/specifications/"
    for i in range(months+1):
        year, m = divmod(start.month-1+i, 12)
        first = date(start.year+year, m+1, 1)
        friday = first+timedelta(days=14+(4-first.weekday()) % 7)
        expiry = friday-timedelta(days=int(holiday(friday)))
        wed = friday-timedelta(days=30)
        vix = wed-timedelta(days=int(holiday(wed) or holiday(friday)))
        if i < months and expiry >= start:
            dt = datetime(expiry.year, expiry.month, expiry.day, 16, tzinfo=NY)
            out.append(event("OPEX", dt, "Monthly OPEX", url))
            if expiry.month % 3 == 0:
                out.append(event("QUAD", dt, "Quad Witching", url))
        if vix >= start:
            out.append(event("VIX_EXP", datetime(vix.year, vix.month, vix.day, 9, 30, tzinfo=NY), "VIX Expiration", url))
    return sorted(out, key=lambda e: e["date_utc"])


def calendar_data(s, expiries):
    official = json.loads((SCRIPTS/"data_seeds/macro_calendar_seed.json").read_text(encoding="utf8"))
    events = official+s["BLS"]["events"]+expiries
    auctions = s["Auctions"]["auctions"]
    announced = {(a["term"], a["auction_date"][:7]) for a in auctions}
    plans = [a for a in tentative_auctions() if (a["term"], a["auction_date"][:7]) not in announced]
    for a in auctions+plans:
        d = datetime.fromisoformat(a["auction_date"]).replace(hour=13, tzinfo=NY)
        provisional = a.get("tentative")
        title = "Aukcja USA "+a["term"]+(" (plan wstępny)" if provisional else " (czas orientacyjny)")
        url = ("https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf" if provisional else
               "https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/")
        events.append(event("UST"+a["term"], d, title, url))
    events = sorted((e for e in events if e["date_utc"] >= STAMP), key=lambda e: e["date_utc"])
    horizon = min(max([(date.fromisoformat(e["date_utc"][:10])-TODAY).days
                       for e in events if e["category"] == k], default=0) for k in ("FOMC", "ECB", "CPI", "NFP"))
    return dict(events=events, horizon_days_remaining=horizon, horizon_warning=horizon < 30,
                sources={"BLS": s["BLS"]})


def pack(records, keys):
    # Share a date axis across instruments, retaining gaps for exact alignment.
    records = {k: dict(list(records[k].items())[-(80 if k in LABELS else 60):]) for k in keys}
    days = sorted(set.union(*(set(records[k]) for k in keys)))
    return dict(dates=days, **{k: [records[k].get(d) for d in days] for k in keys})


def unpack(doc):
    data = doc["data"]
    raw = data.get("sources", {}).copy()
    packed = data.get("history", {})
    if "dates" in packed:
        for k, values in packed.items():
            if k != "dates":
                raw[k] = history({d: v for d, v in zip(packed["dates"], values, strict=True)
                                  if v is not None}, keep=160)
    for row in data.get("items", []):
        k = row["source"]
        raw.setdefault(k, dict(items=[], as_of=doc["source_status"][k]["as_of"]))["items"].append(row)
    return raw


def prehydrate_previous():
    from validate_security_boundary import snapshot
    names = sorted(set(DOMAIN_SOURCES)-{"health", "market_snapshot"})
    previous, flags, matrices = {}, {}, {}

    def hydrate(doc):
        if not doc or doc.get("schema_version") != 2:
            return
        for k, h in unpack(doc).items():
            f = doc["source_status"][k]
            if not f["seed"] and h["as_of"] >= flags.get(k, {}).get("as_of", ""):
                previous[k] = dict(h, venue=f["venue"]) if f["venue"] != k else h
                flags[k] = dict(f, last_success_utc=doc["generated_at_utc"] if not f["carried_forward"] else None)
        for key in ("D20", "D60"):
            matrix = doc["data"].get(key)
            if matrix and not matrix.get("seed") and matrix["as_of"] >= matrices.get(key, {}).get("as_of", ""):
                matrices[key] = matrix

    for name in names:
        doc = read(name)
        if doc.get("schema_version") == 2:
            snapshot(name, canonical(doc))
        hydrate(doc)
    old = read("health").get("source_status", {})
    if os.getenv("GITHUB_ACTIONS") == "true":
        def remote(name):
            try:
                LANE.deadline = time.monotonic()+1.3
                url = "https://rdemb.github.io/dlogic-quant/assets/data/"+name+".json"
                text = fetch(url, "text", timeout=1.3)
                snapshot(name, text)
                return json.loads(text)
            except Exception:
                return None
        with ThreadPoolExecutor(max_workers=6) as pool:
            for doc in pool.map(remote, names):
                if doc:
                    hydrate(doc)
    for k, f in old.items():
        current = flags.setdefault(k, dict(f, seed=True))
        current["consecutive_failures"] = f["consecutive_failures"]
        current["last_success_utc"] = current.get("last_success_utc") or f.get("last_success_utc")
    return previous, flags, matrices


def regime_summary(v):
    score = 100*max(0, min(1, (v["VIX"]-10)/40+.8*(v["VIX9D"]/v["VIX3M"]-.75)+.35*(v["VXN"]/v["VIX"]-1.1)))
    level = sum(score >= bound for bound in (25, 55, 80))
    return dict(vol_state=["CALM", "ELEVATED", "STRESS", "SL-KILLER"][level], score=score)


def ratio_z(records, a, b):
    days = sorted(records[a].keys() & records[b].keys())
    return stats.zscore([records[a][d]/records[b][d] for d in days if records[b][d]], 20)


def compact(k, h):
    if "history" not in h:
        return h
    keep = (140 if k == "RRP" else 85 if k == "UST" else 80 if k in CREDIT else
            27 if k in ("WALCL", "WTREGEN") else 20 if k == "BAMLH0A0HYM2" else 13 if k in MONTHLY else 1)
    return dict(h, history=h["history"][-keep:])


def macro_data(s, records, last, quotes):
    rates = {}
    for term in ("2Y", "10Y"):
        y = [row[term] for row in records["UST"].values()][-21:]
        rates["US"+term] = stdev([100*(b-a) for a, b in zip(y, y[1:])])
    weekly = []
    for day in sorted(records["WALCL"].keys() & records["WTREGEN"].keys()):
        rrp = [v for d, v in records["RRP"].items() if d <= day and
               (date.fromisoformat(day)-date.fromisoformat(d)).days <= 4]
        if rrp:
            weekly.append([day, stats.net_liquidity(records["WALCL"][day], records["WTREGEN"][day], rrp[-1])])
    series = [v for _, v in weekly]
    pulse = {}
    for field, key, lag in [
        ("cpi_yoy_pct", "CPIAUCSL", 12), ("cpi_mom_pct", "CPIAUCSL", 1),
        ("core_cpi_yoy_pct", "CPILFESL", 12), ("core_pce_yoy_pct", "PCEPILFE", 12),
        ("nfp_change_k", "PAYEMS", 1), ("unrate_pct", "UNRATE", 0),
        ("real_gdp_qoq_saar_pct", "A191RL1Q225SBEA", 0), ("fedfunds_pct", "FEDFUNDS", 0)
    ]:
        v = last[key]
        if lag:
            earlier = list(records[key].values())[-lag-1]
            v = v-earlier if key == "PAYEMS" else 100*(v/earlier-1)
        pulse[field] = dict(value=v, source=key, as_of=s[key]["as_of"], ttl_days=ttl(key),
                            frequency="MONTHLY" if key in MONTHLY else "QUARTERLY")
    credit = dict(hy_oas_bp=100*last["BAMLH0A0HYM2"], hy_oas_z20d=stats.zscore(list(records["BAMLH0A0HYM2"].values()), 20),
                  stlfsi4=last["STLFSI4"], nfci=last["NFCI"], credit_etfs={k: quotes[k] for k in CREDIT},
                  hyg_lqd_z20d=ratio_z(records, "HYG", "LQD"))
    return dict(z_basis="Net Fed Liquidity", levels={k: last[k] for k in MACRO if k in last and k not in CREDIT},
                net_liquidity=stats.net_liquidity(last["WALCL"], last["WTREGEN"], last["RRP"]),
                z4w=stats.zscore(series, 4), z13w=stats.zscore(series, 13), macro_pulse=pulse,
                liquidity_history=weekly[-26:], credit_stress=credit, rate_rv_bp=rates,
                auctions=s["Auctions"]["auctions"], sources={k: compact(k, s[k]) for k in MACRO},
                **stats.spreads(last["UST"], last["TIPS"], last["SOFR"], last["IORB"]))


def basket_for(s):
    return {k: ({d: r[k[2:]] for d, r in s["UST"]["history"]} if k in ("US2Y", "US10Y")
                else dict(s[k]["history"])) for k in LABELS}


def assemble(s, flags, matrices=None):
    records = {k: dict(v["history"]) for k, v in s.items() if "history" in v}
    last = {k: list(v.values())[-1] for k, v in records.items()}
    quotes = {}
    for k in list(YAHOO)+CBOE+["BTC", "ETH"]:
        prices = list(records[k].values())
        crypto = k in ("BTC", "ETH")
        quotes[k] = dict(close=last[k], as_of=s[k]["as_of"], spark20=prices[-20:],
                         rv20d=stats.realized_volatility(prices, 20, 365 if crypto else 252),
                         z20d=stats.zscore(prices, 20), dd60d_pct=100*(last[k]/max(prices[-60:])-1),
                         **{f"chg_{n}d_pct": 100*(last[k]/prices[-n-1]-1) for n in (1, 5, 20)})
        if crypto:
            quotes[k].update({f"RV{n}D": stats.realized_volatility(prices, n) for n in (7, 30, 90)})
    for k in EQUITY:
        quotes[k]["rel20d_pct"] = quotes[k]["chg_20d_pct"]-quotes["SPX"]["chg_20d_pct"]

    def group(keys):
        return {k: quotes[k] for k in keys}

    def changes(keys):
        return [quotes[k]["chg_20d_pct"] for k in keys]

    breadth = dict(sectors_pos_1d=sum(quotes[k]["chg_1d_pct"] > 0 for k in SECTORS),
                   sectors_pos_20d=sum(x > 0 for x in changes(SECTORS)),
                   sectors_above_ma20=sum(last[k] > fmean(quotes[k]["spark20"]) for k in SECTORS),
                   mag7_pos_1d=sum(quotes[k]["chg_1d_pct"] > 0 for k in LEADERS[:-1]),
                   def_vs_cyc_20d_pct=fmean(changes(["XLV", "XLP", "XLU"]))-fmean(changes(["XLY", "XLI", "XLF"])),
                   dispersion_20d=stdev(changes(SECTORS)))
    equity = dict(indices=group(INDICES), leaders=group(LEADERS), sectors=group(SECTORS), breadth=breadth,
                  history=pack(records, EQUITY))
    regime = regime_summary(last)
    expiries = [e for e in opex_dates(TODAY) if e["date_utc"] >= STAMP]
    calendar = calendar_data(s, expiries)
    vol = dict(indices=group(CBOE), opex_dates=expiries, history=pack({k: dict(s[k]["history"][-60:]) for k in CBOE}, CBOE),
               term_structure=dict(vix9d_vix_ratio=last["VIX9D"]/last["VIX"], vix_vix3m_ratio=last["VIX"]/last["VIX3M"],
                                   vxn_vix_spread=last["VXN"]-last["VIX"], contango_pct=100*(last["VIX3M"]/last["VIX"]-1),
                                   **regime),
               vrp=dict(spx_iv_rv20_spread=last["VIX"]-quotes["SPX"]["rv20d"],
                        ndx_iv_rv20_spread=last["VXN"]-quotes["NDX"]["rv20d"]))
    macro = macro_data(s, records, last, quotes)
    cross = dict(labels=LABELS, crypto=group(["BTC", "ETH"]), strength=stats.fx_strength(records["ECB"]),
                 fx=last["ECB"], fx_pairs=group(PAIRS+["DXY"]), commodities=group(COMMODITIES),
                 gold_silver_ratio=last["GOLD"]/last["SILVER"], gold_copper_ratio=last["GOLD"]/last["COPPER"],
                 copper_gold_z20d=ratio_z(records, "COPPER", "GOLD"), history=pack(records, [k for k in CROSS if k not in ("ECB", "BTC", "ETH")]),
                 sources={"BTC": s["BTC"], "ETH": s["ETH"], "ECB": dict(s["ECB"], history=s["ECB"]["history"][-21:])})
    for n in (20, 60):
        name = f"D{n}"
        try:
            cross[name] = dict(stats.cross_asset(basket_for(s), n),
                               seed=any(flags[k]["seed"] for k in LABELS if k in flags) or flags["UST"]["seed"])
        except (ValueError, ArithmeticError):
            matrix = (matrices or {}).get(name)
            if not matrix:
                matrix = dict(stats.cross_asset(basket_for(seed()), n), seed=True)
            cross[name] = dict(matrix, carried_forward=True)
    feeds = [k for k in news.FEEDS if not flags[k]["seed"]]
    unique = {item["url"]: item for k in (feeds or news.FEEDS) for item in s[k]["items"]}
    items = sorted(unique.values(), key=lambda i: i["published_utc"], reverse=True)[:35]
    risk = news.risk_summary(items, NOW, sum(flags[k]["status"] == "ok" for k in news.FEEDS))
    summary = {k: v for k, v in macro.items() if k not in ("sources", "liquidity_history", "credit_stress")}
    summary["levels"] = {k: last[k] for k in "UST TIPS SOFR IORB TGA EFFR WALCL WTREGEN RRP WRESBAL STLFSI4".split()}
    summary.update({k: cross[k] for k in ("crypto", "strength", "fx")}, events=calendar["events"][:10],
                   benchmarks={k: {field: quotes[k][field] for field in ("close", "as_of", "chg_1d_pct")}
                               for k in list(INDICES)+["DXY", "EURUSD", "USDPLN", "GOLD", "WTI"]},
                   vol_strip={k: last[k] for k in CBOE}, regime_summary=regime, top_headlines=items[:6],
                   hy_oas_bp=macro["credit_stress"]["hy_oas_bp"], horizon_warning=calendar["horizon_warning"],
                   history={k: s[k]["history"][-20:] for k in ("BTC", "ETH", "UST")})
    return dict(market_snapshot=summary, equities_sectors=equity, options_vol=vol, macro_liquidity=macro,
                cross_asset=cross, news_geo=dict(items=items, risk_summary=risk), calendar=calendar)


def main():
    start = time.monotonic()
    OUT.mkdir(exist_ok=True, parents=True)
    old, status, matrices = prehydrate_previous()
    s, flags = refresh(seed(), old, status, start+10.5)
    # Compute against exactly the same precision used by the next run's cache.
    s = json.loads(canonical(s), parse_float=lambda x: round(float(x), 8))
    payloads = assemble(s, flags, matrices)
    metrics = dict(elapsed_seconds=round(time.monotonic()-start, 3), yahoo_lanes=4, general_lanes=4,
                   total=len(flags), succeeded=sum(f["status"] == "ok" for f in flags.values()),
                   carried=sum(f["carried_forward"] for f in flags.values()), simulated=sum(f["seed"] for f in flags.values()))
    payloads["health"] = dict(pipeline_metrics=metrics)
    pending = {}
    for name, payload in payloads.items():
        data = json.loads(canonical(payload), parse_float=lambda x: round(float(x), 8))
        domain = DOMAIN_SOURCES[name]
        status = flags if name == "health" else {
            k: {key: v for key, v in flags[k].items() if key not in ("consecutive_failures", "last_success_utc")}
            for k in domain}
        seeds = sorted(k for k in status if flags[k]["seed"])
        quality = dict(seed_sources=seeds, simulated_sources=seeds,
                       stale_sources=sorted(k for k in status if flags[k]["stale"]),
                       note="Dane przykładowe" if seeds else "OBSERVE_ONLY")
        doc = dict(schema_version=2, generated_at_utc=STAMP, source_status=status, data_quality=quality,
                   attribution=CREDITS, checksum_sha256=digest(data), data=data, is_seed_fallback=bool(seeds))
        pending[OUT/(name+".json")] = (canonical(doc)+"\n").encode()
    from validate_security_boundary import audit_text
    for path, content in pending.items():
        violations = audit_text("assets/data/"+path.name, content.decode())
        if violations:
            raise ValueError(f"{path.name}: {violations}")
    for path, content in pending.items():
        atomic(path, content)
    print(f"MARKET_PIPELINE=PASS files={len(pending)} {canonical(metrics)}")


if __name__ == "__main__":
    main()
