"""Generate a dated publication or refresh all four live editions."""
import argparse
import io
import math
import json
import re
import sys
from datetime import UTC, datetime
from html import escape
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

import yaml
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from brief_engine.narrative import Desk, HOURS, SESSIONS, fmt
from market_pipeline.update_market_data import read, atomic, main as refresh_market, news
from validate_editorial import AUDIT_PATTERNS, ROOT
from validate_security_boundary import audit_text
from verify_local_prebuild import front, prose_issues

PL = ZoneInfo("Europe/Warsaw")


class Dumper(yaml.SafeDumper):
    """Bez cudzysłowu Jekyll czyta 27826,76 jako liczbę 2782676, bo w YAML 1.1 przecinek rozdziela tysiące."""


Dumper.add_representer(str, lambda d, s: d.represent_scalar(
    "tag:yaml.org,2002:str", s, style="'" if re.fullmatch(r"[+-]?\d[\d,]*", s) else None))


def font(size, bold):
    for name in (("arialbd.ttf", "DejaVuSans-Bold.ttf") if bold else ("arial.ttf", "DejaVuSans.ttf")):
        try:
            return ImageFont.truetype(name, 2*size)
        except OSError:
            pass
    raise RuntimeError("Install Arial or DejaVu Sans with Polish glyphs")


def poster(meta, rv):
    ink, muted, blue, teal = "#eef3f9", "#a9bace", "#68b9ff", "#44ddd2"
    image = Image.new("RGB", (2400, 1260), "#080e19")
    draw = ImageDraw.Draw(image)

    def label(x, y, text, size, color=ink, bold=False, width=1080):
        face = font(size, bold)
        while draw.textlength(text, font=face) > width*2 and size > 12:
            size -= 1
            face = font(size, bold)
        draw.text((2*x, 2*y), text, color, font=face, anchor="lt")

    def line(x1, y1, x2, y2, color, width=1):
        draw.line((2*x1, 2*y1, 2*x2, 2*y2), fill=color, width=2*width)

    state = meta["regime"]
    accent = {"CALM": teal, "ELEVATED": blue, "STRESS": "#ffac74", "SL-KILLER": "#ff8290"}[state]
    label(52, 40, "D-LOGIC    /    GLOBAL QUANT TERMINAL", 20, teal, True)
    label(865, 40, meta["mode"].upper()+"   /   "+meta["date"][:10]+("   "+meta["hour"] if meta.get("live") else ""), 20, muted, True, 280)
    line(52, 81, 1148, 81, "#273751")
    session, _, anomaly = meta["title"].partition(" | ")
    anomaly, _, focus = anomaly.partition(" · ")
    label(52, 101, session+"   /   "+focus, 22, muted, True, 735)
    label(52, 134, anomaly, 40, ink, True, 735)
    draw.rounded_rectangle((1620, 204, 2296, 324), 16, fill=accent)
    label(830, 121, "VIX   /   "+state+"   "+str(meta["score"])+"/100", 21, "#080e19", True, 298)
    for i, k in enumerate(meta["kpis"]):
        x = 52+277*i
        draw.rounded_rectangle((2*x, 394, 2*(x+264), 662), 18, fill="#131f32")
        label(x+16, 215, k["label"], 18, muted, True, 230)
        label(x+16, 248, k["value"], 36, ink, True, 232)
        label(x+16, 299, k["detail"], 18, teal, True, 230)
    label(52, 375, "Krzywa VIX", 32, ink, True)
    label(52, 431, "VXN   "+fmt(rv[3]), 25, blue, True)
    label(52, 482, meta["quality"], 17, muted, False, 345)
    lo, hi = min(rv), max(rv)
    def height(v):
        return 490-104*(v-lo)/max(.1, hi-lo)
    for y in range(384, 516, 36):
        line(434, y, 1148, y, "#23334c")
    for x in range(434, 1140, 18):
        line(x, height(rv[3]), x+10, height(rv[3]), blue, 2)
    points = [(495+i*292, height(v)) for i, v in enumerate(rv[:3])]
    for a, b in zip(points, points[1:]):
        line(*a, *b, teal, 4)
    for (x, y), name, value in zip(points, ("VIX9D", "VIX", "VIX3M"), rv):
        draw.ellipse((2*x-15, 2*y-15, 2*x+15, 2*y+15), fill=teal)
        label(x-28, y-32, fmt(value), 18, ink, True)
        label(x-29, 524, name, 18, muted)
    line(52, 558, 1148, 558, "#273751")
    label(52, 582, "OBSERVE_ONLY · dlogic-quant", 19, muted, True)
    label(898, 582, "BRIEF ENGINE    /    V2.5", 18, muted, True)
    out = io.BytesIO()
    image.resize((1200, 630), Image.Resampling.LANCZOS).save(out, "PNG", optimize=True)
    return out.getvalue()


