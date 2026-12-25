"""Migawka danych dla /terminal/. Bez kluczy API i bez wartości zastępczych.

Każde źródło ma własny status: ok, carried (poprzedni udany odczyt z datą) albo missing (brak liczby).
Terminal nigdy nie dostaje danych symulowanych: gdy nie ma odczytu ani kopii, pole ma wartość null.
"""
import csv
import io
import json
import math
import os
import re
import sys
import time
from bisect import bisect_left, bisect_right, insort
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from statistics import NormalDist, linear_regression, mean, median
from urllib.parse import quote, urlencode
from urllib.request import urlopen
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from market_pipeline import update_market_data as base

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT/"terminal/data/snapshot.json"
LIVE = "https://rdemb.github.io/dlogic-quant/terminal/data/snapshot.json"
SCHEMA = "terminal-v3/1"
NY = ZoneInfo("America/New_York")
MAX_DTE = 90
OCC = "https://marketdata.theocc.com/series-search?symbolType=U&symbol=NDX"
SOURCES = {
    "OCC": OCC,
    "VXN": "https://cdn.cboe.com/api/global/us_indices/daily_prices/VXN_History.csv",
    "SOFR": "https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json",
    "SPOT": "https://fred.stlouisfed.org/series/NASDAQ100",
    "CURVE": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10",
    "TAPE": "https://finance.yahoo.com/quote/NQ=F",
    "UNIVERSE": "https://finance.yahoo.com/markets/",
    "CALIBRATION": "https://fred.stlouisfed.org/series/NASDAQ100",
    "FORECAST": "https://fred.stlouisfed.org/series/NASDAQ100",
    "CLOCK": "https://finance.yahoo.com/quote/NQ=F",
    "TURBULENCE": "https://finance.yahoo.com/markets/",
    "SHOCK": "https://finance.yahoo.com/markets/",
    "COT": "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
    "COMPANIES": "https://www.sec.gov/search-filings",
    "GEO": "https://www.gdeltproject.org/",
    "CALENDAR": "https://www.bea.gov/news/schedule",
}
# Trzymiesięczny VIX nosi w FRED identyfikator VXVCLS.
CURVE = "DGS2 DGS10 T10Y2Y VIXCLS VXVCLS VXNCLS SOFR DEXUSEU NASDAQ100 USEPUINDXD".split()
VOLS = "VIX9D VIX VIX3M VXN VVIX SKEW".split()
ZONES = {"^N225": "Asia/Tokyo", "^GDAXI": "Europe/Berlin", "BTC-USD": "UTC", "ETH-USD": "UTC"}
# Raport TFF opisuje kontrakty finansowe, raport Disaggregated towary.
TFF = {"NQ": ("20974+", "Nasdaq 100"), "ES": ("13874+", "S&P 500"), "RTY": ("239742", "Russell 2000"), "EM": ("244042", "Rynki wschodzące"),
       "ZT": ("042601", "Obligacje 2Y"), "ZN": ("043602", "Obligacje 10Y"), "ZB": ("020601", "Obligacje 30Y"), "EUR": ("099741", "Euro"),
       "JPY": ("097741", "Jen"), "DXY": ("098662", "Dolar DXY"), "BTC": ("133741", "Bitcoin"), "VIX": ("1170E1", "VIX")}
DISAGGREGATED = {"GC": ("088691", "Złoto"), "SI": ("084691", "Srebro"), "HG": ("085692", "Miedź"), "CL": ("067651", "Ropa WTI")}
COMPANIES = {"NVDA": 1045810, "AAPL": 320193, "MSFT": 789019, "AMZN": 1018724, "META": 1326801, "GOOGL": 1652044, "TSLA": 1318605}
REVENUE = ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues")
GEO = {"Wojna": "(airstrike OR missile OR invasion)", "Cła i sankcje": "(tariffs OR sanctions)",
       "Ropa i szlaki": "(hormuz OR \"red sea\" OR \"oil supply\")", "Kryzys finansowy": "(\"financial crisis\" OR recession)"}
# Kategoria: numer publikacji w FRED, nazwa w BEA, godzina ET, opis.
RELEASES = {"CPI": (10, None, (8, 30), "inflacja konsumencka"), "NFP": (50, None, (8, 30), "rynek pracy USA"),
            "PPI": (46, None, (8, 30), "ceny producentów"), "JOLTS": (192, None, (10, 0), "wolne etaty"),
            "GDP": (53, "Gross Domestic Product", (8, 30), "PKB USA"),
            "PCE": (54, "Personal Income and Outlays", (8, 30), "dochody, wydatki i inflacja PCE")}
SERIES = re.compile(r"^\s*(\S+)\s+(\d{4})\s+(\d{1,2})\s+(\d{1,2})\s+(\d+)\s+(\d{3})\s+([CP ]*?)\s+(\d+)\s+(\d+)\s+(\d+)\s*$")


# ---------- Kalendarz sesji, niezależny od wersji JavaScript (test porównuje obie) ----------
def nth(year, month, weekday, n):
    first = date(year, month, 1)
    return first+timedelta(days=(weekday-first.weekday()) % 7+7*(n-1))


