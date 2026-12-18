from datetime import datetime, timedelta, timezone

import pytest
import check_sales_diff as mod
from urllib.error import HTTPError, URLError

JST = timezone(timedelta(hours=9))
NOW = datetime(2026, 12, 1, 12, 0, tzinfo=JST)


def days(html):
    extracted, _ = mod.extract_datetimes(html, NOW)
    return {e.dt.strftime("%Y-%m-%d") for e in extracted}


def keys(html):
    return sorted(days(html))


def test_en_dash_range_without_year_uses_context_year():
    html = "<title>Guide for 2027</title><p>Singles' Day runs November 1–11 with big discounts.</p>"
    assert keys(html) == ["2027-11-01", "2027-11-11"]


def test_explicit_year_after_range_is_marked_explicit():
    html = "<title>Guide for 2026</title><p>Chinese New Year January 15–30, 2027 up to 60% off.</p>"
    extracted, _ = mod.extract_datetimes(html, NOW)
    assert {e.dt.strftime("%Y-%m-%d") for e in extracted} == {"2027-01-15", "2027-01-30"}
    assert all(e.year_explicit for e in extracted)


def test_inferred_year_is_marked_for_review():
    html = "<title>Guide for 2027</title><p>Mid-Year Sale June 15–30.</p>"
    extracted, _ = mod.extract_datetimes(html, NOW)
    assert [e.year_explicit for e in extracted] == [False, False]


def test_range_across_months():
    html = "<title>2027 guide</title><p>Promo November 27 – December 3.</p>"
    assert keys(html) == ["2027-11-27", "2027-12-03"]


def test_range_crossing_year_boundary_advances_end_year():
    html = "<title>2026 guide</title><p>Year-end sale December 26 – January 2.</p>"
    assert keys(html) == ["2026-12-26", "2027-01-02"]


def test_word_separators_and_spaces():
    html = "<title>2027 guide</title><p>A June 15 to 30 and B August 1 - 7.</p>"
    assert keys(html) == ["2027-06-15", "2027-06-30", "2027-08-01", "2027-08-07"]


def test_single_month_day():
    html = "<title>2027 guide</title><p>Peak day is November 11 only.</p>"
    assert keys(html) == ["2027-11-11"]


def test_impossible_date_is_skipped():
    html = "<title>2027 guide</title><p>Bogus February 30 and valid March 3.</p>"
    assert keys(html) == ["2027-03-03"]


def test_iso_and_epoch_still_extracted():
    html = "<p>2027-03-13T23:59:00+09:00 / 2027/04/01 / 1799999999000</p>"
    result = days(html)
    assert "2027-03-13" in result
    assert "2027-04-01" in result
    assert len(result) >= 3


def test_context_year_falls_back_to_now_year():
    html = "<p>No year anywhere, just June 15–30.</p>"
    extracted, notes = mod.extract_datetimes(html, NOW)
    assert extracted[0].dt.year == NOW.year
    assert "現在年" in notes["year"]


def test_ssr_payload_is_decoded_before_matching():
    body = "Mid-Year Sale June 15–30 up to 40% off"
    encoded = "".join(f"%{b:02X}" for b in body.encode("utf-8"))
    html = f"<title>2027</title><script>{{\"schemaDataV2\":\"{encoded}\"}}</script>"
    assert keys(html) == ["2027-06-15", "2027-06-30"]


def test_empty_page_returns_notes_for_diagnosis():
    extracted, notes = mod.extract_datetimes("<html><body>nothing</body></html>", NOW)
    assert extracted == []
    assert notes["ssr"].startswith("エンコード済み本文なし")


def _sale(sale_id, start, end):
    return mod.SaleRow(id=sale_id, name=sale_id, start=start, end=end, status="predicted")


def test_no_candidates_reports_diff():
    sales = [_sale("a", NOW + timedelta(days=10), NOW + timedelta(days=16))]
    diff, info, has_diff = mod.compare_sales(sales, [], NOW, {"ssr": "x"})
    assert has_diff
    assert any("抽出できませんでした" in line for line in diff)


