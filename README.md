# PS Construction Gurugram

A responsive website and worker-management portal for my family's construction business in Gurugram, Haryana. The public site explains civil and labour contracting services, shows site photos, makes company documents accessible, and lets prospective customers prepare a project enquiry.

**Live public website:** [psconstructiongurugram.vercel.app](https://psconstructiongurugram.vercel.app/). This README describes the source in this review branch; branch changes may not yet appear on the live deployment.

## What the project includes

- Responsive public pages for civil construction and labour contracting.
- English/Hindi homepage navigation, accessible labels and document link names; light/dark theme follows the system until the visitor explicitly changes it.
- Document preview pages and downloadable payment schedules and blank agreement format.
- A JavaScript enquiry form that opens a WhatsApp draft for the visitor to review and send. If JavaScript is unavailable, a plain WhatsApp link is shown instead, so the visitor's details are not submitted to the website through a native form request.
- Separate existing admin and worker dashboards with Firebase-backed attendance, overtime and payment workflows.
- Local-business structured data, canonical service pages, sitemap and robots.txt for search discovery.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Main public website and enquiry form |
| `civil-construction-gurugram.html`, `labour-contractor-gurugram.html` | Dedicated service information pages |
| `payment-schedule.html`, `site-payment-schedules.html` | Document preview and download pages |
| `ps-site.css`, `ps-site.js` | Public styling, language, theme and enquiry interactions |
| `admin-dashboard.html`, `labour-dashboard.html`, `ps-portal.css` | Existing worker-management interfaces |
| `robots.txt`, `sitemap.xml`, `manifest.json` | Public discovery and install metadata |
| `tests/test_public_site.py` | Offline public-site smoke checks |
| `tests/test_enquiry.js` | Public enquiry initialization, validation and privacy regression checks |
| `tests/enquiry_browser_smoke.py` | Optional Chromium check of invalid-field focus and bilingual feedback |
| `tests/test_language_accessibility.js`, `tests/test_theme_preferences.js` | Localized link names and labels, theme preference lifecycle |
| `tests/test_search_indexability.py` | Public sitemap/robots checks and dashboard head-only noindex checks |

The website uses HTML, CSS and vanilla JavaScript, alongside the existing Firebase web SDK integration in the employee portals. It has no frontend build step.

## Preview the public site locally

With Git and Python 3.10 or newer installed:

```sh
git clone https://github.com/HackWithAS/PS-CONSTRUCTION.git
cd PS-CONSTRUCTION
python -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000/>. The public service and document pages work without a Firebase login.

**Public preview only:** the existing dashboards reference a live backend. Do not use real worker credentials or enter attendance, payroll or personal information while testing a clone. A separately authorized, isolated Firebase project and reviewed access rules are needed for backend testing. Production rules are not included in this repository; this README does not certify the dashboard's access control.

## Run the checks

```sh
python -m unittest discover -s tests -p 'test_*.py' -v
```

The standard-library checks validate local assets, internal links and fragments, document file headers and download controls, public page metadata, structured-data JSON, sitemap/canonical consistency, and manifest assets. They also check that intended public pages remain crawlable in source and that both dashboard heads request `noindex`. The sitemap should contain only the three search-oriented public pages. These tests do not contact WhatsApp, Firebase, Google or other services, open the portals, validate document terms, or test live credentials. `noindex` is a crawler instruction, not an authorization mechanism or a guarantee that a page is absent from search results.

With Node.js 18 or newer, run the public JavaScript regression suites:

```sh
node --test tests/*.js
```

The suites run the actual public script with a synthetic DOM, intercept navigation, and check safe initialization, enquiry fields and Hindi phone digits, meaningful English/Hindi link and image labels, theme preference persistence, and live system theme changes before a manual override. They do not open a live portal, send an enquiry, or launch WhatsApp or a browser.

For the optional offline browser smoke check, install Python Playwright and its Chromium browser in an isolated environment:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/enquiry_browser_smoke.py
```

Set `CHROME` to override the Chromium executable. This check uses invalid synthetic input only, blocks external requests, verifies first-invalid-field focus and language switching, and confirms that edited fields clear their previous error markers. It does not open WhatsApp.

For a manual UI review, preview at phone and desktop widths, switch the theme and language, and inspect the document links. Use synthetic enquiry details only; do not send test messages to the business.

## Interview discussion

This project demonstrates a practical use case for semantic HTML, responsive CSS, JavaScript form handling, integrating an existing backend, and maintaining an accessible public website. The public download pages support specific project documents, not a general price quote. This project README and its automated public-site checks were prepared with AI-assisted development; the checks are reproducible locally.
