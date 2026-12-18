#!/usr/bin/env python3
"""
sales.json の実績パターンから翌年分のセール行を生成する。

- 既定は dry-run（stdout に JSON を出力して sales.json は触らない）
- 日付は前年と同じ月日へ移植し、Black Friday のみ 11月第4金曜から算出する
- 生成行は status=predicted / url 空。公式確定を自動で意味する値は入れない
終了コード: 0=成功, 1=既存データ不正, 2=引数エラー
"""

from __future__ import annotations

import argparse
import calendar
import json
import re
import shutil
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
ROOT = Path(__file__).resolve().parent.parent
SALES_PATH = ROOT / "sales.json"

# 曜日で動くセール（部分一致で判定する）
MOVABLE = {"black-friday": "black_friday"}
DURATION_DAYS = 6

NAME_FIELDS = ("name", "name_en", "name_pt", "name_ko", "name_es", "name_fr")
NOTE_FIELDS = ("note", "note_en", "note_pt", "note_ko", "note_es", "note_fr")
YEAR_IN_TEXT_RE = re.compile(r"20\d{2}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate next-year sale rows from the existing pattern.")
    parser.add_argument("--year", type=int, help="対象年（既定: 現在年+1）")
    parser.add_argument("--source-year", type=int, help="テンプレート元の実績年（既定: 対象年-1）")
    parser.add_argument("--sales", type=Path, default=SALES_PATH, help="sales.json のパス")
    parser.add_argument("--write", action="store_true", help="sales.json に統合する（既定は dry-run）")
    parser.add_argument("--backup", type=Path, help="--write 時のバックアップ先（既定: <sales>.bak-<stamp>）")
    return parser.parse_args()


def load_rows(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = data.get("sales")
    if not isinstance(rows, list) or not rows:
        raise ValueError("sales.json に sales 配列がありません")
    for row in rows:
        for field in ("id", "start", "end", "scale", "status"):
            if field not in row:
                raise ValueError(f"必須キー {field} が無い行があります: {row.get('id')}")
        datetime.fromisoformat(row["start"])
        datetime.fromisoformat(row["end"])
    return rows


def _instant(value: str) -> datetime:
    return datetime.fromisoformat(value).astimezone(JST)


def fourth_friday(year: int, month: int = 11) -> datetime:
    first = datetime(year, month, 1, tzinfo=JST)
    offset = (4 - first.weekday()) % 7
    return first + timedelta(days=offset + 21)


def _shift_year(dt: datetime, year: int) -> datetime:
    """2/29 などの存在しない日付は当月末日に丸める。"""
    limit = calendar.monthrange(year, dt.month)[1]
    return dt.replace(year=year, day=min(dt.day, limit))


def build_row(template: dict, target_year: int, start: datetime, end: datetime) -> dict:
    row = {
        "id": re.sub(r"20\d{2}", str(target_year), template["id"]),
        "name": template["name"],
        "start": start.isoformat(),
        "end": end.isoformat(),
        "scale": template["scale"],
        "status": "predicted",
        "url": "",
        "note": template.get("note", ""),
    }
    for field in NAME_FIELDS[1:]:
        if field in template:
            row[field] = template[field]
    for field in NOTE_FIELDS[1:]:
        if field in template:
            row[field] = template[field]
    return row


def generate(rows: list[dict], source_year: int, target_year: int) -> tuple[list[dict], list[str]]:
    """Returns (生成行, 説明リスト)."""
    templates = [r for r in rows if _instant(r["start"]).year == source_year]
    if not templates:
        raise ValueError(f"{source_year} 年の行が sales.json にありません")

    existing_ids = {r["id"] for r in rows}
    out: list[dict] = []
    notes: list[str] = [f"テンプレート: {source_year}年 {len(templates)} 件 → {target_year}年"]

    for template in templates:
        start = _instant(template["start"])
        end = _instant(template["end"])
        span = (end.astimezone(JST).date() - start.astimezone(JST).date()).days
        if any(key in template["id"] for key in MOVABLE):
            start = fourth_friday(target_year).replace(hour=start.hour, minute=start.minute)
            end = (start + timedelta(days=span)).replace(hour=end.hour, minute=end.minute)
            notes.append(f"{template['id']}: 11月第4金曜から算出 → {start.date()}〜{end.date()}")
        else:
            start = _shift_year(start, target_year)
            end = _shift_year(end, target_year)
            # 12月末開始で終了が翌年になる行は、期間長を保持して揃える
            if end <= start:
                end = (start + timedelta(days=span)).replace(hour=end.hour, minute=end.minute)
        row = build_row(template, target_year, start, end)
        if row["id"] in existing_ids:
            notes.append(f"{row['id']}: 既存のためスキップ")
            continue
        out.append(row)

    out.sort(key=lambda r: r["start"])
    return out, notes


def validate_target(rows: list[dict]) -> None:
    for row in rows:
        start = _instant(row["start"])
        end = _instant(row["end"])
        if start >= end:
            raise ValueError(f"開始が終了以降です: {row['id']}")
        if not row["id"] or " " in row["id"]:
            raise ValueError(f"id が不正です: {row['id']!r}")
        if row["scale"] not in {"大型", "中規模", "小型"}:
            raise ValueError(f"scale が想定外です: {row['id']} {row['scale']}")


def main() -> int:
    args = parse_args()
    now = datetime.now(JST)
    target_year = args.year or now.year + 1
    source_year = args.source_year or target_year - 1
    if source_year >= target_year:
        print("--source-year は --year より前にしてください", file=sys.stderr)
        return 2

    try:
        rows = load_rows(args.sales.resolve())
    except (OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
        print(f"sales.json を読み込めません: {exc}", file=sys.stderr)
        return 1

    try:
        generated, notes = generate(rows, source_year, target_year)
        validate_target(generated)
    except ValueError as exc:
        print(f"生成に失敗: {exc}", file=sys.stderr)
        return 1

    for note in notes:
        print(f"# {note}", file=sys.stderr)
    print(f"# {len(generated)} 件を生成", file=sys.stderr)

    if not args.write:
        print(json.dumps({"sales": generated}, ensure_ascii=False, indent=2))
        return 0

    merged = rows + generated
    merged.sort(key=lambda r: r["start"])
    validate_target(merged)
    payload = dict(json.loads(args.sales.read_text(encoding="utf-8")))
    payload["sales"] = merged

    backup = args.backup or args.sales.with_name(f"{args.sales.name}.bak-{now.strftime('%Y%m%d%H%M%S')}")
    shutil.copyfile(args.sales, backup)
    args.sales.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"# {backup} にバックアップし、{len(generated)} 件を追加しました", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
