import json
import sys
from datetime import datetime, timedelta, timezone

import pytest
import generate_sales as mod

JST = timezone(timedelta(hours=9))


def template_row(sale_id, start, end, scale="大型"):
    return {
        "id": sale_id,
        "name": sale_id,
        "start": start,
        "end": end,
        "scale": scale,
        "status": "predicted",
        "url": "",
        "note": "note",
        "name_en": "Name",
    }


@pytest.mark.parametrize(
    "year,expected",
    [(2026, (11, 27)), (2027, (11, 26)), (2028, (11, 24))],
)
def test_fourth_friday(year, expected):
    day = mod.fourth_friday(year)
    assert (day.month, day.day) == expected
    assert day.weekday() == 4


def test_shift_year_clamps_leap_day():
    leap = datetime(2024, 2, 29, 10, 0, tzinfo=JST)
    assert mod._shift_year(leap, 2025).day == 28
    assert mod._shift_year(leap, 2028).day == 29


def test_generate_keeps_month_day_and_duration():
    rows = [template_row("year-end-sale-2026", "2026-12-12T10:00:00+09:00", "2026-12-18T23:59:00+09:00")]
    out, _ = mod.generate(rows, 2026, 2027)
    assert out[0]["start"] == "2027-12-12T10:00:00+09:00"
    assert out[0]["end"] == "2027-12-18T23:59:00+09:00"
    assert out[0]["status"] == "predicted"
    assert out[0]["url"] == ""


def test_generate_moves_black_friday_by_weekday():
    rows = [template_row("black-friday-sale-2026", "2026-11-27T10:00:00+09:00", "2026-12-02T23:59:00+09:00")]
    out, notes = mod.generate(rows, 2026, 2027)
    assert out[0]["start"].startswith("2027-11-26")
    assert out[0]["end"].startswith("2027-12-01")
    assert out[0]["end"].endswith("23:59:00+09:00")
    assert any("第4金曜" in note for note in notes)


def test_generate_skips_existing_ids():
    rows = [
        template_row("year-end-sale-2026", "2026-12-12T10:00:00+09:00", "2026-12-18T23:59:00+09:00"),
        template_row("year-end-sale-2027", "2026-12-12T10:00:00+09:00", "2026-12-18T23:59:00+09:00"),
    ]
    out, notes = mod.generate(rows, 2026, 2027)
    assert out == []
    assert any("スキップ" in note for note in notes)


def test_generate_sorts_by_start():
    rows = [
        template_row("dec-2026", "2026-12-12T10:00:00+09:00", "2026-12-18T23:59:00+09:00"),
        template_row("jan-2026", "2026-01-12T10:00:00+09:00", "2026-01-18T23:59:00+09:00"),
    ]
    out, _ = mod.generate(rows, 2026, 2027)
    assert [r["id"] for r in out] == ["jan-2027", "dec-2027"]


def test_generate_without_source_year_rows_raises():
    rows = [template_row("x-2030", "2030-01-12T10:00:00+09:00", "2030-01-18T23:59:00+09:00")]
    with pytest.raises(ValueError):
        mod.generate(rows, 2026, 2027)


def test_validate_target_rejects_inverted_range():
    bad = [template_row("b", "2027-05-02T10:00:00+09:00", "2027-05-01T23:59:00+09:00")]
    with pytest.raises(ValueError):
        mod.validate_target(bad)


def test_validate_target_rejects_unknown_scale():
    bad = [template_row("b", "2027-05-01T10:00:00+09:00", "2027-05-07T23:59:00+09:00", scale="特大")]
    with pytest.raises(ValueError):
        mod.validate_target(bad)


def test_load_rows_requires_required_keys(tmp_path):
    path = tmp_path / "sales.json"
    path.write_text(json.dumps({"sales": [{"id": "x", "start": "2026-01-01T10:00:00+09:00"}]}), encoding="utf-8")
    with pytest.raises(ValueError):
        mod.load_rows(path)


def test_load_rows_rejects_empty(tmp_path):
    path = tmp_path / "sales.json"
    path.write_text(json.dumps({"sales": []}), encoding="utf-8")
    with pytest.raises(ValueError):
        mod.load_rows(path)


def test_write_merges_and_backs_up(tmp_path, monkeypatch):
    rows = {
        "sales": [
            template_row("year-end-sale-2026", "2026-12-12T10:00:00+09:00", "2026-12-18T23:59:00+09:00"),
        ]
    }
    sales = tmp_path / "sales.json"
    sales.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    backup = tmp_path / "backup.json"

    monkeypatch.setattr(
        sys, "argv",
        ["generate_sales.py", "--year", "2027", "--sales", str(sales), "--write", "--backup", str(backup)],
    )
    assert mod.main() == 0

    merged = json.loads(sales.read_text(encoding="utf-8"))["sales"]
    assert [r["id"] for r in merged] == ["year-end-sale-2026", "year-end-sale-2027"]
    assert backup.exists()
