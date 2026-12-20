"""Shared validation and reconciliation for FastAPI and in-browser imports."""
import csv
import json
import fusion


def combine_files(step, files, config):
    if step not in ("inspect", "preview", "commit"):
        raise ValueError("Unknown import step")
    sources = []
    remaining = 8_000_000
    for name, raw in files:
        if not name or len(name) > 200 or any(s[0] == name for s in sources):
            raise ValueError("Choose distinct source file names under 201 characters")
        remaining -= len(raw)
        if remaining < 0:
            raise ValueError("Files exceed 8 MB combined")
        try:
            rows, columns = fusion.read_file(name, raw)
        except (ValueError, csv.Error) as exc:
            raise ValueError(f"{name} · {exc}") from exc
        sources.append((name, rows, columns))
    if not 1 <= len(sources) <= 12:
        raise ValueError("Choose up to 12 files")
    if sum(len(s[1]) for s in sources) > 15000:
        raise ValueError("Maximum 15,000 source records")
    if step == "inspect":
        return dict(sources=[fusion.describe(*s) for s in sources],
                    stages=fusion.STAGE_FIELDS, common=fusion.COMMON, units=fusion.UNITS)
    settings = json.loads(config)
    preview, combined = fusion.reconcile(sources, settings["sources"], settings["edits"])
    if step == "preview":
        return preview
    if preview["issues"] or preview["digest"] != settings.get("digest"):
        raise ValueError("Resolve conflicts and preview the current files before importing")
    if (preview["gaps"] or preview["excluded"]) and settings.get("accept") is not True:
        raise ValueError("Acknowledge incomplete or excluded records before importing")
    return combined
