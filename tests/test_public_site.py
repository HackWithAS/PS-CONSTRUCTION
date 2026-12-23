"""Offline smoke tests for the public static site, not the employee backend."""
from html.parser import HTMLParser
import json
from pathlib import Path
import unittest
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://psconstructiongurugram.vercel.app"
PUBLIC = (
    "index.html",
    "civil-construction-gurugram.html",
    "labour-contractor-gurugram.html",
    "payment-schedule.html",
    "site-payment-schedules.html",
)
SEARCH_PAGES = PUBLIC[:3]
DOCUMENTS = (
    "PS-Construction-Blank-Agreement.pdf",
    "ps-main-schedule.pdf",
    "ps-site-schedules.pdf",
)


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.duplicate_ids = []
        self.links = []
        self.downloads = []
        self.canonicals = []
        self.description = []
        self.structured_data = []
        self._json = None
        self._title = False
        self.title = ""
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if fields.get("id"):
            if fields["id"] in self.ids:
                self.duplicate_ids.append(fields["id"])
            self.ids.add(fields["id"])
        for attribute in ("href", "src"):
            if fields.get(attribute):
                self.links.append(fields[attribute])
        if tag == "object" and fields.get("data"):
            self.links.append(fields["data"])
        if tag == "a" and "download" in fields:
            self.downloads.append(fields.get("href", ""))
        if tag == "link" and "canonical" in fields.get("rel", "").split():
            self.canonicals.append(fields.get("href", ""))
        if tag == "meta" and fields.get("name", "").lower() == "description":
            self.description.append(fields.get("content", ""))
        if tag == "title":
            self._title = True
        if tag == "script" and fields.get("type") == "application/ld+json":
            self._json = []

    def handle_data(self, data):
        if self._title:
            self.title += data
        if self._json is not None:
            self._json.append(data)

    def handle_endtag(self, tag):
        if tag == "title":
            self._title = False
        if tag == "script" and self._json is not None:
            self.structured_data.append("".join(self._json))
            self._json = None


def resolve_link(page, link):
    """Return the local path and fragment, or None for external links.

    Only local files are checked. No HTTP requests are made.
    """
    base = ORIGIN + "/" + page
    target = urlsplit(urljoin(base, link))
    if target.scheme not in ("http", "https") or target.netloc != urlsplit(ORIGIN).netloc:
        return None
    relative = unquote(target.path).lstrip("/") or "index.html"
    if relative.endswith("/"):
        relative += "index.html"
    resolved = (ROOT / relative).resolve()
    if not resolved.is_relative_to(ROOT):
        raise ValueError("Link escapes repository root")
    return resolved, unquote(target.fragment)


def canonical_path(page):
    return ORIGIN + ("/" if page == "index.html" else "/" + page)


class PublicSiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = {
            path: Page((ROOT / path).read_text(encoding="utf-8")) for path in PUBLIC
        }

    def test_public_pages_have_titles_descriptions_and_unique_ids(self):
        for name, page in self.pages.items():
            with self.subTest(page=name):
                self.assertTrue(page.title.strip())
                self.assertEqual(len(page.description), 1)
                self.assertTrue(page.description[0].strip())
                self.assertFalse(page.duplicate_ids)

    def test_internal_links_assets_and_fragments(self):
        for name, page in self.pages.items():
            for link in page.links:
                with self.subTest(page=name, link=link):
                    resolved = resolve_link(name, link)
                    if resolved is None:
                        continue
                    file, fragment = resolved
                    self.assertTrue(file.is_file(), f"Missing local file: {file.name}")
                    relative = file.relative_to(ROOT).as_posix()
                    # Never parse or open a worker portal or any backend.
                    if fragment and relative in self.pages:
                        self.assertIn(fragment, self.pages[relative].ids)

    def test_document_downloads_and_pdf_headers(self):
        homepage = self.pages["index.html"]
        for name in DOCUMENTS:
            with self.subTest(document=name):
                self.assertIn(name, homepage.downloads)
                with (ROOT / name).open("rb") as document:
                    self.assertEqual(document.read(5), b"%PDF-")
        self.assertIn("ps-main-schedule.pdf", self.pages["payment-schedule.html"].downloads)
        self.assertIn("ps-site-schedules.pdf", self.pages["site-payment-schedules.html"].downloads)

    def test_search_metadata_and_sitemap_match(self):
        expected = {canonical_path(page) for page in SEARCH_PAGES}
        root = ET.parse(ROOT / "sitemap.xml").getroot()
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        actual = {element.text for element in root.findall("s:url/s:loc", ns)}
        self.assertEqual(actual, expected)
        for name in SEARCH_PAGES:
            with self.subTest(page=name):
                page = self.pages[name]
                self.assertEqual(page.canonicals, [canonical_path(name)])
                self.assertTrue(page.structured_data)
                for block in page.structured_data:
                    self.assertIsInstance(json.loads(block), (dict, list))
        self.assertIn(
            f"Sitemap: {ORIGIN}/sitemap.xml",
            (ROOT / "robots.txt").read_text(encoding="utf-8").splitlines(),
        )

    def test_manifest_start_url_and_icons_exist(self):
        manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
        targets = [manifest["start_url"]] + [icon["src"] for icon in manifest["icons"]]
        for target in targets:
            with self.subTest(target=target):
                resolved = resolve_link("index.html", target)
                self.assertIsNotNone(resolved)
                self.assertTrue(resolved[0].is_file())

    def test_local_resolution_boundaries(self):
        self.assertIsNone(resolve_link("index.html", "https://example.invalid/"))
        self.assertIsNone(resolve_link("index.html", "mailto:test@example.invalid"))
        self.assertEqual(resolve_link("index.html", "/#documents"), (ROOT / "index.html", "documents"))
        self.assertEqual(resolve_link("payment-schedule.html", "../index.html"), (ROOT / "index.html", ""))
        with self.assertRaises(ValueError):
            resolve_link("index.html", "/%2e%2e/outside.txt")


if __name__ == "__main__":
    unittest.main()
