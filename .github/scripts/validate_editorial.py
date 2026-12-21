#!/usr/bin/env python3
"""Validate public source content without rewriting author files."""
from __future__ import annotations

import pathlib
import re
import subprocess
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
INCLUDE_SUFFIXES = {".md", ".html", ".yml", ".yaml"}
EXCLUDED_PARTS = {".git", ".github", "assets", "vendor", "_site", ".remember"}

AUDIT_PATTERNS = {
    "em_dash": re.compile("\u2014"),
    "en_dash": re.compile("\u2013"),
    "unicode_ellipsis": re.compile("\u2026"),
    "decorative_arrow": re.compile("[\u2190\u2192]"),
    "decorative_check": re.compile("\u2713"),
    "formulaic_to_nie": re.compile(r"\bto nie (?:jest|są|był|była|było)\b", re.I),
    "formal_l\u0065cz": re.compile(r"\bl[e]cz\b", re.I),
    "formulaic_transition": re.compile(r"\bto[ ]prowadzi do\b", re.I),
    "formulaic_key": re.compile(r"\b(?:n[a]jważniejsz\w+|k[l]uczow\w+)\b", re.I),
    "legacy_desk_markup": re.compile(r"\bd[k]-[a-z0-9-]+", re.I),
    "legacy_desk_dependency": re.compile(
        r"(?:site\.data\.desk|assets/js/desk\.js|window\.DESK)"
    ),
    "private_local_path": re.compile(
        r"(?:[A-Za-z]:\\U[s]ers\\|[A-Za-z]:/U[s]ers/|/U[s]ers/[^/\s]+/|G[e]bruiker)", re.I
    ),
    "private_desk_leak": re.compile(r"\bnq[-_ ]?desk\b", re.I),
}
FORBIDDEN = {
    "em_dash",
    "en_dash",
    "unicode_ellipsis",
    "decorative_arrow",
    "decorative_check",
    "legacy_desk_markup",
    "legacy_desk_dependency",
    "private_local_path",
    "private_desk_leak",
}


def iter_public_sources() -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for path in ROOT.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in INCLUDE_SUFFIXES:
            continue
        relative = path.relative_to(ROOT)
        if any(part in EXCLUDED_PARTS for part in relative.parts):
            continue
        files.append(path)
    return sorted(files)


def main() -> int:
    tracked = subprocess.run(["git", "ls-files", ".remember"], cwd=ROOT, capture_output=True)
    if tracked.returncode or tracked.stdout.strip():
        print("EDITORIAL_SOURCE_AUDIT=FAIL remember-check")
        return 2
    totals: Counter[str] = Counter()
    by_file: dict[str, Counter[str]] = defaultdict(Counter)

    files = iter_public_sources()
    for path in files:
        text = path.read_text(encoding="utf-8")
        relative = path.relative_to(ROOT).as_posix()
        for name, pattern in AUDIT_PATTERNS.items():
            count = len(pattern.findall(text))
            if count:
                totals[name] += count
                by_file[relative][name] += count

    print(f"PUBLIC_SOURCE_FILES={len(files)}")
    print("EDITORIAL_AUDIT_TOTALS")
    for name in sorted(AUDIT_PATTERNS):
        print(f"{name}={totals[name]}")

    if by_file:
        print("EDITORIAL_AUDIT_BY_FILE")
        for relative, counts in sorted(by_file.items()):
            summary = ", ".join(
                f"{name}:{counts[name]}" for name in sorted(counts)
            )
            print(f"{relative} | {summary}")

    forbidden_total = sum(totals[name] for name in FORBIDDEN)
    if forbidden_total:
        print(f"EDITORIAL_SOURCE_AUDIT=FAIL forbidden={forbidden_total}")
        return 2

    print(f"EDITORIAL_SOURCE_AUDIT=PASS forbidden=0 warnings={sum(totals.values())}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
