"""Test the production browser build and API as separate local origins."""
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

SITE = "http://127.0.0.1:8090"
API = "http://127.0.0.1:8091"


def check():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        backend = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--port", "8091"],
            env=dict(os.environ, FRONTEND_ORIGIN=SITE, ROOTTRACE_DB=str(Path(tmp)/"test.db"),
                     OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1"))
        frontend = subprocess.Popen([sys.executable, "-c",
            "import uvicorn; from starlette.staticfiles import StaticFiles; "
            "uvicorn.run(StaticFiles(directory='dist/live-check',html=True),port=8090)"])
        try:
            browser = pw.chromium.launch(channel=os.getenv("BROWSER", "msedge"))
            page = browser.new_page()
            for attempt in range(40):
                if backend.poll() is not None or frontend.poll() is not None:
                    raise RuntimeError("Test servers did not start")
                try:
                    if page.request.get(API+"/health").ok and page.request.get(SITE).ok:
                        break
                except Exception:
                    time.sleep(1)
            denied = page.request.get(API+"/health", headers={"Origin":"https://example.org"})
            assert "access-control-allow-origin" not in denied.headers
            errors, seen = [], []
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.on("requestfailed",lambda req: errors.append(req.url))
            page.on("response",lambda res: seen.append(res.url) if res.ok else errors.append(res.url))
            page.goto(SITE)
            def click(name):
                page.get_by_role("button",name=name,exact=True).first.click()
            click("Import data")
            click("Use example files")
            click("Map columns")
            click("Preview dataset")
            click("Import dataset")
            page.get_by_text("3 components",exact=True).wait_for()
            click("Evaluation")
            page.get_by_label("First seed").fill("47219")
            click("Run evaluation")
            page.locator("tbody").wait_for(timeout=120000)
            assert page.locator("tbody tr").count()==7
            for path in ("examples","fusion/inspect","fusion/preview","fusion/commit","data/","benchmark?seed=47219"):
                assert any(url.startswith(API+"/api/"+path) for url in seen),path
            assert not errors,errors
            print("Cross-origin import and live benchmark passed")
            browser.close()
        finally:
            for proc in (backend,frontend):
                proc.terminate()
                proc.wait()


if __name__ == "__main__":
    check()
