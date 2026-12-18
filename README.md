# アリエク セールカレンダー

AliExpress（アリエク）のセール日程を日本時間で表示する静的ウェブページです。
GitHub Pages で公開でき、外部API・サーバー・データベースは一切使用しません。

## 概要

- 次のセールまでのカウントダウンを表示
- 月別カレンダーでセール期間を色付き表示
- セール一覧から AliExpress のセール会場ページへ移動（URL未確定のうちはセール名の検索ページにフォールバック）
- セール一覧から「Googleカレンダーに追加」ICSファイルをダウンロード
- スマホ対応のレスポンシブ・ダークテーマデザイン
- セール情報は `sales.json` で管理し、編集するだけで画面が更新されます

## 公開方法（GitHub Pages）

1. このリポジトリ（またはフォークしたリポジトリ）に `aliexpress-sale-calendar/` フォルダをコミット・push します。
2. GitHub リポジトリの **Settings > Pages** を開きます。
3. **Build and deployment > Source** で「Deploy from a branch」を選択。
4. Branch で `main`（または `master`）とフォルダ `/aliexpress-sale-calendar`（またはルート）を指定し、**Save** します。
5. 数分後、指定した GitHub Pages URL でページが公開されます。

※ ルートに直接置く場合は、サブフォルダ指定なしでルートブランチを選択してください。

## `sales.json` の更新方法

`aliexpress-sale-calendar/sales.json` を編集するだけで、カレンダーとカウントダウンが自動的に更新されます。

### 翌年分の生成（`scripts/generate_sales.py`）

前年実績をテンプレートに、翌年の行を規則で作り込みます。日付は前年と同じ月日へ移植し、`black-friday` の行だけ 11月第4金曜から算出します。

```sh
python scripts/generate_sales.py                 # dry-run（stdout に JSON、sales.json は触らない）
python scripts/generate_sales.py --year 2028     # 対象年を指定
python scripts/generate_sales.py --write         # sales.json に統合（同じフォルダに .bak-<stamp> を残す）
```

生成行は必ず `status: predicted` / `url: ""` です。既存の `id` と衝突する行はスキップされ、統合前に開始＜終了・`scale` の値域を検証します。

### 週次の差分検知（`.github/workflows/sales-diff.yml`）

毎週月曜 12:00 JST に公式 Wiki ページを取得し、`sales.json` の開催中・今後のセールと突き合わせて差分を Issue で提案します。

- ページは `urlopen` で取れる SSR 本文に加え、`schemaDataV2` の URL エンコード済み HTML もデコードして日付を拾います。
- `June 15–30` のような英字月・期間表記に対応し、記事内に年が無い項目は基準年を補完したうえで「要確認」として明示します。
- 5xx / タイムアウトは最大3回リトライし、4xx では再試行しません。
- `sales.json` の自動書き換えは一切行いません。反映は人の判断で `--write` か手編集で行ってください。

### テスト

```sh
python -m pytest tests -q
```

抽出・生成ロジックの回帰を CI（`sales-diff.yml` のテストステップ）でも確認します。

## 使い方（ローカル確認）

1. `d:/workspace/aliexpress-sale-calendar/` ディレクトリで `python -m http.server 8000` を実行する。
2. ブラウザで `http://localhost:8000/` を開く。
3. `index.html` をダブルクリックで直接開くと、ブラウザのセキュリティ制約により `fetch` が失敗し、`sales.json` が読み込まれない場合がある。必ずローカルサーバー経由でアクセスすること。

## 日程の確認方法

AliExpress のセール日程は頻繁に変更される可能性があります。以下の方法で最新情報を確認し、`sales.json` を更新してください。

1. AliExpress 公式サイトまたはアプリのセールページを確認
2. AliExpress Japan の公式SNS（X/Twitter、Instagram等）での告知を確認
3. セールページのカウントダウンタイマーから開始・終了日時を読み取る
4. 確定した日程を `sales.json` の `start` / `end` に反映してください

## 注意事項

- 本ページに掲載する日程・割引率・対象商品は、予告なく変動する可能性があります。
- 購入前に必ず **AliExpress公式サイト** で最新のセール情報をご確認ください。
- 本ツールは非公式のファン作成ツールであり、AliExpress株式会社とは関係ありません。
- ICSファイルはブラウザ上でJavaScriptにより生成・ダウンロードされます。サーバー側での処理は行いません。

## ライセンス

MIT License

Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
### 編集項目

| 項目 | 内容 | 例 |
|------|------|-----|
| `id` | セールを一意に識別するID | `"winter-sale-2026"` |
| `name` | セール名 | `"ウィンターセール"` |
| `start` | 開始日時（ISO 8601、日本時間） | `"2026-01-12T10:00:00+09:00"` |
| `end` | 終了日時（ISO 8601、日本時間） | `"2026-01-18T23:59:00+09:00"` |
| `scale` | 規模 | `"大型"` / `"中規模"` / `"小型"` |
| `status` | 確定状況 | `"predicted"` |
| `url` | セール会場ページのURL（未確定なら空文字） | `""` / `"https://www.aliexpress.com/..."` |
| `note` | 備考 | 日程変動の注意文 |

### セール会場リンク（`url`）について

AliExpress のセール会場ページは回ごとに作られる使い捨てのURL（例: `https://www.aliexpress.com/ssr/.../main-venue-...`）で、
セールが始まる前に予測して埋めておくことができません。そのため以下のように運用します。

1. `url` は空文字で置き、公式の告知後に会場ページURLを貼り込む
2. 貼り込むと、そのセールのカードのボタンが「セール会場を見る」に変わる
3. `url` が空のあいだは「AliExpressで探す」になり、`name_en`（無ければ `name`）での検索ページへ飛ぶ
4. `http://` / `https://` で始まらない値は会場URLとして使わず、検索フォールバックに戻る

### status の使い分け

すべてのセールは `predicted`（予想）として管理してください。
日程が確定した場合も、このツールでは `predicted` のまま運用し、ユーザーがAliExpress公式で最終確認する前提としてください。

編集後は `sales.json` を保存し、GitHub に push すれば反映されます。