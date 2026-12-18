#!/usr/bin/env python3
"""
sales.json と AliExpress 公式キャンペーンページの日時表記を比較し、差分レポートのみを Markdown で出力する。

- sales.json は読み取り専用（書き換えない）
- status / confirmed は自動更新しない
終了コード: 0=差分なし, 1=差分あり（要確認）, 2=ページ取得失敗
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.parse
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

JST = timezone(timedelta(hours=9))
FETCH_TIMEOUT_SEC = 45
FETCH_RETRIES = 3
FETCH_BACKOFF_SEC = 5.0
USER_AGENT = (
    "aliexpress-sale-calendar-diff-bot/1.0 "
    "(+https://github.com/cocoa3j21/aliexpress-sale-calendar; read-only diff reporter)"
)

ISO_Z_RE = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})"
)
ISO_DATE_RE = re.compile(r"\b(20\d{2})-(\d{2})-(\d{2})\b")
SLASH_DATE_RE = re.compile(r"\b(20\d{2})/(\d{1,2})/(\d{1,2})\b")
EPOCH_MS_RE = re.compile(r"\b(1[6-9]\d{11})\b")
COUNTDOWN_HINT_RE = re.compile(
    r"(countdown|endTime|startTime|saleEnd|saleStart|promoEnd|promoStart|deadline)",
    re.IGNORECASE,
)

MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
}
MONTH_ALT = "|".join(MONTHS)
DASH = r"[\u2010-\u2015-]"
# "June 15-30" / "November 1-11" / "January 15 - 30, 2026" / "June 15 to 30"
MONTH_RANGE_RE = re.compile(
    rf"\b({MONTH_ALT})\s+(\d{{1,2}})\s*(?:{DASH}\s*|\b(?:to|through|-)\s+)(?:({MONTH_ALT})\s+)?(\d{{1,2}})\b",
    re.IGNORECASE,
)
# "November 11, 2026" / "November 11"
MONTH_DAY_RE = re.compile(rf"\b({MONTH_ALT})\s+(\d{{1,2}})\b", re.IGNORECASE)
# マッチの直後にある年（", 2026" / " 2026"）
TRAILING_YEAR_RE = re.compile(rf"\s*,?\s*(20\d{{2}})")
# 記事全体の基準年（タイトル見出し "Guide for 2026" など）
CONTEXT_YEAR_RE = re.compile(rf"(?:for|in|of)\s+(20\d{{2}})|\b(20\d{{2}})\b")
# SSR ペイロード（URL エンコード済みの本文 HTML）
SSR_PAYLOAD_RE = re.compile(r'"(?:schemaDataV2|schemaData|content)"\s*:\s*"((?:%[0-9A-Fa-f]{2}|[^"\\])+)"')


@dataclass(frozen=True)
class ExtractedInstant:
    raw: str
    dt: datetime
    source: str
    year_explicit: bool = True


@dataclass
class SaleRow:
    id: str
    name: str
    start: datetime
    end: datetime
    status: str


def parse_args() -> argparse.Namespace:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Compare sales.json with an official campaign page (read-only).")
    parser.add_argument(
        "campaign_url",
        help="AliExpress official campaign page URL to fetch",
    )
    parser.add_argument(
        "--sales",
        type=Path,
        default=root / "sales.json",
        help="Path to sales.json (default: repository root sales.json)",
    )
    return parser.parse_args()


def load_sales(path: Path) -> list[SaleRow]:
    data = json.loads(path.read_text(encoding="utf-8"))
    rows: list[SaleRow] = []
    for item in data.get("sales", []):
        rows.append(
            SaleRow(
                id=item["id"],
                name=item.get("name", item["id"]),
                start=_parse_iso(item["start"]),
                end=_parse_iso(item["end"]),
                status=item.get("status", "predicted"),
            )
        )
    return rows


def _parse_iso(value: str) -> datetime:
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    return datetime.fromisoformat(value).astimezone(JST)


def fetch_html(url: str, retries: int = FETCH_RETRIES) -> tuple[bool, str, str]:
    """Returns (ok, html_or_error_message, detail). 一時的な失敗のみリトライする。"""
    last_detail = "unknown"
    for attempt in range(1, max(1, retries) + 1):
        req = Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "ja,en;q=0.8"})
        try:
            with urlopen(req, timeout=FETCH_TIMEOUT_SEC) as resp:
                charset = resp.headers.get_content_charset() or "utf-8"
                body = resp.read().decode(charset, errors="replace")
                detail = f"HTTP {getattr(resp, 'status', 200)}"
                if attempt > 1:
                    detail += f"（{attempt}回目成功）"
                return True, body, detail
        except HTTPError as exc:
            last_detail = f"HTTPError {exc.code}: {exc.reason}"
            if exc.code < 500 and exc.code != 429:
                return False, "", last_detail  # 4xx は再試行しても同じ
        except URLError as exc:
            last_detail = f"URLError: {exc.reason}"
        except TimeoutError:
            last_detail = "TimeoutError: request timed out"
        except OSError as exc:
            last_detail = f"OSError: {exc}"
        if attempt < retries:
            time.sleep(FETCH_BACKOFF_SEC * attempt)
    return False, "", f"{last_detail}（{retries}回試行）"


def decode_ssr_payloads(html: str) -> tuple[str, int]:
    """URL エンコード済みの SSR 本文をデコードして結合する。

    AliExpress の wiki-ssr ページは loaderData 内の schemaDataV2 に
    エンコードされた HTML を埋めるため、生の HTML だけを見ると日付が全滅する。
    Returns (追加分テキスト, 復号できたペイロード数)。
    """
    parts: list[str] = []
    for match in SSR_PAYLOAD_RE.finditer(html):
        raw = match.group(1)
        if "%" not in raw:
            continue
        try:
            decoded = urllib.parse.unquote_plus(raw)
        except (UnicodeDecodeError, ValueError):
            continue
        if re.search(rf"\b({MONTH_ALT})\b", decoded, re.IGNORECASE):
            parts.append(decoded)
    return "\n".join(parts), len(parts)


def infer_context_year(html: str, now: datetime) -> tuple[int, str]:
    """本文から基準年を推定する。無ければ現在年（来年表記の可能性がある旨を返す）。"""
    title = re.search(r"<title[^>]*>([\s\S]*?)</title>", html, re.IGNORECASE)
    for scope, label in ((title.group(1) if title else "", "title"), (html[:20000], "body")):
        match = CONTEXT_YEAR_RE.search(scope)
        if match:
            year = int(match.group(1) or match.group(2))
            if 2020 <= year <= 2100:
                return year, f"{label} の {year} 表記"
    return now.year, "記事に年表記なし＝現在年を仮定（要確認）"


def _dt_from_ymd(y: int, m: int, d: int, source: str, raw: str, year_explicit: bool = True) -> ExtractedInstant | None:
    try:
        dt = datetime(y, m, d, tzinfo=JST)
    except ValueError:
        return None
    return ExtractedInstant(raw=raw, dt=dt, source=source, year_explicit=year_explicit)


def extract_datetimes(html: str, now: datetime | None = None) -> tuple[list[ExtractedInstant], dict[str, str]]:
    """ページから日時候補を抽出する。戻り値は (候補一覧, 診断メモ)."""
    now = now or datetime.now(JST)
    notes: dict[str, str] = {}
    found: list[ExtractedInstant] = []
    seen: set[str] = set()

    def add(inst: ExtractedInstant) -> None:
        key = inst.dt.isoformat()
        if key not in seen:
            seen.add(key)
            found.append(inst)

    decoded, payload_count = decode_ssr_payloads(html)
    notes["ssr"] = f"エンコード済み本文を {payload_count} 件デコード" if payload_count else "エンコード済み本文なし（生の HTML のみ）"
    haystack = html + "\n" + decoded

    context_year, year_reason = infer_context_year(haystack, now)
    notes["year"] = f"基準年 {context_year}（{year_reason}）"

    range_spans = []
    for match in MONTH_RANGE_RE.finditer(haystack):
        range_spans.append((match.start(), match.end()))
        _add_month_range(add, match, haystack, context_year)

    for match in MONTH_DAY_RE.finditer(haystack):
        # 「June 15–30」の開始日を単独日として二重計上しない
        if any(start <= match.start() < end for start, end in range_spans):
            continue
        month = MONTHS.get(match.group(1).lower())
        day = int(match.group(2))
        if month is None or not 1 <= day <= 31:
            continue
        year, explicit = _year_around(match, haystack, context_year)
        inst = _dt_from_ymd(year, month, day, "month_day", match.group(0), explicit)
        if inst:
            add(inst)

    for match in ISO_Z_RE.finditer(haystack):
        raw = match.group(0)
        try:
            if raw.endswith("Z"):
                dt = datetime.fromisoformat(raw.replace("Z", "+00:00")).astimezone(JST)
            else:
                dt = datetime.fromisoformat(raw).astimezone(JST)
        except ValueError:
            continue
        add(ExtractedInstant(raw=raw, dt=dt, source="iso_in_html"))

    for match in ISO_DATE_RE.finditer(haystack):
        inst = _dt_from_ymd(int(match.group(1)), int(match.group(2)), int(match.group(3)), "yyyy-mm-dd", match.group(0))
        if inst:
            add(inst)

    for match in SLASH_DATE_RE.finditer(haystack):
        inst = _dt_from_ymd(int(match.group(1)), int(match.group(2)), int(match.group(3)), "yyyy/mm/dd", match.group(0))
        if inst:
            add(inst)

    for match in EPOCH_MS_RE.finditer(haystack):
        raw = match.group(1)
        try:
            dt = datetime.fromtimestamp(int(raw) / 1000.0, tz=timezone.utc).astimezone(JST)
        except (ValueError, OSError, OverflowError):
            continue
        add(ExtractedInstant(raw=raw, dt=dt, source="epoch_ms"))

    # カウントダウン周辺の script 断片（ヒント用・精度は保証しない）
    if COUNTDOWN_HINT_RE.search(haystack):
        for block in re.findall(r"<script[^>]*>[\s\S]*?</script>", haystack, flags=re.IGNORECASE):
            if not COUNTDOWN_HINT_RE.search(block):
                continue
            for match in ISO_DATE_RE.finditer(block):
                inst = _dt_from_ymd(
                    int(match.group(1)), int(match.group(2)), int(match.group(3)), "countdown_script", match.group(0)
                )
                if inst:
                    add(inst)

    found.sort(key=lambda x: x.dt)
    return found, notes


def _year_around(match: re.Match, haystack: str, context_year: int) -> tuple[int, bool]:
    """マッチの直後（", 2026"）→ 直前（"2026 January"）→ 基準年の順で年を決める。"""
    tail = TRAILING_YEAR_RE.match(haystack[match.end():match.end() + 12])
    if tail:
        return int(tail.group(1)), True
    head = re.search(r"(20\d{2})\s*(?:年|/|\s)?$", haystack[max(0, match.start() - 12):match.start()])
    if head:
        return int(head.group(1)), True
    return context_year, False


def _add_month_range(add, match: re.Match, haystack: str, context_year: int) -> None:
    start_month = MONTHS.get(match.group(1).lower())
    end_month_key = (match.group(3) or match.group(1)).lower()
    end_month = MONTHS.get(end_month_key)
    start_day = int(match.group(2))
    end_day = int(match.group(4))
    if start_month is None or end_month is None:
        return
    year, explicit = _year_around(match, haystack, context_year)
    inst = _dt_from_ymd(year, start_month, start_day, "month_range", match.group(0), explicit)
    if inst:
        add(inst)
    # 11/1 – 12/2 のような月跨ぎは終了側の年も進める
    end_year = year + 1 if end_month < start_month else year
    inst = _dt_from_ymd(end_year, end_month, end_day, "month_range", match.group(0), explicit)
    if inst:
        add(inst)


def _date_key(dt: datetime) -> str:
    d = dt.astimezone(JST)
    return f"{d.year:04d}-{d.month:02d}-{d.day:02d}"


def dates_near_sale(extracted: list[ExtractedInstant], sale: SaleRow, window_days: int = 3) -> list[ExtractedInstant]:
    start = sale.start.astimezone(JST).replace(hour=0, minute=0, second=0, microsecond=0)
    end = sale.end.astimezone(JST).replace(hour=23, minute=59, second=59, microsecond=999999)
    lo = start - timedelta(days=window_days)
    hi = end + timedelta(days=window_days)
    return [e for e in extracted if lo <= e.dt <= hi]


def compare_sales(
    sales: list[SaleRow], extracted: list[ExtractedInstant], now: datetime, notes: dict[str, str] | None = None
) -> tuple[list[str], list[str], bool]:
    """Returns (diff_lines, info_lines, has_diff)."""
    diff_lines: list[str] = []
    info_lines: list[str] = []
    has_diff = False
    notes = notes or {}

    upcoming = [s for s in sales if s.end > now]
    upcoming.sort(key=lambda s: s.start)

    # 記事に全く登場しない年は「未発表」とみなし、毎週のノイズにしない
    page_years = {e.dt.year for e in extracted}
    unannounced = [s for s in upcoming if s.start.astimezone(JST).year not in page_years]
    if extracted and unannounced:
        info_lines.append(
            f"- 記事に年表記が無いセール {len(unannounced)} 件（"
            + ", ".join(str(y) for y in sorted({s.start.astimezone(JST).year for s in unannounced}))
            + " 年分）は未発表として差分判定から除外しました。"
        )
    upcoming = [s for s in upcoming if s not in unannounced] if extracted else upcoming

    if not extracted:
        diagnosis = "、".join(f"{k}={v}" for k, v in notes.items()) or "診断情報なし"
        diff_lines.append(
            f"- ページから日時候補を抽出できませんでした（{diagnosis}）。"
            " 生 HTML に日付が無く、SSR ペイロードもデコードできていない可能性があります。"
        )
        has_diff = True
    else:
        info_lines.append(f"- 抽出した日時候補: **{len(extracted)}** 件")
        if notes:
            info_lines.append(f"- 抽出診断: {'、'.join(f'{k}={v}' for k, v in notes.items())}")
        inferred = [e for e in extracted if not e.year_explicit]
        if inferred:
            diff_lines.append(
                f"- 抽出候補 {len(inferred)} 件は記事内に年が明記されておらず基準年を補完しました（要確認）: "
                + ", ".join(sorted({_date_key(e.dt) for e in inferred})[:12])
            )
            has_diff = True

    covered_sale_ids: set[str] = set()
    for sale in upcoming:
        start_d = _date_key(sale.start)
        end_d = _date_key(sale.end)
        near = dates_near_sale(extracted, sale)
        near_dates = sorted({_date_key(e.dt) for e in near})

        if near:
            covered_sale_ids.add(sale.id)

        start_on_page = any(_date_key(e.dt) == start_d for e in near)
        end_on_page = any(_date_key(e.dt) == end_d for e in near)

        if not near:
            diff_lines.append(
                f"- **{sale.name}** (`{sale.id}`): sales.json {start_d}〜{end_d} 付近に一致するページ上の日付が見つかりません（要確認）"
            )
            has_diff = True
            continue

        if not start_on_page or not end_on_page:
            diff_lines.append(
                f"- **{sale.name}** (`{sale.id}`): sales.json は **{start_d}〜{end_d}**、"
                f"ページ付近の候補は **{', '.join(near_dates) or '—'}**（開始/終了の一致なし・要確認）"
            )
            has_diff = True
        else:
            info_lines.append(f"- **{sale.name}** (`{sale.id}`): 開始/終了日がページ候補と一致（自動反映はしません）")

    orphan_dates: set[str] = set()
    for e in extracted:
        dk = _date_key(e.dt)
        matched_any = False
        for sale in upcoming:
            if dk in {_date_key(sale.start), _date_key(sale.end)} or dates_near_sale([e], sale, window_days=0):
                matched_any = True
                break
        if not matched_any and dk >= _date_key(now):
            orphan_dates.add(dk)

    if orphan_dates:
        diff_lines.append(
            "- ページ上に、近い将来の sales.json にない日付候補があります: "
            + ", ".join(sorted(orphan_dates))
            + "（新規セールの可能性・要確認）"
        )
        has_diff = True

    past_or_skipped = [s for s in sales if s.end <= now]
    if past_or_skipped:
        info_lines.append(f"- 終了済みセール {len(past_or_skipped)} 件は差分判定から除外しました。")

    return diff_lines, info_lines, has_diff


def build_fetch_failure_report(url: str, sales_path: Path, detail: str) -> str:
    now = datetime.now(JST).strftime("%Y-%m-%d %H:%M JST")
    return "\n".join(
        [
            "# sales.json 差分レポート",
            "",
            f"- 生成時刻: {now}",
            f"- 対象 URL: {url}",
            f"- sales.json: `{sales_path}`",
            "",
            "## 取得失敗",
            "",
            "公式キャンペーンページの HTML を取得できませんでした。",
            "",
            f"**詳細:** {detail}",
            "",
            "## 次のアクション（人間）",
            "",
            "- URL が正しいか、ブラウザで開けるか確認してください。",
            "- 一時的なブロックの場合は、`workflow_dispatch` で再実行してください。",
            "- sales.json の手動更新や `confirmed` の設定は、このレポートだけでは行わないでください。",
            "",
        ]
    )


def build_report(
    url: str,
    sales_path: Path,
    sales: list[SaleRow],
    extracted: list[ExtractedInstant],
    fetch_detail: str,
    notes: dict[str, str] | None = None,
) -> tuple[str, bool]:
    now = datetime.now(JST)
    diff_lines, info_lines, has_diff = compare_sales(sales, extracted, now, notes)

    lines = [
        "# sales.json 差分レポート",
        "",
        f"- 生成時刻: {now.strftime('%Y-%m-%d %H:%M JST')}",
        f"- 対象 URL: {url}",
        f"- sales.json: `{sales_path}`",
        f"- 取得: 成功（{fetch_detail}）",
        "",
        "> このレポートは **提案のみ** です。`sales.json` の自動更新・`confirmed` の自動設定は行いません。",
        "",
        "## 抽出サマリー",
        "",
    ]

    if extracted:
        lines.append("| 日時 (JST) | ソース | 年 | raw |")
        lines.append("| --- | --- | --- | --- |")
        for e in extracted[:40]:
            year_flag = "明示" if e.year_explicit else "補完"
            lines.append(f"| {e.dt.strftime('%Y-%m-%d %H:%M')} | {e.source} | {year_flag} | `{e.raw[:48]}` |")
        if len(extracted) > 40:
            lines.append(f"| … | … | … | 他 {len(extracted) - 40} 件 |")
    else:
        lines.append("_（候補なし）_")

    lines.extend(["", "## 差分（要確認）", ""])
    if diff_lines:
        lines.extend(diff_lines)
    else:
        lines.append("- 検出された差分はありません。")

    lines.extend(["", "## 一致・参考", ""])
    if info_lines:
        lines.extend(info_lines)
    else:
        lines.append("- （なし）")

    lines.extend(
        [
            "",
            "## 次のアクション（人間）",
            "",
            "1. ブラウザで公式ページを開き、カウントダウン・期間表記を目視確認する。",
            "2. 必要なら `sales.json` を手編集する（`status` は原則 `predicted` のまま）。",
            "3. 公式で確定した場合のみ、人が `confirmed` に更新する。",
            "",
        ]
    )
    return "\n".join(lines), has_diff


def main() -> int:
    args = parse_args()
    sales_path = args.sales.resolve()

    if not sales_path.is_file():
        print(f"# sales.json 差分レポート\n\n## 取得失敗\n\n`sales.json` が見つかりません: `{sales_path}`\n")
        return 2

    try:
        sales = load_sales(sales_path)
    except (json.JSONDecodeError, KeyError, ValueError) as exc:
        print(f"# sales.json 差分レポート\n\n## 取得失敗\n\nsales.json の読み込みに失敗: {exc}\n")
        return 2

    ok, html, detail = fetch_html(args.campaign_url)
    if not ok:
        print(build_fetch_failure_report(args.campaign_url, sales_path, detail))
        return 2

    try:
        extracted, notes = extract_datetimes(html)
    except Exception as exc:  # レポート生成自体は落とさない
        print(build_fetch_failure_report(args.campaign_url, sales_path, f"抽出中に例外: {type(exc).__name__}: {exc}"))
        return 2

    report, has_diff = build_report(args.campaign_url, sales_path, sales, extracted, detail, notes)
    print(report)
    return 1 if has_diff else 0


if __name__ == "__main__":
    sys.exit(main())