def gate(path, text, png, now):
    meta, body = front(text)
    errors = [k for k, rx in AUDIT_PATTERNS.items() if rx.search(text)]
    errors.extend(audit_text(path.relative_to(ROOT).as_posix(), text))
    if prose_issues(body) or "--" in body or "..." in body:
        errors.append("Kramdown")
    if datetime.fromisoformat(meta["date"]) > now or not meta["strict_front_matter"]:
        errors.append("front matter")
    if meta.get("live"):
        if (meta["mode"] not in HOURS or path.stem != "odprawy-"+meta["mode"]
                or meta["permalink"] != "/odprawy/"+meta["mode"]+"/"
                or not meta["fb_copy"].endswith(meta["permalink"]+"?v="+meta["version"])):
            errors.append("live route")
    image_name = "live-"+meta["mode"] if meta.get("live") else path.stem
    if meta["image"] != "/assets/og/"+image_name+".png":
        errors.append("image")
    with Image.open(io.BytesIO(png)) as image:
        if image.mode != "RGB" or image.size != (1200, 630):
            errors.append("PNG")
        image.verify()
    if errors:
        raise ValueError(errors)
    print("BRIEF_PREWRITE=PASS errors=0 warnings=0")


def snapshots():
    names = ("market_snapshot", "equities_sectors", "cross_asset", "options_vol",
             "macro_liquidity", "news_geo", "calendar", "health")
    docs = [read(k) for k in names]
    if len({doc["generated_at_utc"] for doc in docs}) != 1 or any(doc["schema_version"] != 2 for doc in docs):
        raise ValueError("Inconsistent market snapshots. Refresh before generating a brief.")
    return docs


def site_url():
    config = yaml.safe_load((ROOT/"_config.yml").read_text(encoding="utf-8"))
    return config["url"]+config["baseurl"]