def test_inferred_only_candidates_report_diff():
    html = "<title>Guide for 2027</title><p>Singles' Day November 1–11.</p>"
    extracted, notes = mod.extract_datetimes(html, NOW)
    sales = [_sale("a", datetime(2027, 11, 1, tzinfo=JST), datetime(2027, 11, 11, tzinfo=JST))]
    diff, info, has_diff = mod.compare_sales(sales, extracted, NOW, notes)
    assert has_diff
    assert any("基準年を補完" in line for line in diff)


def test_matching_dates_without_inference_report_no_diff():
    html = "<title>Guide for 2027</title><p>Singles' Day November 1–11, 2027.</p>"
    extracted, notes = mod.extract_datetimes(html, NOW)
    sales = [_sale("a", datetime(2027, 11, 1, tzinfo=JST), datetime(2027, 11, 11, tzinfo=JST))]
    diff, info, has_diff = mod.compare_sales(sales, extracted, NOW, notes)
    assert has_diff is False
    assert any("一致" in line for line in info)


def test_unannounced_year_is_excluded_from_diff():
    """記事が 2026 年しか書っていない場合、2027 年分の未一致は毎週のノイズにしない。"""
    html = "<title>Guide for 2026</title><p>Singles' Day November 1–11, 2026.</p>"
    extracted, notes = mod.extract_datetimes(html, NOW)
    sales = [
        _sale("a-2026", datetime(2026, 11, 1, tzinfo=JST), datetime(2026, 11, 11, tzinfo=JST)),
        _sale("a-2027", datetime(2027, 11, 1, tzinfo=JST), datetime(2027, 11, 11, tzinfo=JST)),
    ]
    diff, info, has_diff = mod.compare_sales(sales, extracted, NOW, notes)
    assert has_diff is False
    assert any("未発表" in line for line in info)
    assert not any("a-2027" in line for line in diff)


def test_no_candidates_still_flags_every_upcoming_sale():
    html = "<title>Guide for 2027</title><p>本文に日付が一切ないページ。</p>"
    extracted, notes = mod.extract_datetimes(html, NOW)
    sales = [_sale("a", NOW + timedelta(days=10), NOW + timedelta(days=16))]
    diff, info, has_diff = mod.compare_sales(sales, extracted, NOW, notes)
    assert has_diff
    assert any("a" in line for line in diff)


class FakeResp:
    def __init__(self, body=b"<html></html>", status=200, charset="utf-8"):
        self._body = body
        self.status = status
        self._charset = charset

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def headers_get(self, name, default=None):
        return self._charset


def test_fetch_does_not_retry_on_client_error(monkeypatch):
    calls = []

    def boom(req, timeout=None):
        calls.append(1)
        raise HTTPError("https://x", 404, "not found", {}, None)

    monkeypatch.setattr(mod, "urlopen", boom)
    ok, _, detail = mod.fetch_html("https://x", retries=3)
    assert ok is False
    assert len(calls) == 1
    assert "404" in detail


def test_fetch_retries_server_error_then_succeeds(monkeypatch):
    calls = []

    def flaky(req, timeout=None):
        calls.append(1)
        if len(calls) < 3:
            raise HTTPError("https://x", 503, "unavailable", {}, None)
        resp = FakeResp(b"<html>ok</html>")
        resp.headers = type("H", (), {"get_content_charset": lambda self: "utf-8"})()
        return resp

    monkeypatch.setattr(mod, "urlopen", flaky)
    monkeypatch.setattr(mod.time, "sleep", lambda _s: None)
    ok, body, detail = mod.fetch_html("https://x", retries=3)
    assert ok is True
    assert "3回目成功" in detail


def test_fetch_gives_up_after_retries(monkeypatch):
    def always_down(req, timeout=None):
        raise URLError("down")

    monkeypatch.setattr(mod, "urlopen", always_down)
    monkeypatch.setattr(mod.time, "sleep", lambda _s: None)
    ok, _, detail = mod.fetch_html("https://x", retries=2)
    assert ok is False
    assert "2回試行" in detail
