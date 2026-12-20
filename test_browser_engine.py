import io
from datetime import datetime

import pytest
from openpyxl import Workbook

from engine import analyze, generate
from fusion import read_file
from isolation import decision_scores


def workbook(*rows, extra_sheet=False):
    book = Workbook()
    for row in rows:
        book.active.append(row)
    if extra_sheet:
        book.create_sheet()
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def test_excel_text_id_and_timestamp():
    raw = workbook(["serial", "timestamp", "wear"], ["0001", datetime(2026, 1, 1), .25])
    rows, _ = read_file("cnc.xlsx", raw)
    assert rows == [{"serial": "0001", "timestamp": "2026-01-01T00:00:00", "wear": "0.25"}]


@pytest.mark.parametrize("raw", [
    b"invalid",
    workbook(["serial"], ["=1+1"]),
    workbook(["serial"], ["123"], extra_sheet=True),
    workbook(["serial", "serial"], ["1", "2"]),
])
def test_invalid_excel(raw):
    with pytest.raises(ValueError):
        read_file("test.xlsx", raw)


def test_browser_anomaly_scores_preserve_engine_output():
    rows = generate(123, 100)
    native = analyze(rows)["parts"]
    browser = analyze(rows, scorer=decision_scores)["parts"]
    assert browser == analyze(rows, scorer=decision_scores)["parts"]
    assert any(p["score"] is not None for p in browser)
    for a, b in zip(native, browser, strict=True):
        assert (a.pop("score") is None) == (b.pop("score") is None)
        assert a == b
