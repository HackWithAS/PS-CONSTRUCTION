"""Offline checks for public SEO and portal noindex metadata.

Noindex is a request to search crawlers, not an authorization control.
These tests examine source metadata only; they do not open a live portal.
"""
from html.parser import HTMLParser
from pathlib import Path
import re
import unittest
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://psconstructiongurugram.vercel.app"
SEARCH_PAGES = (
    "index.html",
    "civil-construction-gurugram.html",
    "labour-contractor-gurugram.html",
)
PUBLIC = SEARCH_PAGES + ("payment-schedule.html", "site-payment-schedules.html")
PORTALS = ("admin-dashboard.html", "labour-dashboard.html")


class HeadRobots(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_head = False
        self.finished = False
        self.directives = {}

    def handle_starttag(self, tag, attrs):
        if self.finished:
            return
        if tag == "head":
            self.in_head = True
        if not self.in_head or tag != "meta":
            return
        fields = dict(attrs)
        name = (fields.get("name") or "").lower()
        if name in ("robots", "googlebot"):
            tokens = (fields.get("content") or "").lower().replace(",", " ").split()
            self.directives.setdefault(name, set()).update(tokens)

    def handle_endtag(self, tag):
        if tag == "head" and self.in_head:
            self.in_head = False
            self.finished = True


def head_directives(path):
    parser = HeadRobots()
    with path.open(encoding="utf-8") as source:
        for line in source:
            # Stop at the head boundary even if the parser buffers a style
            # or script block. Never inspect the subsequent portal body.
            boundary = re.search(r"</head\s*>", line, re.IGNORECASE)
            parser.feed(line[:boundary.end()] if boundary else line)
            if boundary or parser.finished:
                break
    parser.close()
    if not parser.finished:
        raise ValueError(f"Missing closed head in {path.name}")
    return parser.directives


def public_url(page):
    return ORIGIN + ("/" if page == "index.html" else "/" + page)


class SearchIndexabilityTests(unittest.TestCase):
    def test_portal_heads_request_noindex(self):
        for page in PORTALS:
            with self.subTest(page=page):
                directives = head_directives(ROOT / page)
                self.assertIn("noindex", directives.get("robots", set()))
                self.assertNotIn("index", directives.get("robots", set()))
                self.assertNotIn("index", directives.get("googlebot", set()))

    def test_public_pages_remain_indexable_in_source(self):
        for page in PUBLIC:
            with self.subTest(page=page):
                directives = head_directives(ROOT / page)
                for name in ("robots", "googlebot"):
                    self.assertFalse({"noindex", "none"} & directives.get(name, set()))

    def test_robots_keeps_noindex_visible_and_public_pages_crawlable(self):
        robots = RobotFileParser()
        robots.parse((ROOT / "robots.txt").read_text(encoding="utf-8").splitlines())
        for page in PUBLIC + PORTALS:
            with self.subTest(page=page):
                self.assertTrue(robots.can_fetch("Googlebot", public_url(page)))

    def test_sitemap_keeps_only_search_pages(self):
        sitemap = ET.fromstring((ROOT / "sitemap.xml").read_text(encoding="utf-8"))
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        actual = {node.text for node in sitemap.findall("s:url/s:loc", ns)}
        self.assertEqual(actual, {public_url(page) for page in SEARCH_PAGES})


if __name__ == "__main__":
    unittest.main()
