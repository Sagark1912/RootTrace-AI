"""Run after npm run build:netlify. Serve only the publish folder, without FastAPI."""
import io
import json
import os
import threading
import socket
import uvicorn
from starlette.staticfiles import StaticFiles
from openpyxl import Workbook
from benchmark import benchmark
from engine import generate


from playwright.sync_api import sync_playwright


def check():
    with socket.socket() as sock, sync_playwright() as pw:
        sock.bind(("127.0.0.1",0))
        site = f"http://127.0.0.1:{sock.getsockname()[1]}/"
        server = uvicorn.Server(uvicorn.Config(StaticFiles(directory="dist-static",html=True),log_level="warning"))
        threading.Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True).start()
        browser = pw.chromium.launch(channel=os.getenv("BROWSER", "msedge"))
        try:
            page = browser.new_page()
            errors = []
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("requestfailed", lambda req: errors.append(req.url))
            page.on("response", lambda res: errors.append(res.url) if res.status >= 400 or "/api/" in res.url else None)
            page.on("request", lambda r: errors.append(r.url) if not r.url.startswith(site) or r.method != "GET" else None)
            page.on("console",lambda m: print(m.text[:1500],flush=True) if m.type=="error" else None)
            page.set_default_timeout(45000)
            page.on("requestfailed", lambda r:print(r.url,r.failure,flush=True))
            page.goto(site)
            def click(name):
                page.get_by_role("button",name=name,exact=True).first.click()
            def confirm(n):
                click("Map columns")
                click("Preview dataset")
                click("Import dataset")
                page.get_by_text(f"{n} components",exact=True).wait_for()
                print(n, "components imported",flush=True)

            page.locator(".twin").wait_for(timeout=45000)
            assert "1,200" in page.locator(".kpis").inner_text()
            assert page.get_by_text("Import data", exact=True).count()
            page.locator("tbody button").first.click()
            page.get_by_text("Detective vs Challenger").wait_for()
            page.locator("aside").get_by_text("Scenario Lab").click()
            page.get_by_text("Correct to nominal").click()
            assert "Simulated · Pass" in page.locator("main").inner_text()
            click("Import data")
            click("Use example files")
            confirm(3)
            click("Evaluation")
            for seed in [47219, 974]:
                page.get_by_label("First seed").fill(str(seed))
                click("Run evaluation")
                page.get_by_role("status").wait_for(state="hidden")
                page.locator("tbody").wait_for()
                assert page.locator("tbody tr").count() == 7
                with page.expect_download() as info:
                    click("Download case results")
                actual = json.loads(info.value.path().read_bytes())
                expected = benchmark(seed)
                for suite in ("original", "mixed"):
                    for mode in ("previous","current"):
                        for run in (actual, expected):
                            run[suite][mode].pop("ms")
                assert actual == expected, seed
                print("All cases matched",seed, flush=True)
            rows = generate(79,60)
            for extension in ("xlsx","json"):
                if extension=="xlsx":
                    book = Workbook()
                    columns = sorted(set().union(*(r.keys() for r in rows)))
                    book.active.append(columns)
                    for row in rows:
                        book.active.append([row.get(k) for k in columns])
                    buffer = io.BytesIO()
                    book.save(buffer)
                    data = buffer.getvalue()
                else:
                    data = json.dumps(rows[:100]).encode()
                click("Import data")
                page.locator('input[type=file]').set_input_files(dict(name="combined."+extension,mimeType="application/octet-stream",buffer=data))
                confirm(60 if extension=="xlsx" else 20)
            page.reload()
            page.get_by_text("1,200 components",exact=True).wait_for()
            assert not errors, errors
            print("Netlify-only test passed without API requests")
        except Exception:
            print(page.locator("body").inner_text()[-1300:].encode("ascii","replace"),errors)
            raise
        finally:
            server.should_exit = True
            browser.close()


if __name__ == "__main__":
    check()
