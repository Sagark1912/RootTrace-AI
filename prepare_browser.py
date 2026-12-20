"""Build a self-contained Netlify publish folder. Only the build uses upstream hosts."""
import hashlib
import json
import shutil
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from engine import generate, analyze

cache = Path(".runtime-cache")
out = Path("dist-static")
runtime = out / "runtime"
cdn = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/"

def install(item):
    name, digest = item
    path = cache / name
    def valid():
        if not path.exists():
            return False
        with path.open("rb") as handle:
            return hashlib.file_digest(handle, "sha256").hexdigest() == digest
    if not valid():
        url = cdn + name
        if name.startswith(("openpyxl-", "et_xmlfile-", "defusedxml-")):
            package, version, *_ = name.split("-")
            with urllib.request.urlopen(f"https://pypi.org/pypi/{package}/{version}/json", timeout=30) as r:
                url = next(f["url"] for f in json.load(r)["urls"] if f["filename"] == name)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url, timeout=120) as r, path.open("wb") as handle:
                    shutil.copyfileobj(r, handle)
                if valid():
                    break
                raise ValueError("Checksum mismatch: " + name)
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2)
    shutil.copyfile(path, runtime / name)

def build():
    cache.mkdir(exist_ok=True)
    runtime.mkdir(exist_ok=True, parents=True)
    files = json.loads(Path("runtime-files.json").read_text())
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(install, files.items()))
    # These pure Python wheels can be unpacked without optional plotting libraries.
    pure = [n for n in files if n.startswith(("networkx-", "openpyxl-", "et_xmlfile-", "defusedxml-"))]
    (runtime / "pure.json").write_text(json.dumps(pure))
    for module in ("engine", "benchmark", "fusion", "imports", "isolation", "browser_engine"):
        shutil.copyfile(module + ".py", runtime / (module + ".py"))
    examples = [dict(name=f.name, data=f.read_text(encoding="utf-8"))
                for f in sorted(Path("examples").glob("*")) if f.suffix in (".csv", ".json")]
    (out / "examples.json").write_text(json.dumps(examples))
    (out / "demo.json").write_text(json.dumps(analyze(generate()), allow_nan=False, separators=(",", ":")))

if __name__ == "__main__":
    build()