def make(mode, now, live=False, docs=None):
    docs = docs or snapshots()
    doc = docs[0]
    d = doc["data"]
    eq, cross, options, macro, wire, calendar = (x["data"] for x in docs[1:-1])
    flags = docs[-1]["source_status"]
    v = [options["indices"][k]["close"] for k in ("VIX9D", "VIX", "VIX3M", "VXN")]
    state = d["regime_summary"]["vol_state"]
    score = round(d["regime_summary"]["score"])
    ndx, spx = (eq["indices"][k] for k in ("NDX", "SPX"))
    gold, oil = (cross["commodities"][k] for k in ("GOLD", "WTI"))
    pct = [iv/math.sqrt(252) for iv in (v[3], v[1])]
    im = [q["close"]*r/100 for q, r in zip([ndx, spx], pct)]
    sigma = max(1, round(2*im[0]))
    sl = 250
    name = f"{now.date()}-odprawa-{mode}-zmiennosc-i-bufor"
    desk = Desk(mode, now, datetime.fromisoformat(doc["generated_at_utc"]), eq, cross, options, macro, wire, calendar)
    title, lead = desk.opening()
    verdict = (f"{lead} VIX9D wynosi {fmt(v[0])}, VIX {fmt(v[1])}, a VIX3M {fmt(v[2])}.")
    hook = (f"Bariera {sl} USD na MNQ odpowiada {sl//2} pkt. "
            f"Przy VXN {fmt(v[3])} to {fmt(sl/(2*im[0])*100, 1)}% ruchu implikowanego na dzień. "
            "W modelu U więcej wariancji przypada na otwarcie niż na środek sesji.")
    markets = []

    def add(group, key, q):
        markets.append(dict(group=group, label=key, close=fmt(q["close"], 4 if q["close"] < 10 else 2),
                            change=fmt(q["chg_1d_pct"], sign=True)+"%", stamp=q["as_of"]))

    for k in ("NDX", "SPX", "RUT", "DAX", "N225"):
        add("Indeksy", k, eq["indices"][k])
    ranked = sorted((k for k in eq["leaders"] if k != "SMH"), key=lambda k: eq["leaders"][k]["chg_1d_pct"])
    for k in [ranked[-1], ranked[0]]:
        add("Mag7 | "+("lider" if k == ranked[-1] else "maruder"), k, eq["leaders"][k])
    for key, q in macro["credit_stress"]["credit_etfs"].items():
        add("Obligacje", key, q)
    markets.append(dict(group="Kredyt", label="HY OAS", close=fmt(d["hy_oas_bp"], 0)+" pb",
                        change="n/d", stamp=flags["BAMLH0A0HYM2"]["as_of"]))
    for label, src, keys in [("FX", "fx_pairs", ["USDPLN", "EURPLN", "DXY", "EURUSD", "USDJPY"]),
                             ("Surowce", "commodities", ["GOLD", "SILVER", "WTI", "BRENT", "COPPER", "NATGAS"])]:
        for key in keys:
            add(label, key, cross[src][key])
    used = {row["label"] for row in markets} | set("UST VIX9D VIX VIX3M VXN BAMLH0A0HYM2 CPIAUCSL PCEPILFE UNRATE WALCL WTREGEN RRP BLS Auctions".split())
    used.update("VVIX SKEW SOFR IORB PAYEMS A191RL1Q225SBEA FEDFUNDS".split())
    used.update(eq["leaders"])
    used.update(eq["sectors"])
    used.update(i["source"] for i in wire["items"])
    simulated = sorted(k for k in used if flags.get(k, {}).get("seed"))
    carried = sorted(k for k in used if flags.get(k, {}).get("carried_forward"))
    stale = sorted(k for k in used if flags.get(k, {}).get("stale") and k not in simulated)
    status = "Dane przykładowe lub mieszane" if simulated else "Odczyty publiczne"
    if carried or stale:
        status += " | sprawdź daty"
    kpis = [
        ("NDX / 1D", fmt(ndx["close"]), fmt(ndx["chg_1d_pct"], sign=True)+"%", "NDX"),
        ("VXN / IM 1D", fmt(v[3]), "±"+fmt(im[0], 1)+" pkt", "VXN"),
        ("US10Y / 2s10s", fmt(d["levels"]["UST"]["10Y"])+"%", fmt(d["2s10s"], 1, True)+" pb", "UST"),
        ("XAU / WTI", fmt(gold["close"])+" USD", fmt(oil["close"])+" USD", "GOLD"),
    ]
    def quote_kpi(symbol, days=1):
        return (f"{symbol} / {days}D", fmt(desk.v[symbol], 4 if desk.v[symbol] < 10 else 2),
                fmt(desk.change(symbol, days), sign=True)+"%", symbol)

    if mode == "ldn":
        kpis = [quote_kpi(k) for k in ("N225", "DAX", "EURUSD", "USDPLN")]
    elif mode == "mid":
        kpis = [kpis[0], quote_kpi("SMH"), quote_kpi("VIX9D"), kpis[2]]
    elif mode == "eod":
        kpis = [kpis[0], quote_kpi("SPX"), quote_kpi("RUT"), kpis[2]]
    elif mode == "weekly":
        kpis = [quote_kpi("NDX", 5), quote_kpi("SPX", 5), kpis[2],
                ("HY OAS", fmt(d["hy_oas_bp"], 0)+" pb", "z "+fmt(desk.credit["hy_oas_z20d"], sign=True), "BAMLH0A0HYM2")]
    kpis = [dict(label=l, value=x, detail=y, stamp=flags[k]["as_of"]) for l, x, y, k in kpis]
    fb = "\n".join([title+" | "+str(now.date()), status, f"Reżim VIX {state} ({score}/100)"]+
                   [f"{k['label']}  {k['value']} / {k['detail']}" for k in kpis]+[hook, "OBSERVE_ONLY"])
    risk = wire["risk_summary"]
    meta = dict(layout="brief", category="odprawy", strict_front_matter=True, mode=mode,
                title=title, description=f"{state} · NDX ±{fmt(im[0], 1)} pkt w modelu jednodniowym. "+lead,
                quality=status, simulated=simulated, carried=carried, stale=stale, date=now.strftime("%Y-%m-%d %H:%M:%S +0000"),
                image="/assets/og/"+name+".png", kpis=kpis, sl=sl, sigma=sigma, fb_copy=fb,
                attribution=" ".join(doc["attribution"]), regime=state, score=score, verdict=verdict,
                hook=hook, markets=markets, headlines=desk.headlines, risk=fmt(risk["headline_risk_score"], 1),
                feeds=risk["feeds_ok"], zones=risk["geo_zones"])
    meta["snapshot"] = doc["generated_at_utc"]
    if live:
        name = "odprawy-"+mode
        version = now.strftime("%Y%m%d-%H")
        route = f"/odprawy/{mode}/"
        fb += "\n"+site_url()+route+"?v="+version
        meta.update(live=True, hour=HOURS[mode]+" CET", permalink=route, version=version,
                    image=f"/assets/og/live-{mode}.png", fb_copy=fb)
    pulse = macro["macro_pulse"]
    times = {}
    for e in calendar["events"]:
        t = datetime.fromisoformat(e["date_utc"])
        if t <= now or e["category"] in times:
            continue
        if not e["source_url"].startswith("https://"):
            raise ValueError("invalid event URL")
        times[e["category"]] = dict(title=e["title"], url=e["source_url"], utc=t.strftime("%d.%m %H:%M"),
                                    local=t.astimezone(PL).strftime("%d.%m %H:%M"))
    meta["calendar"] = list(times.values())
    for item in meta["headlines"]:
        if not news.valid_url(item["source"], item["url"]):
            raise ValueError("invalid news URL")

    def section(key, heading, lines):
        parts = [f'<h2 id="dlqb-{key}">{escape(heading)}</h2>']
        parts.extend(f"<p>{escape(line)}</p>" for line in lines)
        return "\n\n".join(parts)+"\n\n"

    body = section("edition", *desk.edition(im, sl))
    relations = desk.causes()[:4]
    if relations:
        body += section("relations", "Jak rynki reagują na siebie", relations)
    body += section("pressure", "Kto dziś musi kupić / sprzedać", desk.mechanics())
    body += section("options", "Opcje i strefa stopa", [
        f"Przy VXN {fmt(v[3])} dzienny ruch NDX to ±{fmt(im[0], 1)} pkt ({fmt(pct[0])}%). "
        f"Przy VIX {fmt(v[1])} dla SPX wypada ±{fmt(im[1], 1)} pkt ({fmt(pct[1])}%). To skala ruchu bez prognozy kierunku.",
        f"Roczną zmienność dzielimy przez pierwiastek z 252. Dla jednego MNQ liczymy 2 USD za punkt. Sigma dnia w modelu wynosi {sigma} USD."
    ])
    body += f"""<a class="dlqb-btn-primary" href="{{{{ '/terminal/' | relative_url }}}}?view=physics&amp;instrument=MNQ&amp;sl={sl}&amp;sigma={sigma}&amp;duration=60">Porównaj godziny w Physics Lab</a>

<h2 id="dlqb-calendar">Makro i kalendarz ryzyk</h2>

<p>CPI r/r wynosi {fmt(pulse['cpi_yoy_pct']['value'])}%, bazowy PCE r/r {fmt(pulse['core_pce_yoy_pct']['value'])}%, a stopa bezrobocia {fmt(pulse['unrate_pct']['value'])}%. Płynność netto Fed to {fmt(macro['net_liquidity'], 1)} mld USD. Spread SOFR względem IORB wynosi {fmt(d['sofr_iorb'], 1, True)} pb.</p>

<p>Tabela pokazuje najbliższy termin każdego rodzaju zdarzenia. Godziny aukcji są orientacyjne.</p>
"""
    text = "---\n"+yaml.dump(meta, Dumper=Dumper, allow_unicode=True, sort_keys=False, width=500)+"---\n\n"+body
    return name, text, poster(meta, v), fb


