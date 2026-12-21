"""Generate one immutable Polish brief and its RGB social preview."""
import argparse
from html import escape
import io
import math
import sys
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

import yaml
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from market_pipeline.update_market_data import read
from validate_editorial import AUDIT_PATTERNS, ROOT
from validate_security_boundary import audit_text
from verify_local_prebuild import front, prose_issues

PL = ZoneInfo("Europe/Warsaw")
SESSIONS = {"weekly": "Tydzień", "ny": "Nowy Jork", "ldn": "Londyn"}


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

    label(58, 46, "D-LOGIC    /    QUANT TERMINAL", 22, teal, True)
    label(881, 46, meta["mode"].upper()+"   "+meta["date"][:10], 21, muted, True, 260)
    line(58, 93, 1142, 93, "#273751")
    label(58, 122, meta["title"], 56, ink, True)
    for i, k in enumerate(meta["kpis"]):
        x = 58+370*i
        label(x, 227, k["label"], 25, muted)
        label(x, 273, k["value"], 67, teal if i == 0 else ink, True, 335)
    label(58, 398, "Krzywa zmienności BTC", 29, ink, True, 420)
    label(58, 450, "RV roczna   /   7, 30 i 90 dni", 23, muted)
    for y in range(393, 514, 40):
        line(548, y, 1142, y, "#23334c")
    points = [(577+264*i, 505-105*(v-min(rv))/max(.1, max(rv)-min(rv))) for i, v in enumerate(rv)]
    for p, q in zip(points, points[1:]):
        line(*p, *q, blue, 5)
    for (x, y), day in zip(points, (7, 30, 90)):
        draw.ellipse((2*x-15, 2*y-15, 2*x+15, 2*y+15), fill=teal)
        label(x-14, 524, f"{day}D", 18, muted)
    line(58, 558, 1142, 558, "#273751")
    label(58, 582, meta["quality"], 21, "#ffc866", True, 830)
    label(950, 582, "OBSERVE_ONLY", 20, muted, True)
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
    if meta["image"] != "/assets/og/"+path.stem+".png":
        errors.append("image")
    with Image.open(io.BytesIO(png)) as image:
        if image.mode != "RGB" or image.size != (1200, 630):
            errors.append("PNG")
        image.verify()
    if errors:
        raise ValueError(errors)
    print("BRIEF_PREWRITE=PASS errors=0 warnings=0")


