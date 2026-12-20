"""Run after npm run build:netlify and npm run preview:netlify. Serve only the publish folder, without FastAPI."""
import os
from playwright.sync_api import sync_playwright


def check():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER", "msedge"))
        try:
            page = browser.new_page()
            errors = []
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("requestfailed", lambda req: errors.append(req.url))
            page.on("response", lambda res: errors.append(res.url) if res.status >= 400 or "/api/" in res.url else None)
            page.goto(os.getenv("STATIC_URL","http://127.0.0.1:8085/"))
            page.locator(".twin").wait_for(timeout=15000)
            assert "1,200" in page.locator(".kpis").inner_text()
            assert not page.get_by_text("Import data", exact=True).count()
            page.locator("tbody button").first.click()
            page.get_by_text("Detective vs Challenger").wait_for()
            page.locator("aside").get_by_text("Scenario Lab").click()
            page.get_by_text("Correct to nominal").click()
            assert "Simulated · Pass" in page.locator("main").inner_text()
            page.locator("aside").get_by_text("Evaluation").click()
            page.get_by_text("View saved results").click()
            page.locator("tbody").wait_for()
            assert page.locator("tbody tr").count() == 7
            assert not errors, errors
            print("Static demo passed without API requests")
        finally:
            browser.close()



if __name__ == "__main__":
    check()