def closures(year):
    def observed(month, day):
        d = date(year, month, day)
        return d+timedelta(days={5: -1, 6: 1}.get(d.weekday(), 0))

    a, b, c = year % 19, year//100, year % 100
    h = (19*a+b-b//4-(b-(b+8)//25+1)//3+15) % 30
    k = (32+2*(b % 4)+2*(c//4)-h-c % 4) % 7
    n = h+k-7*((a+11*h+22*k)//451)+114
    good_friday = date(year, n//31, n % 31+1)-timedelta(days=2)
    thanksgiving = nth(year, 11, 3, 4)
    closed = {nth(year, 1, 0, 3), nth(year, 2, 0, 3), good_friday, nth(year, 6, 0, 1)-timedelta(days=7),
              observed(6, 19), observed(7, 4), nth(year, 9, 0, 1), thanksgiving, observed(12, 25)}
    new_year = date(year, 1, 1)
    if new_year.weekday() != 5:
        closed.add(new_year+timedelta(days=int(new_year.weekday() == 6)))
    early = {thanksgiving+timedelta(days=1)}
    early.update(d for d in (date(year, 7, 3), date(year, 12, 24)) if d.weekday() < 4)
    return closed, early


def is_session(d):
    return d.weekday() < 5 and d not in closures(d.year)[0]


def close_time(d):
    return 13 if d in closures(d.year)[1] else 16


def eastern(d, hour, minute=0):
    return datetime(d.year, d.month, d.day, hour, minute, tzinfo=NY)


def active_session(now):
    d = now.astimezone(NY).date()
    if is_session(d) and now < eastern(d, close_time(d)):
        return d
    d += timedelta(days=1)
    while not is_session(d):
        d += timedelta(days=1)
    return d


def stamp(moment):
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ---------- Parsery ----------
def parse_occ(text, session):
    """Dokładnie NDX (rozliczenie 09:30 ET) i NDXP (16:00 ET, w skróconą sesję 13:00 ET)."""
    stats, seen, chain = Counter(), set(), {}
    for line in text.splitlines():
        m = SERIES.match(line)
        if not m:
            stats["skipped"] += bool(line.strip())
            continue
        root = m[1]
        if root not in ("NDX", "NDXP"):
            stats["foreign"] += 1
            continue
        try:
            expiry = date(int(m[2]), int(m[3]), int(m[4]))
        except ValueError:
            stats["skipped"] += 1
            continue
        strike = int(m[5])+int(m[6])/1000
        key = (root, expiry, strike)
        if key in seen:
            stats["duplicates"] += 1
            continue
        seen.add(key)
        call, put = int(m[8]), int(m[9])
        settle = eastern(expiry, 9, 30) if root == "NDX" else eastern(expiry, close_time(expiry))
        if settle <= eastern(session, 9, 30) or (expiry-session).days > MAX_DTE or not call+put:
            continue
        stats["single_letter"] += len(m[7].replace(" ", "")) == 1
        chain.setdefault((expiry, root, settle), []).append([strike, call, put])
    stats["rows"] = sum(map(len, chain.values()))
    if stats["rows"] < 100 or not {"NDX", "NDXP"} <= {root for _, root, _ in chain}:
        raise ValueError("incomplete series file")
    return [dict(root=root, expiry=expiry.isoformat(), settle_utc=stamp(settle), rows=sorted(rows))
            for (expiry, root, settle), rows in sorted(chain.items())], dict(stats)


def parse_fred(text):
    rows = {}
    for row in list(csv.reader(io.StringIO(text)))[1:]:
        if len(row) == 2 and row[1] not in ("", "."):
            rows[date.fromisoformat(row[0]).isoformat()] = base.number(row[1], -20, 1e6)
    if not rows:
        raise ValueError("empty series")
    return dict(sorted(rows.items()))


def parse_cboe(text):
    """Pełna historia indeksu Cboe: data i zamknięcie w ostatniej kolumnie."""
    rows = {}
    for row in csv.reader(io.StringIO(text)):
        try:
            rows[datetime.strptime(row[0].strip(), "%m/%d/%Y").date().isoformat()] = base.number(row[-1], .01, 400)
        except (ValueError, IndexError):
            continue
    if len(rows) < 1000:
        raise ValueError("short history")
    return dict(sorted(rows.items()))


def parse_spark(obj, zone, last):
    rows = {}
    for t, v in zip(obj["timestamp"], obj["close"], strict=True):
        d = datetime.fromtimestamp(t, ZoneInfo(zone)).date()
        if v is not None and d <= last and d.weekday() < 5:
            rows[d.isoformat()] = float(f"{base.number(v, 1e-5, 1e7):.6g}")
    return rows


def quarters(rows):
    """Wartości kwartalne z faktów XBRL. Czwarty kwartał to rok minus dziewięć miesięcy."""
    spans = {(date.fromisoformat(r["start"]), date.fromisoformat(r["end"])): r["val"] for r in rows if "start" in r}
    out = {end: v for (start, end), v in spans.items() if 80 <= (end-start).days <= 100}
    for (start, end), v in spans.items():
        if 350 <= (end-start).days <= 380 and end not in out:
            nine = [x for (a, b), x in spans.items() if a == start and 260 <= (b-a).days <= 285]
            if nine:
                out[end] = v-nine[0]
    return out


def growth(facts):
    """Ostatni kwartał wobec tego samego kwartału rok wcześniej, w procentach."""
    q = max((quarters(rows) for rows in facts if rows), key=lambda x: max(x, default=date.min), default={})
    if not q:
        return None, None
    end = max(q)
    year = [v for d, v in q.items() if 350 <= (end-d).days <= 380]
    return end.isoformat(), round(100*(q[end]/year[0]-1), 1) if year and year[0] > 0 else None


# ---------- Kalibracja: ile razy model miał rację ----------
def calibrate(ndx, vols):
    """Sprawdza na pełnej historii, jak często NDX mieścił się w przedziale wyznaczonym przez VXN."""
    vxn = vols["VXN"]
    days = sorted(set(ndx) & set(vxn))
    price, sigma = [ndx[d] for d in days], [vxn[d]/100 for d in days]
    r = [math.log(b/a) for a, b in zip(price, price[1:])]

    def pick(rows, n):
        rows = sorted(rows)
        return [rows[round(i*(len(rows)-1)/(n-1))] for i in range(n)]

    def z(h):
        return [math.log(price[i+h]/price[i])/(sigma[i]*math.sqrt(h/252)) for i in range(len(price)-h)]

    def inside(rows, k=1):
        return round(mean(abs(x) <= k for x in rows), 4)
    cover = {}
    for h in (1, 5, 21):
        rows = z(h)
        pit = [0]*20
        for x in rows:
            pit[min(19, int(20*.5*(1+math.erf(x/math.sqrt(2)))))] += 1
        # Okna dłuższe niż dzień nachodzą na siebie, więc niezależnych jest h razy mniej.
        cover[h] = dict(n=len(rows)//h, one=inside(rows), two=inside(rows, 2), sd=round(math.sqrt(mean(x*x for x in rows)), 3),
                        halves=[inside(rows[:len(rows)//2]), inside(rows[len(rows)//2:])],
                        q=[round(x, 3) for x in pick(rows, 101)], pit=[round(20*x/len(rows), 3) for x in pit])

    def memory(x):
        m = mean(x)
        d = sum((a-m)**2 for a in x)
        return [round(sum((a-m)*(b-m) for a, b in zip(x, x[k:]))/d, 4) for k in range(1, 61)]

    rv20 = {days[i]: 100*math.sqrt(252*mean(x*x for x in r[i-20:i])) for i in range(20, len(days))}
    ranks = {"VIX": vols["VIX"], "VXN": vxn, "VVIX": vols["VVIX"], "SKEW": vols["SKEW"], "RV20": rv20,
             "TERM": {d: vols["VIX"][d]/v for d, v in vols["VIX3M"].items() if d in vols["VIX"]},
             "PREMIUM": {d: vxn[d]-v for d, v in rv20.items()}}
    ranks = {k: [float(f"{x:.4g}") for x in pick([v for d, v in rows.items() if d >= days[0]], 101)] for k, rows in ranks.items()}
    logv = [math.log(v) for v in sigma]
    slope = linear_regression(logv[:-1], logv[1:]).slope
    return dict(as_of=days[-1], since=days[0], n=len(days), cover=cover,
                memory=dict(ret=memory(r), size=memory([abs(x) for x in r]), noise=round(1.96/math.sqrt(len(r)), 4)),
                ranks=ranks, halflife=round(math.log(.5)/math.log(slope), 1))


# ---------- Silnik prognozy: zakres, który poprawia się na własnych pomyłkach ----------
# Od tego dnia reguły silnika się nie zmieniają, więc późniejsze wyniki są testem do przodu.
FROZEN = "2026-12-24"
HORIZONS = (1, 5, 21)
STEP, LIMIT, BURN = .01, .5, 504
# Gęstsze kwantyle w ogonach: dalekie krachy mają zostać rzadkie także po interpolacji.
TAIL = [0, .0005, .001, .002, .003, .005, .0075, .01, .015, .02, .03, .04]
GRID = TAIL+[i/100 for i in range(5, 96)]+[round(1-u, 4) for u in reversed(TAIL)]
LEVELS = [i/100 for i in range(1, 100)]
GAUSS = [NormalDist().inv_cdf(u) for u in LEVELS]


def solve(a, b):
    """Układ równań metodą Gaussa z wyborem elementu głównego."""
    n, m = len(b), [[*row, y] for row, y in zip(a, b, strict=True)]
    for i in range(n):
        p = max(range(i, n), key=lambda k: abs(m[k][i]))
        m[i], m[p] = m[p], m[i]
        for k in range(i+1, n):
            f = m[k][i]/m[i][i]
            m[k] = [x-f*y for x, y in zip(m[k], m[i])]
    x = [0.]*n
    for i in reversed(range(n)):
        x[i] = (m[i][n]-sum(m[i][k]*x[k] for k in range(i+1, n)))/m[i][i]
    return x


def fit_variance(rows, y, start):
    """Regresja gamma z łącznikiem logarytmicznym. Minimalizuje błąd QLIKE prognozy wariancji."""
    size, b = len(start), list(start)
    gram = [[sum(r[i]*r[j] for r in rows) for j in range(size)] for i in range(size)]
    for _ in range(40):
        pull = [0.]*size
        for r, v in zip(rows, y):
            e = v*math.exp(-sum(c*x for c, x in zip(b, r)))-1
            for i in range(size):
                pull[i] += r[i]*e
        move = [max(-1, min(1, d)) for d in solve(gram, pull)]
        b = [c+d for c, d in zip(b, move)]
        if max(map(abs, move)) < 1e-7:
            break
    return b


def quantile(ordered, u):
    """Kwantyl z liniową interpolacją z posortowanej listy."""
    at = u*(len(ordered)-1)
    i = min(int(at), len(ordered)-2)
    return ordered[i]+(at-i)*(ordered[i+1]-ordered[i])


def crps(quantiles, x):
    """Błąd całego rozkładu: średnia strata kwantylowa z 99 poziomów."""
    return 2*mean((u if x >= q else u-1)*(x-q) for u, q in zip(LEVELS, quantiles))


def robust_t(gap, lag):
    """Statystyka t średniej różnicy z poprawką Neweya-Westa na nachodzące okna."""
    n, m = len(gap), mean(gap)
    x = [v-m for v in gap]
    s = sum(v*v for v in x)/n
    for k in range(1, lag+1):
        s += 2*(1-k/(lag+1))*sum(a*b for a, b in zip(x[k:], x))/n
    return round(m/math.sqrt(s/n), 1) if s > 0 else None


def forecast(ndx, vxn, ohlc):
    """Prognoza rozkładu NDX. Każdy dzień oceniamy wyłącznie na podstawie tego, co było wtedy znane.

    Skala dnia to exp(b0 + b1 ln VXN + b2 ln RV5) dopasowana raz w roku na danych sprzed tego roku. Kształt to przeszłe
    reszty bez średniej, więc prognoza nie wskazuje kierunku. Skala rośnie po pudle i maleje po trafieniu (Gibbs i Candes, 2021).
    """
    every = sorted(ndx)
    place, close = {d: i for i, d in enumerate(every)}, [ndx[d] for d in every]
    r = [0.]+[math.log(b/a) for a, b in zip(close, close[1:])]
    total = [0.]
    for x in r:
        total.append(total[-1]+x*x)

    def realized(i, n):
        return math.sqrt(252*(total[i+1]-total[i+1-n])/n)
    days = [d for d in sorted(set(ndx) & set(vxn)) if place[d] >= 5]
    at = [place[d] for d in days]
    level = [vxn[d]/100 for d in days]
    rows = [(1., math.log(v), math.log(max(realized(i, 5), .01))) for v, i in zip(level, at)]
    years = [int(d[:4]) for d in days]
    out, issued, race = {}, {}, None
    for h in HORIZONS:
        root = math.sqrt(h/252)
        known = sum(i+h < len(every) for i in at)
        result = [math.log(close[i+h]/close[i]) for i in at[:known]]
        target = [252*(total[i+h+1]-total[i+1])/h for i in at[:known]]
        sigma, b = [None]*len(days), [0., 2., 0.]
        for year in range(years[0]+4, years[-1]+1):
            cut = years.index(year)
            train = [j for j in range(cut) if at[j]+h <= at[cut]-1]
            b = fit_variance([rows[j] for j in train], [target[j] for j in train], b)
            for j in range(cut, len(days)):
                if years[j] != year:
                    break
                sigma[j] = math.exp(sum(c*x for c, x in zip(b, rows[j]))/2)*root
        first = next(j for j, s in enumerate(sigma) if s)
        past, high, low = [], [], []
        drift, scale, ready, score, pit = 0., 0., first, [], [0]*20
        bands, touch = {}, {x: [0, 0, 0, 0] for x in (.5, 1, 1.5)}
        for j in range(first, len(days)):
            # Najpierw rozliczamy prognozy, których wynik dzisiaj poznaliśmy.
            while ready < known and at[ready]+h <= at[j]:
                z = result[ready]/sigma[ready]
                if ready in bands:
                    lo, hi = bands[ready][:2]
                    scale = max(-LIMIT, min(LIMIT, scale+STEP*((not lo < result[ready] < hi)-.32)))
                insort(past, z)
                drift += (z-drift)/len(past)
                span = [ohlc.get(every[at[ready]+k]) for k in range(1, h+1)] if ohlc else [None]
                if all(span):
                    # Najwyższy i najniższy punkt okna po odjęciu średniego dryfu.
                    base_, lean = close[at[ready]], drift*sigma[ready]/h
                    insort(high, max(math.log(p[0]/base_)-lean*k for k, p in enumerate(span, 1))/sigma[ready])
                    insort(low, min(math.log(p[1]/base_)-lean*k for k, p in enumerate(span, 1))/sigma[ready])
                ready += 1
            if len(past) < BURN:
                continue
            size = math.exp(scale)*sigma[j]
            bands[j] = [size*(quantile(past, u)-drift) for u in (.16, .84, .025, .975)]
            if h == 1:
                issued[days[j]] = size
            if j >= known:
                continue
            x, plain = result[j], level[j]*root
            own = [size*(quantile(past, u)-drift) for u in LEVELS]
            pit[min(19, int(20*bisect_right(past, x/size+drift)/len(past)))] += 1
            score.append((j, bands[j][0] < x < bands[j][1], bands[j][2] < x < bands[j][3], crps(own, x), crps([plain*g for g in GAUSS], x), abs(x) < plain))
            if len(high) > BURN and j % h == 0 and all(span := [ohlc.get(every[at[j]+k]) for k in range(1, h+1)]):
                top, bottom = (math.log(f(p[i] for p in span)/close[at[j]]) for i, f in ((0, max), (1, min)))
                for k, sums in touch.items():
                    # Góra i dół razem, więc wynik nie zależy od kierunku.
                    sums[0] += (top >= k*size)+(bottom <= -k*size)
                    sums[1] += 1-bisect_right(high, k)/len(high)+bisect_right(low, -k)/len(low)
                    sums[2] += 4*(1-NormalDist().cdf(k*size/plain))
                    sums[3] += 2
        gap = [g-e for *_, e, g, _ in score]
        fresh = [s for s in score if days[s[0]] >= FROZEN]
        out[h] = dict(size=round(size, 6), q=[round(size*(quantile(past, u)-drift), 5) for u in GRID],
                      hi=[round(size*quantile(high, u), 5) for u in GRID] if len(high) > BURN else None,
                      lo=[round(size*quantile(low, u), 5) for u in GRID] if len(low) > BURN else None,
                      n=len(score), since=days[score[0][0]], one=round(mean(s[1] for s in score), 4), two=round(mean(s[2] for s in score), 4),
                      plain=round(mean(s[5] for s in score), 4), last=[sum(s[1] for s in score[-250:]), len(score[-250:])], live=[sum(s[1] for s in fresh), len(fresh)],
                      pit=[round(20*v/len(score), 3) for v in pit],
                      gain=round(1-mean(s[3] for s in score)/mean(s[4] for s in score), 4), t=robust_t(gap, max(10, 2*h)),
                      touch=[dict(x=k, real=round(a/n, 3), own=round(b_/n, 3), plain=round(c/n, 3)) for k, (a, b_, c, n) in touch.items() if n],
                      trail=[[every[at[j]+h], *(round(close[at[j]]*math.exp(v), 1) for v in bands[j][:2])] for j in list(bands)[-60-h:] if j < known])
        if h == 5:
            race = tournament(score, days, level, [realized(i, 20) if i >= 20 else None for i in at], [realized(i, 5) for i in at], result, at, h)
    # Dzienne maksimum, minimum i zamknięcie z ostatnich sesji rozliczają zapieczętowane zapowiedzi.
    bars = [[d, *(round(v, 2) for v in ohlc[d])] for d in every[-30:] if d in ohlc] if ohlc else []
    return dict(as_of=days[-1], frozen=FROZEN, u=GRID, h=out, race=race, bars=bars), issued


def tournament(score, days, level, month, week, result, at, h):
    """Te same okna bez wspólnych sesji dla czterech metod. Ostatnia szuka stu najbardziej podobnych dni z przeszłości."""
    root, table = math.sqrt(h/252), {k: [] for k in ("own", "vxn", "rv", "twin")}
    traits = [tuple(map(math.log, (v, m, max(w, .01)))) if m else None for v, m, w in zip(level, month, week)]
    for j, one, two, own, plain, inside in score[::h]:
        x = result[j]
        table["own"].append((own, one, two))
        table["vxn"].append((plain, inside, abs(x) < 1.96*level[j]*root))
        table["rv"].append((crps([month[j]*root*g for g in GAUSS], x), abs(x) < month[j]*root, abs(x) < 1.96*month[j]*root))
        a, b, c = traits[j]
        near = sorted(((p[0]-a)**2+(p[1]-b)**2+(p[2]-c)**2, k) for k, p in enumerate(traits[:j]) if p and at[k]+h <= at[j])[:100]
        found = sorted(result[k] for _, k in near)
        shift = mean(found)
        q = [quantile(found, u)-shift for u in LEVELS]
        table["twin"].append((crps(q, x), q[15] < x < q[83], quantile(found, .025)-shift < x < quantile(found, .975)-shift))
    base_ = [row[0] for row in table["vxn"]]
    return dict(n=len(base_), rows=[dict(id=k, crps=round(1e4*mean(r[0] for r in rows), 1), gain=round(1-mean(r[0] for r in rows)/mean(base_), 4),
                                         t=None if k == "vxn" else robust_t([g-r[0] for g, r in zip(base_, rows)], 0),
                                         one=round(mean(r[1] for r in rows), 3), two=round(mean(r[2] for r in rows), 3)) for k, rows in table.items()])


# ---------- Doba NQ: kiedy rynek naprawdę się rusza ----------
# Tyle ostatnich sesji ustala, jak szeroki jest ruch w danej godzinie wobec prognozy dnia.
RECENT = 120


def parse_bars(obj, now):
    chart = obj["chart"]["result"][0]
    quote = chart["indicators"]["quote"][0]
    days = {}
    done = now.astimezone(NY)-timedelta(hours=17)
    for t, first, last in zip(chart["timestamp"], quote["open"], quote["close"], strict=True):
        if first and last:
            moment = datetime.fromtimestamp(t, NY)
            # Doba kontraktu zaczyna się o 18:00 ET poprzedniego dnia.
            minute = (moment.hour*60+moment.minute-1080) % 1440
            days.setdefault(moment.date()+timedelta(days=moment.hour >= 18), {})[minute] = (first, last)
    return {d: rows for d, rows in sorted(days.items()) if d <= done.date() and is_session(d) and close_time(d) == 16}


def clock(hourly, fine, issued):
    """Udział każdej półgodziny w wariancji doby. Godziny z dwóch lat, podział godziny na pół ze świec 5 minut."""
    order = sorted(issued)

    def size(d):
        """Prognoza z poprzedniego dnia, czyli skala, której ten dzień jeszcze nie znał."""
        i = bisect_right(order, (d-timedelta(days=1)).isoformat())
        return issued[order[i-1]] if i else None

    def shares(days, width, need):
        # Dzielimy przez prognozę, a nie przez sumę dnia, bo suma zaniża najgorętsze godziny.
        table = []
        for d, rows in days.items():
            if len(rows) >= need and (scale := size(d)):
                table.append([sum((math.log(rows[m][1]/rows[m][0])/scale)**2 for m in range(k, k+width, 5) if m in rows) for k in range(0, 1380, width)])
        # Najbardziej skrajny 1% dni przycinamy, aby jeden dzień nie ustawiał całej doby.
        part = [mean(min(v, cap) for v in c) for c in zip(*table) for cap in [quantile(sorted(c), .99)]] if len(table) > 1 else [0]
        return [v/(sum(part) or 1) for v in part], len(table)
    hours, n = shares(hourly, 60, 22)
    halves, m = shares(fine, 30, 260)
    if n < 250 or m < 30:
        raise ValueError("not enough sessions")
    split = [hours[i//2]*halves[i]/((halves[i-i % 2]+halves[i-i % 2+1]) or 1) for i in range(46)]
    split = [v/sum(split) for v in split]
    # Ruch w jednostkach prognozy z poprzedniego dnia i pierwiastka z udziału: osobno dla godziny i dla drogi do 16:00 ET.
    single, rest = [[] for _ in range(23)], [[] for _ in range(22)]
    for d, rows in hourly.items():
        scale = size(d)
        if not scale or 1260 not in rows:
            continue
        for k in range(23):
            if 60*k in rows:
                first, last = rows[60*k]
                for table, end, part in ((single, last, split[2*k:2*k+2]), (rest, rows[1260][1], split[2*k:44])):
                    if k < len(table):
                        table[k].append(abs(math.log(end/first))/(scale*math.sqrt(sum(part))))
    if min(map(len, single)) < 200:
        raise ValueError("no matching forecasts")

    def limit(rows):
        return quantile(sorted(rows[-RECENT:]), .68)

    def walk(table):
        # Każdy dzień oceniamy współczynnikiem z wcześniejszych sesji.
        return round(mean(c[i] < limit(c[:i]) for c in table for i in range(RECENT+30, len(c))), 3)
    return dict(as_of=max(hourly).isoformat(), sessions=n, fine=m, recent=RECENT, share=[round(v, 5) for v in split],
                hour=[round(limit(c), 3) for c in single], rest=[round(limit(c), 3) for c in rest], check=[walk(single), walk(rest)])


# ---------- Turbulencja: czy dzień był zwykły ----------
def turbulence(rows, days, names, window=500, keep=250):
    """Kwadrat odległości Mahalanobisa (Kritzman i Li, 2010): jak nietypowy był układ ruchów wszystkich rynków naraz.

    Macierz kowariancji pochodzi z 500 wcześniejszych sesji, odświeża się co 21 sesji i jest w 10% ściągnięta do przekątnej.
    """
    size, out, base_, whole = len(names), [], None, None
    for i in range(window, len(rows)):
        if base_ is None or (i-window) % 21 == 0:
            part = list(zip(*rows[i-window:i]))
            part = [[v-m for v in c] for c, m in zip(part, map(mean, part))]
            base_ = [[sum(map(float.__mul__, a, b))/window*(1 if p == q else .9) for q, b in enumerate(part)] for p, a in enumerate(part)]
        whole = [x*y/size for x, y in zip(rows[i], solve(base_, rows[i]))]
        out.append(sum(whole))
    order, top = sorted(out), sorted(range(size), key=lambda k: -whole[k])[:3]
    return dict(as_of=days[-1], n=len(out), markets=size, top=[names[k] for k in top],
                rows=[[d, round(bisect_left(order, v)/len(out), 3)] for d, v in list(zip(days[window:], out))[-keep:]])


def shock(rows, days, window=250, nu=7):
    """Jak dobrze regresja z 250 sesji zapowiada resztę rynków, gdy znamy ruch jednego z nich.

    Szerokość zakresu rośnie z siłą wstrząsu tak, jak w rozkładzie t Studenta: pierwiastek z (nu - 2 + z^2) / (nu - 1).
    Stałą k ustala pierwsza połowa sesji, a trafienia liczymy wyłącznie na drugiej.
    """
    size, half, seen = len(rows[0]), window+(len(rows)-window)//2, []
    every, bins, sure = range(size), [[0, 0, 0] for _ in range(3)], [0, 0]
    cov = [[sum(r[i]*r[j] for r in rows[:window]) for j in every] for i in every]
    k = None
    for t in range(window, len(rows)):
        now = rows[t]
        if t == half:
            k = quantile(sorted(seen), .68)
        for i in every:
            own = cov[i][i]
            z2 = window*now[i]**2/own
            stretch, box = math.sqrt((nu-2+z2)/(nu-1)), bins[min(2, int(math.sqrt(z2)))]
            for j in every:
                if i == j:
                    continue
                beta = cov[i][j]/own
                rest = math.sqrt(max(cov[j][j]-beta*cov[i][j], 1e-18)/window)
                gap = abs(now[j]-beta*now[i])/rest
                if k is None:
                    seen.append(gap/stretch)
                    continue
                box[0] += 1
                box[1] += gap < k*stretch
                box[2] += gap < 1
                if abs(beta*now[i]) > k*stretch*rest:
                    sure[0] += 1
                    sure[1] += beta*now[i]*now[j] > 0
        old = rows[t-window]
        for i in every:
            for j in every:
                cov[i][j] += now[i]*now[j]-old[i]*old[j]
    return dict(as_of=days[-1], nu=nu, k=round(k, 4), window=window, markets=size, sessions=len(rows)-half,
                check=[dict(n=n, hit=round(a/n, 3), plain=round(b/n, 3)) for n, a, b in bins if n], sign=round(sure[1]/sure[0], 3) if sure[0] else None)


def event_power(ndx, dates):
    """Mediana ruchu NDX w dniu publikacji wobec mediany wszystkich sesji z tego samego okresu."""
    days = sorted(ndx)
    first = next((i for i, d in enumerate(days) if d >= min(dates)), len(days))
    days = days[max(0, first-1):]
    r = {b: abs(math.log(ndx[b]/ndx[a])) for a, b in zip(days, days[1:])}
    hit = [r[d] for d in dates if d in r]
    return dict(x=round(median(hit)/median(r.values()), 2), n=len(hit), since=min(dates)) if len(hit) >= 8 else None


def parse_tape(obj, now):
    """Zasięg i wolumen NQ w przedziałach 5 minut wobec tej samej minuty 20 poprzednich sesji."""
    chart = obj["chart"]["result"][0]
    quote = chart["indicators"]["quote"][0]
    days = {}
    for t, high, low, volume in zip(chart["timestamp"], quote["high"], quote["low"], quote["volume"], strict=True):
        moment = datetime.fromtimestamp(t, NY)
        minute = moment.hour*60+moment.minute
        d = moment.date()
        if None in (high, low, volume) or not 570 <= minute < 60*close_time(d) or not is_session(d):
            continue
        days.setdefault(d, {})[minute] = (round(high-low, 2), volume)
    done = sorted(d for d in days if now >= eastern(d, close_time(d)) and len(days[d]) >= 40)
    if len(done) < 21:
        raise ValueError("not enough sessions")
    current, bins = done[-1], []
    for minute, (span, volume) in sorted(days[current].items()):
        past = [days[d][minute] for d in done[:-1] if minute in days[d]][-20:]
        if len(past) == 20:
            bins.append([f"{minute//60:02d}:{minute % 60:02d}", sum(r >= span for r, _ in past),
                         sum(v >= volume for _, v in past), span, volume])
    return dict(as_of=current.isoformat(), sessions=20, minutes=5, bins=bins)


# ---------- Pobieranie ----------
def get_occ(now):
    session = active_session(now)
    chain, stats = parse_occ(base.fetch(OCC, "text", timeout=25, limit=8_000_000), session)
    # Plik OCC nie podaje daty stanu, więc uczciwą datą jest dzień pobrania.
    return dict(as_of=now.astimezone(NY).date().isoformat(), session=session.isoformat(), chain=chain, stats=stats)


def get_latest(history):
    return dict(as_of=history["as_of"], value=history["history"][-1][1])


def fred(name, start):
    """Publiczny CSV z FRED. Serwer zrywa połączenia z własnym nagłówkiem, więc zostaje domyślny nagłówek Pythona."""
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={name}&cosd={start}"
    for attempt in range(3):
        try:
            with urlopen(url, timeout=15) as response:
                return parse_fred(response.read(4_000_000).decode("utf-8-sig"))
        except OSError:
            if attempt == 2:
                raise
            time.sleep(1+attempt)


def cboe(name):
    url = f"https://cdn.cboe.com/api/global/us_indices/daily_prices/{name}_History.csv"
    return parse_cboe(base.fetch(url, "text", timeout=15, limit=2_000_000))


def get_curve(now):
    start = (now-timedelta(days=372)).date()

    def one(name):
        return fred(name, start)
    with ThreadPoolExecutor(max_workers=3) as pool:
        series = dict(zip(CURVE, pool.map(one, CURVE), strict=True))
    days = sorted(set().union(*series.values()))
    return dict(as_of=max(series["DGS10"]), dates=days, series={k: [v.get(d) for d in days] for k, v in series.items()})


def finished(now):
    """Ostatni dzień kalendarza, którego sesja już się zakończyła."""
    today = now.astimezone(NY).date()
    return today if is_session(today) and now >= eastern(today, close_time(today)) else today-timedelta(days=1)


def candles(symbol, now, interval, days):
    query = dict(interval=interval, includePrePost="true", period1=int((now-timedelta(days=days)).timestamp()), period2=int(now.timestamp()))
    return base.fetch(f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}?"+urlencode(query), timeout=20, limit=8_000_000)


def parse_daily(obj, last):
    """Dzienne maksimum, minimum i zamknięcie indeksu. Potrzebne, aby zmierzyć szansę dotknięcia poziomu."""
    result = obj["chart"]["result"][0]
    prices, rows = result["indicators"]["quote"][0], {}
    for t, high, low, close in zip(result["timestamp"], prices["high"], prices["low"], prices["close"], strict=True):
        d = datetime.fromtimestamp(t, NY).date()
        if None not in (high, low, close) and d <= last:
            rows[d.isoformat()] = (max(high, close), min(low, close), close)
    if len(rows) < 1000:
        raise ValueError("short history")
    return rows


def get_series(now):
    """Pięć lat zamknięć wszystkich rynków. Tylko zakończone sesje, bez świec w toku."""
    symbols, series, last = [*base.YAHOO.items(), ("BTC", "BTC-USD"), ("ETH", "ETH-USD")], {}, finished(now)
    for i in range(0, len(symbols), 18):
        part = dict(symbols[i:i+18])
        url = "https://query1.finance.yahoo.com/v8/finance/spark?"+urlencode(
            dict(symbols=",".join(part.values()), range="5y", interval="1d"))
        found = base.fetch(url, timeout=20, limit=8_000_000)
        for name, symbol in part.items():
            zone = ZONES.get(symbol, "Europe/London" if symbol.endswith("=X") else "America/New_York")
            if symbol in found and len(rows := parse_spark(found[symbol], zone, last)) >= 120:
                series[name] = rows
        time.sleep(.5)
    if len(series) < 25 or "NDX" not in series:
        raise ValueError("incomplete universe")
    return series


def get_universe(series, vols):
    """Ostatni rok trafia do migawki, a dłuższa historia służy tylko do obliczeń."""
    last = max(series["NDX"])
    start = (date.fromisoformat(last)-timedelta(days=366)).isoformat()
    days = sorted(d for d in set().union(*series.values()) if d >= start and is_session(date.fromisoformat(d)))
    return dict(as_of=last, dates=days, series={k: [rows.get(d) for d in days] for k, rows in {**series, **vols}.items()})


def aligned(series):
    """Zwroty z ostatnią znaną ceną w lukach. Dzień, w którym zamknięcie ma mniej niż 70% rynków, jeszcze trwa."""
    names, last, rows, days, before = sorted(series), {}, [], [], None
    for d in sorted(d for d in set().union(*series.values()) if is_session(date.fromisoformat(d))):
        fresh = {k: series[k][d] for k in names if d in series[k]}
        last.update(fresh)
        if len(fresh) < .7*len(names) or len(last) < len(names):
            continue
        now = [last[k] for k in names]
        if before:
            rows.append([math.log(a/b) for a, b in zip(now, before)])
            days.append(d)
        before = now
    return rows, days, names


def get_cot(now):
    """Pozycje netto w procentach otwartych pozycji, trzy lata raportów CFTC."""
    start = (now-timedelta(days=3*365)).date().isoformat()

    def rows(dataset, contracts, fields):
        codes = ",".join(f"'{code}'" for code, _ in contracts.values())
        query = {"$select": ",".join(["cftc_contract_market_code", "report_date_as_yyyy_mm_dd", "open_interest_all", *fields]),
                 "$where": f"cftc_contract_market_code in({codes}) and report_date_as_yyyy_mm_dd >= '{start}'",
                 "$order": "report_date_as_yyyy_mm_dd", "$limit": 20000}
        found = base.fetch(f"https://publicreporting.cftc.gov/resource/{dataset}.json?"+urlencode(query), timeout=30, limit=12_000_000)
        out = {k: {} for k in contracts}
        names = {code: k for k, (code, _) in contracts.items()}
        for r in found:
            if total := float(r["open_interest_all"]):
                net = [float(r[a])-float(r[b]) for a, b in zip(fields[::2], fields[1::2])]
                out[names[r["cftc_contract_market_code"]]][r["report_date_as_yyyy_mm_dd"][:10]] = (total, net)
        return out
    funds = rows("gpe5-46if", TFF, ["asset_mgr_positions_long", "asset_mgr_positions_short", "lev_money_positions_long",
                                    "lev_money_positions_short", "dealer_positions_long_all", "dealer_positions_short_all"])
    goods = rows("72hh-3qpy", DISAGGREGATED, ["m_money_positions_long_all", "m_money_positions_short_all"])
    labels = {k: name for k, (_, name) in {**TFF, **DISAGGREGATED}.items()}
    board = []
    for k, table in {**funds, **goods}.items():
        # Stały mianownik: przy rolowaniu kontraktów liczba otwartych pozycji skacze i udawałaby przepływ.
        size = median([total for total, _ in table.values()][-52:]) if table else 0
        if size and (move := weekly({d: round(100*sum(net[:2])/size, 2) for d, (_, net) in table.items()})):
            totals = {d: total for d, (total, _) in table.items()}
            board.append(dict(id=k, name=labels[k], turn=round(totals[move["as_of"]]/totals[move.pop("before")]-1, 3), **move))
    markets = {k: dict(name=labels[k], dates=list(funds[k]), **{g: [round(100*net[i]/total, 2) for total, net in funds[k].values()] for i, g in enumerate(("am", "lev", "dealer"))})
               for k in ("NQ", "ES") if len(funds[k]) > 50}
    if "NQ" not in markets or len(board) < 8:
        raise ValueError("incomplete report")
    return dict(as_of=markets["NQ"]["dates"][-1], markets=markets, board=board)


def weekly(net):
    """Zmiana pozycji netto przez 7 dni w odchyleniach standardowych takich zmian z całej próby."""
    days = sorted(net)
    pairs = []
    for i, d in enumerate(days):
        before = [x for x in days[:i] if 5 <= (date.fromisoformat(d)-date.fromisoformat(x)).days <= 9]
        if before:
            week = min(before, key=lambda x: abs((date.fromisoformat(d)-date.fromisoformat(x)).days-7))
            pairs.append((d, net[d], net[week], week))
    if len(pairs) < 50 or pairs[-1][0] != days[-1]:
        return None
    sd = math.sqrt(mean((a-b)**2 for _, a, b, _ in pairs))
    _, now, was, week = pairs[-1]
    return dict(as_of=days[-1], before=week, now=now, was=was, z=round((now-was)/sd, 2)) if sd else None


def get_companies(now):
    def one(name, cik):
        filings = base.fetch(f"https://data.sec.gov/submissions/CIK{cik:010d}.json", timeout=15, limit=6_000_000)["filings"]["recent"]
        table = list(zip(filings["form"], filings["items"], map(date.fromisoformat, filings["filingDate"]),
                         filings["accessionNumber"], filings["primaryDocument"], strict=True))
        early = [(d, a.replace("-", ""), doc) for form, items, d, a, doc in table if form == "8-K" and "2.02" in items]
        # Ten sam kod 2.02 noszą też komunikaty o dostawach. Wyniki to ostatni taki komunikat przed raportem okresowym.
        reports = []
        for form, _, d, *_ in table:
            before = [x for x in early if 0 <= (d-x[0]).days <= 45] if form in ("10-Q", "10-K") else []
            if before:
                reports.append(max(before))

        def fact(tag):
            time.sleep(.15)
            try:
                url = f"https://data.sec.gov/api/xbrl/companyconcept/CIK{cik:010d}/us-gaap/{tag}.json"
                return base.fetch(url, timeout=15, limit=6_000_000)["units"]["USD"]
            except OSError:
                return []
        quarter, revenue = growth([fact(tag) for tag in REVENUE])
        _, income = growth([fact("NetIncomeLoss")])
        filed, accession, doc = max(reports)
        # Spółki trzymają rytm: następne wyniki wypadają około 52 tygodni po tych sprzed roku.
        ahead = [d+timedelta(days=364) for d, *_ in reports if d+timedelta(days=364) > now.date()]
        return dict(sym=name, quarter=quarter, revenue_yoy=revenue, income_yoy=income, next_est=min(ahead).isoformat() if ahead else None,
                    filing=dict(date=filed.isoformat(), url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/{doc}"))
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(one, COMPANIES, COMPANIES.values()))
    return dict(as_of=max(r["filing"]["date"] for r in rows), rows=rows)


def parse_gdelt(obj):
    days = {}
    for point in obj["timeline"][0]["data"]:
        days.setdefault(datetime.strptime(point["date"][:8], "%Y%m%d").date().isoformat(), []).append(point["value"])
    if len(days) < 30:
        raise ValueError("short timeline")
    return [[d, round(mean(v), 4)] for d, v in sorted(days.items())][:-1]


def get_geo(old):
    """Udział tematu w światowych mediach. GDELT przyjmuje jedno zapytanie na 5 sekund."""
    themes, fresh = dict((old.get("data", {}).get("GEO") or {}).get("themes", {})), 0
    deadline = time.monotonic()+75
    for i, (name, query) in enumerate(GEO.items()):
        if i:
            time.sleep(6)
        url = "https://api.gdeltproject.org/api/v2/doc/doc?"+urlencode(
            dict(query=query, mode="timelinevol", format="json", timespan="6m"), quote_via=quote)
        for attempt in range(2):
            if time.monotonic() > deadline:
                break
            try:
                with urlopen(url, timeout=12) as response:
                    themes[name] = parse_gdelt(json.loads(response.read(2_000_000)))
                fresh += 1
                break
            except (OSError, ValueError, KeyError, IndexError):
                time.sleep(6*(1-attempt))
    if not fresh:
        raise ValueError("no themes")
    themes = {k: v for k, v in themes.items() if k in GEO}
    return dict(as_of=min(v[-1][0] for v in themes.values()), themes=themes)


def get_calendar(now, ndx):
    """Terminy z BEA i, gdy jest klucz, z FRED, oraz zmierzona siła publikacji."""
    bea = base.fetch("https://apps.bea.gov/API/signup/release_dates.json", timeout=15)
    key, today = os.environ.get("FRED_API_KEY"), now.date().isoformat()
    past, events = {}, []
    for kind, (release, table, (hour, minute), text) in RELEASES.items():
        dates, link = set(), "https://www.bea.gov/news/schedule"
        if table:
            dates = {datetime.fromisoformat(d).astimezone(NY).date().isoformat() for d in bea[table]["release_dates"]}
        elif key:
            link = f"https://fred.stlouisfed.org/releases/calendar?rid={release}"
            query = urlencode(dict(release_id=release, api_key=key, file_type="json", realtime_start="2015-01-01",
                                   include_release_dates_with_no_data="true", sort_order="desc", limit=1000))
            try:
                dates = {r["date"] for r in base.fetch("https://api.stlouisfed.org/fred/release/dates?"+query)["release_dates"]}
            except (OSError, ValueError, KeyError):
                continue
        past[kind] = {d for d in dates if d < today}
        for d in sorted(d for d in dates if d >= today)[:4]:
            e = base.event(kind, eastern(date.fromisoformat(d), hour, minute), f"{kind} | {text}", link)
            events.append(dict(e, impact="high"))
    for e in json.loads((base.SCRIPTS/"data_seeds/macro_calendar_seed.json").read_text(encoding="utf8")):
        if e["date_utc"][:10] < today:
            past.setdefault(e["category"], set()).add(e["date_utc"][:10])
    power = {k: event_power(ndx, dates) for k, dates in past.items() if dates}
    return dict(as_of=today, events=sorted(events, key=lambda e: e["date_utc"]), power={k: v for k, v in power.items() if v})


def get_spot(curve, universe):
    """Najnowsze zamknięcie NDX spośród niezależnych odczytów. Danych zastępczych nie bierze pod uwagę."""
    options = []
    if universe:
        options.append((universe["as_of"], 0, universe["series"]["NDX"][universe["dates"].index(universe["as_of"])],
                        "Yahoo ^NDX", "https://finance.yahoo.com/quote/%5ENDX"))
    if curve:
        rows = [(d, v) for d, v in zip(curve["dates"], curve["series"]["NASDAQ100"], strict=True) if v is not None]
        if rows:
            options.append((rows[-1][0], 1, rows[-1][1], "FRED NASDAQ100", SOURCES["SPOT"]))
    doc = base.read("equities_sectors")
    if doc and not doc["source_status"]["NDX"]["seed"]:
        quote = doc["data"]["indices"]["NDX"]
        options.append((quote["as_of"], 0, quote["close"], "Yahoo ^NDX", "https://finance.yahoo.com/quote/%5ENDX"))
    if not options:
        raise ValueError("no close")
    as_of, _, value, venue, url = max(options)
    return dict(as_of=as_of, value=value, venue=venue, url=url)


def previous():
    """Ostatnia opublikowana migawka, a przy pierwszym wdrożeniu plik z repozytorium. Obie noszą własne daty."""
    for read in (lambda: base.fetch(LIVE, timeout=6, limit=4_000_000), lambda: json.loads(OUT.read_text(encoding="utf8"))):
        try:
            doc = read()
            if doc.get("schema") == SCHEMA:
                return doc
        except (OSError, ValueError, AttributeError):
            continue
    return {}


def build(now, old, getters):
    status, data = {}, {}

    def load(name):
        try:
            data[name] = getters[name](data)
            status[name] = dict(status="ok", fetched_utc=stamp(now), as_of=data[name]["as_of"],
                                url=data[name].get("url", SOURCES[name]))
        except Exception as error:
            kept = old.get("data", {}).get(name)
            data[name] = kept
            status[name] = dict(old["sources"][name], status="carried") if kept else dict(
                status="missing", fetched_utc=None, as_of=None, url=SOURCES[name])
            status[name]["error"] = type(error).__name__

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(load, [k for k in SOURCES if k != "SPOT"]))
    load("SPOT")
    return dict(schema=SCHEMA, generated_utc=stamp(now), sources={k: status[k] for k in SOURCES},
                data={k: data[k] for k in SOURCES})


def main():
    now = datetime.now(UTC)
    old = previous()

    def attempt(job):
        try:
            return job()
        except Exception as error:
            print("SOURCE_ERROR", type(error).__name__, file=sys.stderr)
            return None
    # Długie historie są wspólne dla kilku źródeł, więc pobieramy je raz.
    with ThreadPoolExecutor(max_workers=6) as pool:
        long = pool.submit(attempt, lambda: fred("NASDAQ100", "2009-09-01"))
        daily = pool.submit(attempt, lambda: parse_daily(candles("^NDX", now, "1d", (now.date()-date(2009, 9, 1)).days), finished(now)))
        fine = pool.submit(attempt, lambda: candles("NQ=F", now, "5m", 59))
        hourly = pool.submit(attempt, lambda: candles("NQ=F", now, "1h", 728))
        wide = pool.submit(attempt, lambda: get_series(now))
        vols = dict(zip(VOLS, pool.map(lambda k: attempt(lambda: cboe(k)), VOLS), strict=True))
        ndx, daily, fine, hourly, wide = (job.result() for job in (long, daily, fine, hourly, wide))
    vols = {k: v for k, v in vols.items() if v}
    if ndx and daily:
        # FRED publikuje zamknięcie z opóźnieniem, więc najnowsze dni uzupełnia notowanie indeksu.
        ndx.update({d: row[2] for d, row in daily.items() if d > max(ndx)})
    engine, issued = attempt(lambda: forecast(ndx, vols["VXN"], daily)) or (None, None)
    doc = build(now, old, {
        "OCC": lambda _: get_occ(now),
        "VXN": lambda _: dict(as_of=max(vols["VXN"]), value=vols["VXN"][max(vols["VXN"])]),
        "SOFR": lambda _: get_latest(base.nyfed("SOFR")),
        "CURVE": lambda _: get_curve(now),
        "TAPE": lambda _: parse_tape(fine, now),
        "UNIVERSE": lambda _: get_universe(wide, vols),
        "CALIBRATION": lambda _: calibrate(ndx, vols),
        "FORECAST": lambda _: dict(engine),
        "CLOCK": lambda _: clock(parse_bars(hourly, now), parse_bars(fine, now), issued),
        "TURBULENCE": lambda _: turbulence(*aligned(wide)),
        "SHOCK": lambda _: shock(*aligned(wide)[:2]),
        "COT": lambda _: get_cot(now),
        "COMPANIES": lambda _: get_companies(now),
        "GEO": lambda _: get_geo(old),
        "CALENDAR": lambda _: get_calendar(now, ndx),
        "SPOT": lambda done: get_spot(done.get("CURVE"), done.get("UNIVERSE")),
    })
    text = json.dumps(doc, ensure_ascii=False, allow_nan=False, separators=(",", ":"))+"\n"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    base.atomic(OUT, text.encode())
    print("TERMINAL_SNAPSHOT", " ".join(f"{k}={v['status']}" for k, v in doc["sources"].items()), f"bytes={len(text)}")


if __name__ == "__main__":
    main()