def live_all(now):
    docs = snapshots()
    batch = []
    for mode in HOURS:
        name, text, png, _ = make(mode, now, live=True, docs=docs)
        page = ROOT/(name+".html")
        card = ROOT/"assets/og"/f"live-{mode}.png"
        gate(page, text, png, now)
        batch.extend([(card, png), (page, text.encode())])
    for path, content in batch:
        path.parent.mkdir(parents=True, exist_ok=True)
        # Shared atomic writer applies os.chmod(tmp.name, 0o644) before replacement.
        atomic(path, content)
        print(path.relative_to(ROOT))


def main():
    parser = argparse.ArgumentParser()
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--mode", choices=SESSIONS)
    target.add_argument("--live-all", action="store_true")
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--meta-out", type=Path)
    args = parser.parse_args()
    if args.live_all and args.meta_out:
        parser.error("Use --meta-out with a dated issue")
    if args.meta_out:
        dest = args.meta_out.resolve()
        if dest.is_relative_to(ROOT/"assets/data") or (dest.exists() and dest.suffix.lower() not in ("", ".json", ".tmp")):
            parser.error("Use a separate file for the metadata export")
        dest.parent.mkdir(parents=True, exist_ok=True)
    if args.refresh:
        refresh_market()
    now = datetime.now(UTC)
    if args.live_all:
        return live_all(now)
    name, text, png, copy = make(args.mode, now)
    post = ROOT/"_posts"/(name+".md")
    card = ROOT/"assets/og"/(name+".png")
    if post.exists():
        existing = post.read_text(encoding="utf-8")
        meta, _ = front(existing)
        if meta.get("layout") != "brief" or meta.get("mode") != args.mode or meta.get("category") != "odprawy":
            raise FileExistsError("Publication name collision")
        if not args.force:
            text, png, copy = existing, card.read_bytes(), meta["fb_copy"]
    elif card.exists() and not args.force:
        raise FileExistsError("Incomplete publication")
    gate(post, text, png, now)
    if args.force or not post.exists():
        card.parent.mkdir(parents=True, exist_ok=True)
        atomic(card, png)
        atomic(post, text.encode())
    url = site_url()+"/"+name.replace("-", "/", 3)+"/"
    if args.meta_out:
        meta = dict(slug=name, post=post.relative_to(ROOT).as_posix(), image=card.relative_to(ROOT).as_posix(),
                    fb_copy=copy+"\n"+url, url=url)
        atomic(args.meta_out, json.dumps(meta, ensure_ascii=False).encode())
    print(copy, url, "https://developers.facebook.com/tools/debug/?q="+quote(url, safe=""), sep="\n")


if __name__ == "__main__":
    main()
