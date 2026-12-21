"""Audit text files in the publication repository, including tools and assets."""
import html
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import unquote

from market_pipeline.update_market_data import digest

ROOT = Path(__file__).resolve().parents[2]
EXT = set(".md .html .yml .yaml .json .js .css .py .svg .txt .xml .csv .toml .mjs .ts .sh .ps1".split())
RULES = {
    "private": r"hy[p]erquant|n[q][_\s-]?(?:desk|lab)|centaur[-_ ]?brief|edge[-_ ]?ledger|nt8[-_ ]?log",
    "local": r"[a-z]:[\\/]+u[s]ers[\\/]|/u[s]ers/|g[e]bruiker|\.g[e]mini\b|app[d]ata\b",
    "account": r"\b(?:account(?:[ _-]?(?:id|number|no|login|num))?|login|konto|nr konta|numer konta)[\s:#=\"']*\d{5,}\b|\b[A-Z]{2}\d{2}(?:\s?\d{4}){5,7}\b",
    "secret": r"(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|xox[baprs]-)[\w-]{16,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|-----BEGIN [\w ]*PRIVATE KEY|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}",
    "credential": r"""\b(?:\w*api[_-]?key|password|token|secret|access_token|authorization|client_secret)["']?\s*[:=]\s*["']?(?!\$\{\{)[a-z0-9_+./=-]{12,}|\bbearer\s+[\w.-]{16,}""",
    "promise": r"system\s+zarabia|sygnał\s+kupna|buy\s+now",
}
ENVELOPE = set("schema_version generated_at_utc source_status data_quality attribution checksum_sha256 data is_seed_fallback".split())
SOURCES = set("Auctions BLS BTC ETH DCOILBRENTEU DCOILWTICO DTWEXBGS ECB EFFR IORB RRP SOFR STLFSI4 TGA TIPS UST WALCL WRESBAL WTREGEN".split())
KEYS = SOURCES | set("""
10Y 2Y 2s10s 30Y 3M 3m10y 5Y AR1 AR2 AUD CAD CHF D20 D60 EUR GBP JPY NZD N_eff R RV30D RV7D RV90D
R_clean US10Y US2Y USD as_of auction_date auctions bid_to_cover_ratio breakeven10 carried_forward
category close consecutive_failures crypto date_utc eigenvalues events fx high_yield history
horizon_days_remaining horizon_warning id impact labels lambda_minus lambda_plus last_success_utc
levels net_liquidity note rate_rv_bp seed seed_sources simulated_sources sofr_iorb source_url sources
stale stale_sources status strength term title total_accepted venue tentative z_basis z13w z4w
""".split())
MACRO = "z_basis 2s10s 3m10y breakeven10 sofr_iorb rate_rv_bp levels net_liquidity z4w z13w auctions "
FIELDS = {
    "market_snapshot": MACRO+"crypto strength fx events horizon_warning history",
    "macro_liquidity": MACRO+"sources",
    "calendar": "events sources horizon_warning horizon_days_remaining",
    "cross_asset": "crypto strength fx labels D20 D60 sources",
    "health": "sources",
}


def unique(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError("duplicate key")
    return dict(pairs)


def validate_keys(obj):
    if isinstance(obj, dict):
        if obj.keys()-KEYS:
            raise ValueError("unknown field")
        for value in obj.values():
            validate_keys(value)
    if isinstance(obj, list):
        for value in obj:
            validate_keys(value)


def snapshot(name, text):
    obj = json.loads(text, object_pairs_hook=unique)
    if name not in FIELDS or set(obj) != ENVELOPE or obj["schema_version"] != 1:
        raise ValueError("envelope")
    if set(obj["data"]) != set(FIELDS[name].split()) or set(obj["source_status"]) != SOURCES:
        raise ValueError("schema")
    if set(obj["data_quality"]) != {"note", "seed_sources", "simulated_sources", "stale_sources"}:
        raise ValueError("quality")
    required = set("as_of seed carried_forward stale status last_success_utc".split())
    if name == "health":
        required.add("consecutive_failures")
        if obj["data"]["sources"] != obj["source_status"]:
            raise ValueError("inconsistent status")
    if any(set(status) != required for status in obj["source_status"].values()):
        raise ValueError("source status")
    if not isinstance(obj["attribution"], list) or not all(isinstance(s, str) for s in obj["attribution"]):
        raise ValueError("attribution")
    for value in obj.values():
        validate_keys(value)
    if digest(obj["data"]) != obj["checksum_sha256"]:
        raise ValueError("checksum")


def audit_text(path, text):
    if path == "public-claims.html":
        # The existing policy quotes the exact prohibited phrase as a negative example.
        text = re.sub(r"<td>SYSTEM ZAR[A]BIA</td>(?=<td>Zwrot całkowicie zakazany bez pełnej, aktualnej)", "", text, count=1)
    decoded = html.unescape(unquote(text))
    if path.startswith("assets/data/") and path.endswith(".json"):
        try:
            decoded += "\n"+json.dumps(json.loads(text), ensure_ascii=False)
        except ValueError:
            return ["invalid JSON"]
    issues = [name for name, rx in RULES.items() if re.search(rx, decoded, re.I)]
    if path.startswith("assets/data/") and path.endswith(".json"):
        try:
            snapshot(Path(path).stem, text)
        except (ValueError, KeyError, TypeError, AttributeError) as err:
            issues.append("invalid public JSON: "+type(err).__name__)
    return issues


def main():
    failures = []
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    count = 0
    for p in ROOT.rglob("*"):
        rel = p.relative_to(ROOT).as_posix()
        if rel.split("/")[0] in {".git", "_site", ".remember", "vendor", ".jekyll-cache"} and rel not in tracked:
            continue
        if not p.is_file():
            continue
        if p.name.startswith(".env") or p.suffix.lower() in {".pem", ".key", ".pfx"}:
            failures.append(rel+" | private file")
        if p.suffix.lower() not in EXT:
            continue
        if p.is_symlink():
            failures.append(rel+" | symlink")
            continue
        count += 1
        for reason in audit_text(rel, p.read_text(encoding="utf-8-sig")):
            failures.append(rel+" | "+reason)
    print(f"SECURITY_FILES={count}")
    for issue in failures:
        print(issue)
    print("SECURITY_BOUNDARY_AUDIT="+("FAIL" if failures else "PASS"))
    return 2 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
