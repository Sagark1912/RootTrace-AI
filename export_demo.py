"""Generate public, synthetic-only assets. Never open the application database."""
import json
import os
from pathlib import Path

# Bound memory use before importing the numerical libraries on build hosts.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"

from benchmark import benchmark
from engine import analyze, generate


def export(directory: Path):
    for name, build in (("demo", lambda: analyze(generate())), ("benchmark", benchmark)):
        payload = build()
        with (directory / f"{name}.json").open("w", encoding="utf-8") as output:
            json.dump(payload, output, allow_nan=False, separators=(",", ":"))


if __name__ == "__main__":
    export(Path("dist-static"))
