"""Check local files, outbound links, and production metadata offline."""

import json
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

DOMAIN = "thibautmelen.com"
HOME = f"https://{DOMAIN}/"
NAME = "Thibaut Mélen"
SITEMAP_NAMESPACE = "{http://www.sitemaps.org/schemas/sitemap/0.9}"

CSS_URL = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)""", re.I)
CSS_IMPORT = re.compile(r"""@import\s+["']([^"']+)["']""", re.I)
JS_IMPORT = re.compile(
    r"""^\s*(?:import|export)\s+(?:[\w*$,{}\s]+?\s+from\s+)?["']([^"']+)["']""",
    re.M,
)
JS_DYNAMIC_IMPORT = re.compile(r"""\bimport\(\s*["']([^"']+)["']\s*\)""")


def srcset_urls(value):
    while value:
        words = value.lstrip(" ,\t\n\r\f").split(None, 1)
        if not words:
            return
        url, *rest = words
        yield url.rstrip(",")
        value = rest[0] if rest else ""
        if not url.endswith(","):
            value = value.partition(",")[2]


def css_urls(value):
    for match in CSS_URL.finditer(value):
        yield next(part for part in match.groups() if part is not None)


def module_urls(value):
    yield from JS_IMPORT.findall(value)
    yield from JS_DYNAMIC_IMPORT.findall(value)


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.references = []
        self.links = []
        self.ids = Counter()
        self.canonicals = []
        self.meta = defaultdict(list)
        self.headings = []
        self.titles = []
        self.jsonld = []
        self.in_head = False
        self.in_title = False
        self.in_h1 = False
        self.in_jsonld = False
        self.in_module = False

    def handle_starttag(self, tag, attributes):
        attrs = {key: value or "" for key, value in attributes}
        if attrs.get("id"):
            self.ids[attrs["id"]] += 1
        if tag == "head":
            self.in_head = True
        if tag == "title" and self.in_head:
            self.in_title = True
            self.titles.append([])
        if tag == "h1":
            self.in_h1 = True
            self.headings.append([])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs)
        if self.in_head and tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonicals.append(attrs.get("href", ""))
        if self.in_head and tag == "meta":
            key = attrs.get("property", attrs.get("name", "")).lower()
            self.meta[key].append(attrs.get("content", "").strip())
        if tag == "script" and attrs.get("type") == "application/ld+json":
            self.in_jsonld = True
            self.jsonld.append([])
        if tag == "script" and attrs.get("type") == "module" and not attrs.get("src"):
            self.in_module = True
        for key in ("src", "href", "xlink:href", "poster", "data-href"):
            if attrs.get(key):
                self.references.append((tag, attrs[key]))
        self.references.extend((tag, url) for url in srcset_urls(attrs.get("srcset", "")))
        for value in attrs.values():
            self.references.extend((tag, url) for url in css_urls(value))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False
        if tag == "h1":
            self.in_h1 = False
        if tag == "script":
            self.in_jsonld = False
            self.in_module = False

    def handle_data(self, data):
        if self.in_title:
            self.titles[-1].append(data)
        if self.in_h1:
            self.headings[-1].append(data)
        if self.in_jsonld:
            self.jsonld[-1].append(data)
        if self.in_module:
            self.references.extend(("script", url) for url in module_urls(data))


def schema_images(node):
    if isinstance(node, dict):
        if isinstance(node.get("image"), str):
            yield node["image"]
        for child in node.values():
            yield from schema_images(child)
    if isinstance(node, list):
        for child in node:
            yield from schema_images(child)


def file_references(path, source):
    # These patterns cover the portfolio's literal CSS URLs and module paths.
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.S)
    if path.suffix == ".css":
        yield from css_urls(source)
        yield from CSS_IMPORT.findall(source)
    if path.suffix in (".js", ".mjs"):
        yield from module_urls(source)


def check_site(root):
    errors = []
    files = set()
    svg_ids = {}

    def read(path):
        try:
            return path.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as error:
            errors.append(f"{path.relative_to(root)}: {getattr(error, 'strerror', None) or error}")
            return ""

    def check_reference(source, url, tag=""):
        url = url.strip()
        if not url:
            return
        label = f"{source.relative_to(root)} → {url}"
        if url.startswith("#"):
            if url != "#" and unquote(url[1:]) not in page.ids:
                errors.append(f"{label}: document fragment missing")
            return
        try:
            resolved = urlsplit(urljoin(HOME + source.relative_to(root).as_posix(), url))
            local = resolved.hostname == DOMAIN and resolved.scheme in ("http", "https")
        except ValueError:
            errors.append(f"{label}: invalid URL")
            return
        if not local:
            return

        path = unquote(resolved.path)
        if "\0" in path:
            errors.append(f"{label}: invalid file path")
            return
        target = root / path.lstrip("/")
        if target.is_dir():
            target /= "index.html"
        if root not in target.resolve().parents:
            errors.append(f"{label}: path leaves the checkout")
            return
        if not target.is_file():
            errors.append(f"{label}: file missing")
            return
        # macOS can resolve case mismatches that would 404 on GitHub Pages.
        for part in (target, *target.parents):
            if part == root:
                break
            if not any(entry.name == part.name for entry in part.parent.iterdir()):
                errors.append(f"{label}: file path case differs on disk")
                return

        if tag == "use" and resolved.fragment and target.suffix == ".svg":
            if target not in svg_ids:
                try:
                    svg_ids[target] = {node.get("id") for node in ET.parse(target).iter()}
                except ET.ParseError as error:
                    errors.append(f"{target.relative_to(root)}: invalid SVG ({error})")
                    svg_ids[target] = set()
            if unquote(resolved.fragment) not in svg_ids[target]:
                errors.append(f"{label}: SVG fragment missing")

        if target not in files:
            files.add(target)
            if target.suffix in (".css", ".js", ".mjs"):
                for reference in file_references(target, read(target)):
                    check_reference(target, reference)

    index = root / "index.html"
    page = Page()
    page.feed(read(index))
    page.close()
    for identity, count in page.ids.items():
        if count > 1:
            errors.append(f"index.html: duplicate ID {identity!r}")
    for tag, url in page.references:
        check_reference(index, url, tag)
    for attrs in page.links:
        href = attrs["href"]
        try:
            url = urlsplit(urljoin(HOME, href))
        except ValueError:
            continue  # The reference check already reports malformed URLs.
        if url.scheme in ("http", "https") and url.hostname != DOMAIN:
            if attrs.get("target", "").lower() != "_blank" or "noopener" not in attrs.get("rel", "").lower().split():
                errors.append(f"index.html → {href}: expected a new tab with noopener")
    entities = defaultdict(list)
    for parts in page.jsonld:
        try:
            data = json.loads("".join(parts))
        except json.JSONDecodeError as error:
            errors.append(f"index.html: invalid JSON-LD ({error})")
            continue
        for url in schema_images(data):
            check_reference(index, url)
        if isinstance(data, dict) and isinstance(data.get("@graph"), list):
            for node in data["@graph"]:
                if isinstance(node, dict) and isinstance(node.get("@type"), str):
                    entities[node["@type"]].append(node)

    titles = ["".join(parts).strip() for parts in page.titles]
    descriptions = page.meta["description"]
    if len(titles) != 1 or not titles[0] or titles != page.meta["og:title"]:
        errors.append("index.html: expected one title matching og:title")
    if len(descriptions) != 1 or not descriptions[0] or descriptions != page.meta["og:description"]:
        errors.append("index.html: expected one description matching og:description")

    websites, profiles = entities["WebSite"], entities["ProfilePage"]
    if len(websites) != 1 or len(profiles) != 1:
        errors.append("index.html: expected one WebSite and one ProfilePage")
    else:
        website, profile = websites[0], profiles[0]
        if website.get("url") != HOME or website.get("name") != NAME or page.meta["og:site_name"] != [NAME]:
            errors.append("index.html: WebSite name and canonical URL disagree with the homepage")
        if (profile.get("url") != HOME or profile.get("isPartOf") != {"@id": website.get("@id")}
            or [profile.get("name")] != titles or [profile.get("description")] != descriptions):
            errors.append("index.html: ProfilePage metadata disagrees with the homepage")
        person = profile.get("mainEntity")
        if not isinstance(person, dict) or person.get("@type") != "Person" or person.get("name") != NAME:
            errors.append("index.html: ProfilePage must identify Thibaut Mélen as its main Person")
        else:
            linked = {attrs["href"] for attrs in page.links}
            profile_links = person.get("sameAs")
            if not isinstance(profile_links, list) or not profile_links or any(
                not isinstance(url, str) or url not in linked for url in profile_links
            ):
                errors.append("index.html: Person.sameAs must use profile URLs linked on the page")
    headings = [" ".join("".join(parts).split()) for parts in page.headings]
    if headings != [NAME]:
        errors.append(f"index.html: expected one H1 reading {NAME!r}, found {headings!r}")
    if page.canonicals != [HOME]:
        errors.append(f"index.html: expected one canonical URL of {HOME}")
    if page.meta["og:url"] != [HOME]:
        errors.append(f"index.html: expected one og:url of {HOME}")
    if any(re.search(r"\b(?:noindex|none)\b", value, re.I) for value in page.meta["robots"]):
        errors.append("index.html: robots metadata blocks indexing")

    images = page.meta["og:image"]
    og_image = images[0] if len(images) == 1 else ""
    if not og_image.startswith(HOME) or not urlsplit(og_image).path.strip("/"):
        errors.append(f"index.html: expected one og:image on {HOME}")
    for url in images + page.meta["twitter:image"]:
        check_reference(index, url)

    if read(root / "CNAME").strip() != DOMAIN:
        errors.append(f"CNAME: expected {DOMAIN}")
    robots = defaultdict(list)
    for line in read(root / "robots.txt").splitlines():
        key, separator, value = line.split("#", 1)[0].partition(":")
        if separator:
            robots[key.strip().lower()].append(value.strip())
    if robots["sitemap"] != [HOME + "sitemap.xml"]:
        errors.append(f"robots.txt: expected one Sitemap of {HOME}sitemap.xml")
    if "*" not in robots["user-agent"] or any(robots["disallow"]):
        errors.append("robots.txt: expected wildcard crawling with no blocked paths")

    try:
        sitemap = ET.fromstring(read(root / "sitemap.xml"))
        locations = sitemap.findall(f"{SITEMAP_NAMESPACE}url/{SITEMAP_NAMESPACE}loc")
        if sitemap.tag != SITEMAP_NAMESPACE + "urlset" or [loc.text for loc in locations] != [HOME]:
            errors.append(f"sitemap.xml: expected a URL set containing only {HOME}")
    except ET.ParseError as error:
        errors.append(f"sitemap.xml: invalid XML ({error})")

    return list(dict.fromkeys(errors)), len(files)


if __name__ == "__main__":
    errors, count = check_site(Path(__file__).resolve().parents[1])
    if errors:
        print("\n".join(f"FAIL {error}" for error in errors), file=sys.stderr)
        sys.exit(1)
    print(f"OK {count} local files, outbound links, H1 and production metadata")
