"""Bounded public RSS ingestion. No article HTML crosses the publication boundary."""
import html
import math
import re
from collections import Counter
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

FEEDS = {
    "FED_PRESS": ("https://www.federalreserve.gov/feeds/press_all.xml", "federalreserve.gov"),
    "ECB_PRESS": ("https://www.ecb.europa.eu/rss/press.html", "ecb.europa.eu"),
    "CNBC_MARKETS": ("https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069", "cnbc.com"),
    "CNBC_WORLD": ("https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362", "cnbc.com"),
    "MARKETWATCH": ("https://feeds.content.dowjones.io/public/rss/mw_topstories", "marketwatch.com"),
    "BBC_WORLD": ("https://feeds.bbci.co.uk/news/world/rss.xml", "bbc.com", "bbc.co.uk"),
    "AL_JAZEERA": ("https://www.aljazeera.com/xml/rss/all.xml", "aljazeera.com"),
}
ZONES = {
    "USA-Chiny / Chipy": r"china|chinese|taiwan|semiconductor|chips?|chiny|chipy",
    "Bliski Wschód / Ropa": r"iran|israel|gaza|hormuz|middle east|saudi|lebanon|opec|oil|ropa",
    "Europa / Ukraina": r"ukrain|russi|moscow|kyiv|nato|kremlin|rosj",
    "Handel / Cła": r"tariff|duties|trade war|export (?:ban|control)|sanction|cła|handel",
}
TOPICS = {
    "FED_ECB": r"\bfed\b|federal reserve|fomc|powell|ecb|central bank|lagarde",
    "MAKRO": r"cpi|economy|inflation|jobs|payroll|unemployment|\bgdp\b|inflac|pce",
    "CLA_HANDEL": ZONES["Handel / Cła"],
    "ENERGIA": r"\boil\b|crude|brent|energy|gas|opec|ropa",
    "GEOPOLITYKA": r"war\b|attack|missile|ceasefire|conflict|strike|wojn|rozejm|"+ZONES["Europa / Ukraina"]+"|"+ZONES["Bliski Wschód / Ropa"],
    "TECH_AI": r"\bai\b|tech|nvidia|chips?|semiconductor|apple|microsoft",
    "RYNKI": r".",
}
LIMIT = 512 * 1024
BLOCK = re.compile(r"(?is)<(script|style)\b[^>]*>.*?(?:</\1\s*>|$)|<[^>]*>")
REPLACE = str.maketrans({c: "-" for c in "\u2014\u2013\u2190\u2192"} | {"\u2026": ".", "\u2713": " "})


def forbidden(text):
    from validate_editorial import AUDIT_PATTERNS
    from validate_security_boundary import RULES
    return (any(rx.search(text) for rx in AUDIT_PATTERNS.values())
            or any(re.search(rx, text, re.I) for rx in RULES.values()))


def valid_url(source, url):
    try:
        p = urlsplit(url)
        decoded = unquote(unquote(html.unescape(url)))
        return (url.startswith("https://") and p.hostname is not None and p.netloc == p.hostname and len(url) <= 480
                and any(p.hostname == x or p.hostname.endswith("."+x) for x in FEEDS[source][1:])
                and not re.search(r"""[\x00-\x20\\<>{}"'|\x7f]|--|\.{3}""", decoded)
                and not forbidden(decoded) and not forbidden(url))
    except (ValueError, KeyError):
        return False


def clean(text):
    for _ in range(2):
        text = html.unescape(BLOCK.sub(" ", text))
    text = BLOCK.sub(" ", text).translate(REPLACE)
    text = re.sub(r"[<>{}\x00-\x1f\u202a-\u202e\u2066-\u2069]", " ", text)
    return " ".join(re.sub(r"-{2,}", "-", re.sub(r"\.{3,}", ".", text)).split())


def sanitize_item(source, url, title, summary, published):
    if not valid_url(source, url):
        return None
    title, summary = clean(title), clean(summary)
    full = title+" "+summary
    # Also inspect beyond the published excerpt, before accepting any part.
    if not title or forbidden(full) or forbidden(unquote(full)) or forbidden(title[:140]+" "+summary[:220]):
        return None
    title, summary = title[:140].strip(), summary[:220].strip()
    if clean(title) != title or clean(summary) != summary:
        return None
    text = (title+" "+summary).lower()
    topic = ("FED_ECB" if source in ("FED_PRESS", "ECB_PRESS") else
             next(k for k, rx in TOPICS.items() if re.search(rx, text)))
    zones = [k for k, rx in ZONES.items() if re.search(rx, text)]
    risk = 3 if zones or topic in ("GEOPOLITYKA", "CLA_HANDEL") else 2 if topic in ("ENERGIA", "FED_ECB", "MAKRO") else 1
    return dict(source=source, url=url, title=title, summary=summary, topic=topic,
                zones=zones, risk=risk, published_utc=published.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))


def parse_rss(source, xml, now):
    if len(xml.encode()) > LIMIT or re.search(r"<!\s*(?:ENTITY|DOCTYPE)|\x00", xml, re.I):
        raise ValueError("unsafe feed")
    root = ET.fromstring(xml)
    for elem in root.iter():
        if elem.tag.split("}")[-1].lower() in ("script", "style"):
            tail = elem.tail
            elem.clear()
            elem.tail = tail
    entries = {}
    for item in root.iter():
        if item.tag.split("}")[-1] not in ("item", "entry"):
            continue
        fields = {e.tag.split("}")[-1]: e.get("href") or "".join(e.itertext()).strip() for e in item}
        try:
            stamp = fields.get("pubDate") or fields.get("published") or fields.get("updated") or fields["date"]
            try:
                dt = parsedate_to_datetime(stamp)
            except ValueError:
                dt = datetime.fromisoformat(stamp)
            if not dt.tzinfo:
                dt = dt.replace(tzinfo=UTC)
            if dt > now:
                continue
            row = sanitize_item(source, fields["link"], fields["title"],
                                fields.get("description") or fields.get("summary", ""), dt)
            if row:
                entries[row["url"]] = row
        except (ValueError, KeyError, TypeError, OverflowError):
            continue
    if not entries:
        raise ValueError("no valid headlines")
    return sorted(entries.values(), key=lambda r: r["published_utc"], reverse=True)[:5]


def risk_summary(items, now, feeds_ok):
    topics = Counter(i["topic"] for i in items)
    zones = Counter(z for i in items for z in i["zones"])
    # One fresh high-risk article contributes six points, capped at 100 in aggregate.
    score = sum(2*i["risk"]*math.exp(-max(0, (now-datetime.fromisoformat(i["published_utc"])).total_seconds())/64800)
                for i in items)
    score = round(min(100., score), 2)
    return dict(headline_risk_score=score, risk_band="HIGH" if score >= 65 else "MEDIUM" if score >= 30 else "LOW",
                topic_counts={k: topics[k] for k in TOPICS}, geo_zones={k: zones[k] for k in ZONES}, feeds_ok=feeds_ok)
