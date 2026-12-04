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
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

JST = timezone(timedelta(hours=9))
FETCH_TIMEOUT_SEC = 45
USER_AGENT = (
    "aliexpress-sale-calendar-diff-bot/1.0 "
    "(+https://github.com/cocoa3j21/aliexpress-sale-calendar; read-only diff reporter)"
)

ISO_Z_RE = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})"
)
ISO_DATE_RE = re.compile(r"\b(20\d{2})-(\d{2})-(\d{2})\b")
SLASH_DATE_RE = re.compile(r"\b(20\d{2})/(\d{1,2})/(\d{1,2})\b")
EPOCH_MS_RE = re.compile(r"\b(1[6-9]\d{12})\b")
COUNTDOWN_HINT_RE = re.compile(
    r"(countdown|endTime|startTime|saleEnd|saleStart|promoEnd|promoStart|deadline)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ExtractedInstant:
    raw: str
    dt: datetime
    source: str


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


def fetch_html(url: str) -> tuple[bool, str, str]:
    """Returns (ok, html_or_error_message, detail)."""
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "ja,en;q=0.8"})
    try:
        with urlopen(req, timeout=FETCH_TIMEOUT_SEC) as resp:
            charset = resp.headers.get_content_charset() or "utf-8"
            body = resp.read().decode(charset, errors="replace")
            return True, body, f"HTTP {getattr(resp, 'status', 200)}"
    except HTTPError as exc:
        return False, "", f"HTTPError {exc.code}: {exc.reason}"
    except URLError as exc:
        return False, "", f"URLError: {exc.reason}"
    except TimeoutError:
        return False, "", "TimeoutError: request timed out"
    except OSError as exc:
        return False, "", f"OSError: {exc}"


def _dt_from_ymd(y: int, m: int, d: int, source: str, raw: str) -> ExtractedInstant | None:
    try:
        dt = datetime(y, m, d, tzinfo=JST)
    except ValueError:
        return None
    return ExtractedInstant(raw=raw, dt=dt, source=source)


def extract_datetimes(html: str) -> list[ExtractedInstant]:
    found: list[ExtractedInstant] = []
    seen: set[str] = set()

    def add(inst: ExtractedInstant) -> None:
        key = inst.dt.isoformat()
        if key not in seen:
            seen.add(key)
            found.append(inst)

    for match in ISO_Z_RE.finditer(html):
        raw = match.group(0)
        try:
            if raw.endswith("Z"):
                dt = datetime.fromisoformat(raw.replace("Z", "+00:00")).astimezone(JST)
            else:
                dt = datetime.fromisoformat(raw).astimezone(JST)
        except ValueError:
            continue
        add(ExtractedInstant(raw=raw, dt=dt, source="iso_in_html"))

    for match in ISO_DATE_RE.finditer(html):
        inst = _dt_from_ymd(int(match.group(1)), int(match.group(2)), int(match.group(3)), "yyyy-mm-dd", match.group(0))
        if inst:
            add(inst)

    for match in SLASH_DATE_RE.finditer(html):
        inst = _dt_from_ymd(int(match.group(1)), int(match.group(2)), int(match.group(3)), "yyyy/mm/dd", match.group(0))
        if inst:
            add(inst)

    for match in EPOCH_MS_RE.finditer(html):
        raw = match.group(1)
        try:
            dt = datetime.fromtimestamp(int(raw) / 1000.0, tz=timezone.utc).astimezone(JST)
        except (ValueError, OSError, OverflowError):
            continue
        add(ExtractedInstant(raw=raw, dt=dt, source="epoch_ms"))

    # カウントダウン周辺の script 断片（ヒント用・精度は保証しない）
    if COUNTDOWN_HINT_RE.search(html):
        for block in re.findall(r"<script[^>]*>[\s\S]*?</script>", html, flags=re.IGNORECASE):
            if not COUNTDOWN_HINT_RE.search(block):
                continue
            for match in ISO_DATE_RE.finditer(block):
                inst = _dt_from_ymd(
                    int(match.group(1)), int(match.group(2)), int(match.group(3)), "countdown_script", match.group(0)
                )
                if inst:
                    add(inst)

    found.sort(key=lambda x: x.dt)
    return found


def _date_key(dt: datetime) -> str:
    d = dt.astimezone(JST)
    return f"{d.year:04d}-{d.month:02d}-{d.day:02d}"


def dates_near_sale(extracted: list[ExtractedInstant], sale: SaleRow, window_days: int = 3) -> list[ExtractedInstant]:
    start = sale.start.astimezone(JST).replace(hour=0, minute=0, second=0, microsecond=0)
    end = sale.end.astimezone(JST).replace(hour=23, minute=59, second=59, microsecond=999999)
    lo = start - timedelta(days=window_days)
    hi = end + timedelta(days=window_days)
    return [e for e in extracted if lo <= e.dt <= hi]


def compare_sales(sales: list[SaleRow], extracted: list[ExtractedInstant], now: datetime) -> tuple[list[str], list[str], bool]:
    """Returns (diff_lines, info_lines, has_diff)."""
    diff_lines: list[str] = []
    info_lines: list[str] = []
    has_diff = False

    upcoming = [s for s in sales if s.end > now]
    upcoming.sort(key=lambda s: s.start)

    if not extracted:
        diff_lines.append("- ページから日時候補を抽出できませんでした（JS 描画のみの可能性があります）。")
        has_diff = True
    else:
        info_lines.append(f"- 抽出した日時候補: **{len(extracted)}** 件")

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


def build_report(url: str, sales_path: Path, sales: list[SaleRow], extracted: list[ExtractedInstant], fetch_detail: str) -> tuple[str, bool]:
    now = datetime.now(JST)
    diff_lines, info_lines, has_diff = compare_sales(sales, extracted, now)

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
        lines.append("| 日時 (JST) | ソース | raw |")
        lines.append("| --- | --- | --- |")
        for e in extracted[:40]:
            lines.append(f"| {e.dt.strftime('%Y-%m-%d %H:%M')} | {e.source} | `{e.raw[:48]}` |")
        if len(extracted) > 40:
            lines.append(f"| … | … | 他 {len(extracted) - 40} 件 |")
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

    extracted = extract_datetimes(html)
    report, has_diff = build_report(args.campaign_url, sales_path, sales, extracted, detail)
    print(report)
    return 1 if has_diff else 0


if __name__ == "__main__":
    sys.exit(main())