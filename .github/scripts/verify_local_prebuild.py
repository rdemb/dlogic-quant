"""Static checks for Windows without Ruby. Requires PyYAML and tzdata on Windows."""
import re
import struct
import subprocess
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

import yaml
from validate_editorial import AUDIT_PATTERNS, ROOT, iter_public_sources
from validate_rendered_site import DocumentParser, strip_baseurl


class StrictYaml(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        result = super().construct_mapping(node, deep)
        if len(result) != len(node.value):
            raise ValueError("duplicate YAML field")
        return result


def front(text):
    if not text.startswith("---\n"):
        return {}, text
    parts = re.split(r"(?m)^---[ \t]*$", text, maxsplit=2)
    if len(parts) != 3:
        raise ValueError("unclosed front matter")
    if bare := re.search(r"(?m)^\s*(?:- )?\w+: [+-]?\d+(?:,\d+)+\s*$", parts[1]):
        raise ValueError("Jekyll reads this as an integer, quote it: "+bare[0].strip())
    return yaml.load(parts[1], Loader=StrictYaml) or {}, parts[2]


def prose_issues(body):
    clean = re.sub(r"(?s)\x60{3}.*?\x60{3}|\x60[^\x60]*\x60|<!--.*?-->|<[^>]+>", "", body)
    clean = re.sub(r"(?m)^(?:    .*|\t.*|[| :\t-]+)$", "", clean)
    return bool(re.search(r"--|\.{3}", clean))


def main():
    config = yaml.load((ROOT/"_config.yml").read_text(encoding="utf8"), Loader=StrictYaml)
    base = config["baseurl"]
    issues = []
    if config.get("strict_front_matter") is not True or config.get("future") is not False:
        issues.append("unsafe front matter settings")
    if not {".remember", ".github", "tools", "scripts", "tests", "pyproject.toml", "requirements.txt"} <= set(config["exclude"]):
        issues.append("publication exclusions")
    if not (ROOT/config["logo"].lstrip("/")).is_file():
        issues.append("missing logo")
    for default in config.get("defaults", []):
        image = default.get("values", {}).get("image")
        if image and (not image.startswith("/assets/") or not (ROOT/image[1:]).is_file()):
            issues.append("invalid default image")
    docs = {}
    routes = {"/feed.xml", "/sitemap.xml", "/robots.txt"}
    sources = iter_public_sources()+[ROOT/f for f in ("brain.json", "search.json", "llms.txt", "robots.txt")]
    sources.extend((ROOT/".github/workflows").glob("*.yml"))
    for path in sources:
        rel = path.relative_to(ROOT).as_posix()
        if path.name in config["exclude"]:
            continue
        text = path.read_text(encoding="utf-8-sig")
        try:
            if path.suffix in (".yml", ".yaml"):
                yaml.load(text, Loader=StrictYaml)
                continue
            meta, body = front(text)
            if meta.get("layout") == "brief":
                mode = meta.get("mode")
                if (mode not in {"weekly", "ldn", "ny", "mid", "eod"} or len(meta.get("kpis", [])) != 4
                        or any(rx.search(text) for rx in AUDIT_PATTERNS.values())):
                    issues.append(rel+" | brief contract")
                if not all(meta.get(k) for k in ("regime", "markets", "calendar", "fb_copy")) or (
                        not meta.get("headlines") and not (mode == "mid" and "Czekamy na kolejne publikacje" in body)):
                    issues.append(rel+" | incomplete issue")
                image_key = path.stem
                if meta.get("live"):
                    image_key = f"live-{mode}"
                    route = f"/odprawy/{mode}/"
                    version = meta.get("version", "")
                    if (rel != f"odprawy-{mode}.html" or meta.get("permalink") != route
                            or not re.fullmatch(r"\d{8}-\d{2}", version)
                            or not meta.get("fb_copy", "").endswith(route+"?v="+version)):
                        issues.append(rel+" | live route")
                if meta.get("image") == "/assets/og/"+image_key+".png" and (ROOT/meta["image"][1:]).is_file():
                    with (ROOT/meta["image"][1:]).open("rb") as png:
                        header = png.read(26)
                    if (header[:8] != b"\x89PNG\r\n\x1a\n" or
                            header[16:26] != struct.pack(">IIBB", 1200, 630, 8, 2)):
                        issues.append(rel+" | invalid RGB preview")
                else:
                    issues.append(rel+" | brief preview path")
                for row in meta.get("calendar", [])+meta.get("headlines", []):
                    if not row.get("url", "").startswith("https://"):
                        issues.append(rel+" | brief URL")
            image = meta.get("image")
            if image and (not image.startswith("/assets/") or base+"/" in image or
                          not (ROOT/image[1:]).is_file()):
                issues.append(rel+" | image")
            if path.suffix == ".md" and prose_issues(body):
                issues.append(rel+" | Kramdown")
            route = meta.get("permalink", "/"+path.name)
            if path.parent.name in ("_layouts", "_includes"):
                route = "/"+rel
            if path.name == "index.html":
                route = "/"
            if path.parent.name == "_posts":
                route = meta.get("permalink", "/"+path.stem.replace("-", "/", 3)+"/")
            if route in docs:
                issues.append(rel+" | duplicate route "+route)
            routes.add(route)
            body = re.sub(r"""\{\{\s*(['"])(.*?)\1\s*\|\s*relative_url\s*\}\}""",
                          lambda m: base+m[2], body)
            parser = DocumentParser(path)
            parser.feed(body)
            parser.close()
            doc = parser.document
            docs[route] = (rel, doc, meta.get("layout"))
            for link in re.findall(r"\]\(([^)\s]+)\)", body) if path.suffix == ".md" else []:
                doc.references.append((0, "a", "href", link))
        except (ValueError, yaml.YAMLError) as exc:
            issues.append(f"{rel} | {exc}")
    count = 0
    for route, (rel, doc, layout) in docs.items():
        ids = doc.ids.copy()
        seen = set()
        while layout and "/_layouts/"+layout+".html" in docs:
            if layout in seen:
                issues.append(rel+" | cyclic layout")
                break
            seen.add(layout)
            _, parent, layout = docs["/_layouts/"+layout+".html"]
            ids.update(parent.ids)
        for key, n in ids.items():
            if n > 1 and "{" not in key:
                issues.append(rel+" | duplicate-id "+key)
        for line, tag, attr, value in doc.references:
            if value.startswith("#") and len(value) > 1 and "{" not in value:
                if rel.endswith(".html") and unquote(value[1:]) not in ids:
                    issues.append(rel+" | fragment "+value)
                continue
            if "{" in value or value.startswith(("//", "#")):
                continue
            parsed = urlsplit(value)
            if parsed.scheme == "javascript":
                issues.append(rel+" | unsafe link")
            if parsed.scheme or not parsed.path:
                continue
            count += 1
            url = strip_baseurl(unquote(urljoin(base+route, parsed.path)), base)
            if not url or (url not in routes and not (url.startswith("/assets/") and (ROOT/url[1:]).is_file())):
                issues.append(f"{rel}:{line} | link {value}")
            elif parsed.fragment and url in docs and parsed.fragment.startswith(("dlq-", "c-")):
                if parsed.fragment not in docs[url][1].ids:
                    issues.append(rel+" | fragment "+value)
    expected = {"data-src", "data-cross", "data-calendar", "data-equities", "data-vol", "data-macro",
                "data-news", "data-health"}
    for route, required in [("/terminal/", expected), ("/odprawy/", {"data-src", "data-vol", "data-news"})]:
        if route not in docs:
            issues.append(route+" | missing route")
            continue
        refs = {a for _, _, a, _ in docs[route][1].references}
        if required-refs:
            issues.append(route+" | missing data references")
    for mode in ("ldn", "ny", "mid", "eod"):
        if docs.get(f"/odprawy/{mode}/", (None,))[0] != f"odprawy-{mode}.html":
            issues.append(mode+" | missing live edition")
    for name in ("terminal.html", "odprawy.html", "_layouts/brief.html", "assets/css/terminal.css",
                 "assets/js/quant-visuals.js", ".github/scripts/brief_engine/narrative.py",
                 "assets/css/brief.css", "assets/js/terminal.js", "assets/js/brief.js", "assets/js/quant-core.js"):
        text = (ROOT/name).read_text(encoding="utf8")
        if "innerHTML" in text or any(rx.search(text) for rx in AUDIT_PATTERNS.values()):
            issues.append(name+" | terminal guard")
        if name.endswith(".html") and any(not value.startswith(("dlq-", "dlqb-"))
                for attr in re.findall(r'\b(?:class|id)="([^"]+)"', text) for value in attr.split()):
            issues.append(name+" | markup prefix")
    for script in ("validate_editorial", "validate_security_boundary"):
        result = subprocess.run([sys.executable, Path(__file__).with_name(script+".py")], cwd=ROOT, capture_output=True)
        output = result.stdout.decode(errors="replace").strip().splitlines()
        if result.returncode:
            issues.append(script+" | "+str(output[-8:])+result.stderr.decode(errors="replace"))
        elif output:
            print(output[-1])
    print(f"STATIC_DOCUMENTS={len(docs)} LOCAL_LINKS={count}")
    for error in issues:
        print(error)
    print("LOCAL_PREBUILD_AUDIT="+("FAIL" if issues else "PASS"))
    return 2 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())
