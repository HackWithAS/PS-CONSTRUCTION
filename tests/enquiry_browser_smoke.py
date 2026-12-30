"""Offline browser regression for the public enquiry form; never open WhatsApp."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]


def new_page(browser, width=390):
    page = browser.new_page(
        viewport={"width": width, "height": 844}, color_scheme="light",
        reduced_motion="reduce",
    )
    page.route("https://**", lambda route: route.abort())
    page.route("http://**", lambda route: route.abort())
    page.goto((ROOT / "index.html").as_uri())
    return page


def fill_synthetic_form(page, phone="not-a-phone", name="Synthetic Example"):
    page.locator('#enquiry [name="name"]').fill(name)
    page.locator('#enquiry [name="phone"]').fill(phone)
    page.locator('#enquiry [name="project"]').fill("Test fixture")
    page.locator('#enquiry [name="message"]').fill("Synthetic site details")


def invalid_phone_receives_focus_and_hindi_feedback(browser):
    page = new_page(browser)
    try:
        fill_synthetic_form(page)
        page.locator("#enquiry button").click()
        assert page.locator("#enquiry-status").inner_text() == "Enter all details and a valid phone number."
        assert page.evaluate("document.activeElement.name") == "phone", "Custom phone validation did not move focus"
        assert page.locator('#enquiry [name="phone"]').get_attribute("aria-invalid") == "true"
        assert page.locator('#enquiry [name="phone"]').get_attribute("aria-describedby") == "enquiry-status"
        page.locator("#language").click()
        assert page.locator("html").get_attribute("lang") == "hi"
        assert "फ़ोन" in page.locator("#enquiry-status").inner_text(), "Existing error was not translated"
        page.locator("#language").click()
        assert page.locator("#enquiry-status").inner_text() == "Enter all details and a valid phone number."
        assert page.locator('#enquiry [name="message"]').input_value() == "Synthetic site details"
        assert page.url == (ROOT / "index.html").as_uri()
    finally:
        page.close()


def first_invalid_field_and_feedback_update(browser):
    page = new_page(browser)
    try:
        fill_synthetic_form(page, name="  ")
        page.locator("#enquiry button").click()
        assert page.evaluate("document.activeElement.name") == "name", "Whitespace-only name did not receive focus"
        assert page.locator('#enquiry [name="name"]').get_attribute("aria-invalid") == "true"
        assert page.locator('#enquiry [name="phone"]').get_attribute("aria-invalid") == "true"
        page.locator('#enquiry [name="name"]').fill("Revised synthetic example")
        assert page.locator('#enquiry [name="name"]').get_attribute("aria-invalid") is None
        assert page.locator('#enquiry [name="phone"]').get_attribute("aria-invalid") == "true"
        assert page.locator("#enquiry-status").inner_text()
        page.locator('#enquiry [name="phone"]').fill("1234567890")
        assert page.locator('#enquiry [name="phone"]').get_attribute("aria-invalid") is None
        assert page.locator("#enquiry-status").inner_text() == ""
        assert page.url == (ROOT / "index.html").as_uri()
    finally:
        page.close()


checks = [invalid_phone_receives_focus_and_hindi_feedback, first_invalid_field_and_feedback_update]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME"), args=["--no-sandbox"])
    failures = []
    for check in checks:
        try:
            check(browser)
        except Exception as exc:
            failures.append(check.__name__)
            print("FAIL", check.__name__, str(exc))
        else:
            print("PASS", check.__name__)
    browser.close()
assert not failures, failures
print(f"PASS {len(checks)}/{len(checks)} synthetic enquiry-browser cases")