def make(mode, now):
    doc, calendar = read("market_snapshot"), read("calendar")
    d = doc["data"]
    rv = [d["crypto"]["BTC"][f"RV{i}D"] for i in (7, 30, 90)]
    sigma = max(50, min(4000, 10*round(20000*rv[0]/100/math.sqrt(365)/10)))
    fake = doc["data_quality"]["simulated_sources"]
    stale = doc["data_quality"]["stale_sources"]
    status = "Wariant bazowy" if doc["is_seed_fallback"] else "Odczyty publiczne"
    if fake:
        status += " | symulacje: "+", ".join(fake)
    if stale:
        status += " | STALE"
    name = f"{now.date()}-odprawa-{mode}-zmiennosc-i-bufor"
    title = SESSIONS[mode]+" | Ile ruchu zmieści stop?"
    hook = f"Przy zmienności {sigma} USD dziennie sprawdź, jak często model dotyka bariery 250 USD w godzinę."
    kpis = []
    for label, value, key in [("BTC RV 7D", f"{rv[0]:.1f}%", "BTC"),
                              ("2s10s", f"{d['2s10s']:+.0f} pb", "UST"),
                              ("STLFSI4", f"{d['levels']['STLFSI4']:.2f}", "STLFSI4")]:
        stamp = doc["source_status"][key]["as_of"]
        kpis.append(dict(label=label, value=value.replace(".", ","), stamp=stamp+
                         (" | symulacja" if key in fake else " | baza" if key in doc["data_quality"]["seed_sources"] else "")))
    fb = title+"\n"+status+"\n"+hook+"\n"+" · ".join(k["label"]+" "+k["value"] for k in kpis)+"\nOBSERVE_ONLY"
    meta = dict(layout="brief", category="odprawy", strict_front_matter=True, mode=mode,
                title=title, description=status+". "+hook, quality=status, date=now.strftime("%Y-%m-%d %H:%M:%S +0000"),
                image="/assets/og/"+name+".png", kpis=kpis, sl=250, sigma=sigma, fb_copy=fb,
                attribution=" ".join(doc["attribution"]),
                model_note="Dla przykładowego nominału 20 000 USD dzienna sigma to roczna RV 7D BTC podzielona przez pierwiastek z 365 i pomnożona przez nominał. Model rozkłada ruch na 390 minut sesji USA. Kwota jest zaokrąglona do 10 USD i ograniczona do zakresu suwaka.")
    trend = "większa" if rv[0] > rv[1] else "mniejsza lub równa"
    rows = []
    for e in calendar["data"]["events"]:
        t = datetime.fromisoformat(e["date_utc"])
        if t <= now:
            continue
        label = escape(e["title"])
        source = escape(e["source_url"])
        if not source.startswith("https://"):
            raise ValueError("invalid event URL")
        rows.append(f'<tr><td><a href="{source}">{label}</a></td><td>{t:%d.%m %H:%M}</td><td>{t.astimezone(PL):%d.%m %H:%M}</td></tr>')
        if len(rows) == 6:
            break
    body = f"""
## Reżim zmienności

<table>
<tr><th>Miara</th><th>Odczyt</th></tr>
<tr><td>RV BTC 7D / 30D / 90D</td><td>{rv[0]:.1f}% / {rv[1]:.1f}% / {rv[2]:.1f}%</td></tr>
<tr><td>Zmienność 7D względem 30D</td><td>{trend}</td></tr>
<tr><td>Zmiana rentowności 10Y, odchylenie dzienne</td><td>{d['rate_rv_bp']['US10Y']:.1f} pb</td></tr>
</table>

Porównaj tę samą barierę o otwarciu i w środku sesji. W profilu U przy otwarciu na każdą minutę przypada więcej wariancji.

## Kalendarz ryzyk

<table>
<tr><th>Wydarzenie</th><th>UTC</th><th>Polska</th></tr>
{chr(10).join(rows) or '<tr><td colspan="3">Brak potwierdzonych terminów</td></tr>'}
</table>

Terminy decyzji mogą ulec zmianie. Przed sesją sprawdź harmonogram u źródła.

[Otwórz model stopa]({{{{ '/terminal/' | relative_url }}}}?view=physics&sl=250&sigma={sigma}&duration=60)
"""
    text = "---\n"+yaml.safe_dump(meta, allow_unicode=True, sort_keys=False, width=240)+"---\n"+body
    return name, text, poster(meta, rv), fb


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=SESSIONS, required=True)
    args = parser.parse_args()
    now = datetime.now(UTC)
    name, text, png, copy = make(args.mode, now)
    post = ROOT/"_posts"/(name+".md")
    card = ROOT/"assets/og"/(name+".png")
    if post.exists() and card.exists():
        existing = post.read_text(encoding="utf-8")
        meta, _ = front(existing)
        if meta.get("layout") != "brief" or meta.get("mode") != args.mode or meta.get("category") != "odprawy":
            raise FileExistsError("Publication name collision")
        gate(post, existing, card.read_bytes(), now)
        copy = meta["fb_copy"]
        print("Existing issue verified, no files replaced.")
    else:
        gate(post, text, png, now)
        if post.exists() or card.exists():
            raise FileExistsError("Incomplete publication, no files replaced")
        card.parent.mkdir(parents=True, exist_ok=True)
        with card.open("xb") as f:
            f.write(png)
        try:
            with post.open("x", encoding="utf-8", newline="\n") as f:
                f.write(text)
        except Exception:
            card.unlink()
            raise
    config = yaml.safe_load((ROOT/"_config.yml").read_text(encoding="utf-8"))
    url = config["url"]+config["baseurl"]+"/"+name.replace("-", "/", 3)+"/"
    print(copy, url, "https://developers.facebook.com/tools/debug/?q="+quote(url, safe=""), sep="\n")


if __name__ == "__main__":
    main()
