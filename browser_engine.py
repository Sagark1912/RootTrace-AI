"""Pyodide entry points. User content is passed as data, never Python source."""
import gc
import json
from isolation import decision_scores
from imports import combine_files
from benchmark import benchmark
from engine import analyze

def execute(action, config, names):
    try:
        if action == "benchmark":
            result = benchmark(int(config))
        else:
            def files():
                for i, name in enumerate(json.loads(names)):
                    with open(f"/tmp/input-{i}", "rb") as f:
                        yield name, f.read()
            result = combine_files(action, files(), config)
            if action == "commit":
                result = analyze(result, scorer=decision_scores)
        return json.dumps(result, allow_nan=False, separators=(",", ":"))
    except (ValueError, KeyError, OverflowError, TypeError, RecursionError) as exc:
        return json.dumps({"detail": str(exc)[:240]})
    finally:
        gc.collect()
