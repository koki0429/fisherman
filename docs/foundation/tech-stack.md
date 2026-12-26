# 技術スタック方針（案）

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.2 | 2026-12-20 | Claude（PM） | 未承認 | レビュー指摘を反映（レビュー記録は `requirements.md` §10） |
| 0.3 | 2026-12-22 | Claude（PM） | 未承認 | 画像の保存先を Q-005 の回答待ちに変更（R2 と KV を候補として併記）。Muse を参考扱いに変更 |

- 状態: **提案**。Q-008 で指示者に仮承認をもらい、リポジトリ雛形（FND-008〜013）を作る。その後、本アプリの基本設計で ADR として確定し、必要なら雛形を直す。
- 対象読者: PM・作業者。指示者向けの要約は `docs/project/approval-request.md`。
- 調査日: 2026-12-20。無料枠の数値は変わるため、基本設計時とリリース前に公式ページで再確認すること。

## 1. 基本方針

| 方針 | 内容 |
|---|---|
| 費用 0 円 | 本番は Cloudflare の **無料プラン** の範囲で動く構成に限定する。クレジットカード登録や有料プラン（Workers Paid 月 5 ドル等）が必要になる機能は、指示者の承認なしに採用しない。 |
| Docker の位置付け | Cloudflare Containers は有料プラン（月 5 ドル〜）のみのため、**本番では Docker を使わない**。Docker は「ローカル開発・テスト・CI の環境をそろえる」ために使う。指示（Docker でコンテナ管理）との差異のため Q-010 で確認する。 |
| 配布形態 | スマホのブラウザで使う Web アプリ（ホーム画面への追加も可）。ストア配布のスマホアプリは登録費用がかかるため対象外（Q-009 で確認）。 |
| 1 リポジトリ | フロントエンドとバックエンドを 1 つのリポジトリ（モノレポ）で管理し、別アプリへの転用時はリポジトリごとテンプレートとして複製できる構成にする。 |
| 言語統一 | フロント・バック・テストを TypeScript に統一し、作業者（サブエージェント）の切り替えコストと型の不整合を減らす。 |

## 2. 推奨構成

```mermaid
flowchart LR
  B[ブラウザ] -->|HTTPS| W["Cloudflare Workers<br>(静的アセット + API)"]
  W --> D1[(D1<br>SQLite)]
  W --> R2[(KV または R2<br>画像 ※Q-005)]
  W --> T[Turnstile<br>bot 対策]
  B --> M[地図タイル配信<br>外部無料サービス]
```

| レイヤ | 推奨 | 理由 |
|---|---|---|
| ホスティング | Cloudflare Workers（静的アセット機能） | Cloudflare 公式が新規プロジェクトは Pages ではなく Workers を推奨。SPA と API を 1 つの Worker で配信できる。 |
| フロントエンド | React + Vite（SPA）+ `@cloudflare/vite-plugin` | 公式ガイドの構成。情報量が多く、作業者が迷いにくい。 |
| バックエンド API | Hono（Workers 上で動作する軽量 Web フレームワーク） | Workers との相性が良く、型安全な API クライアントをフロントと共有できる。 |
| DB | Cloudflare D1（SQLite）+ Drizzle ORM | 無料枠あり、マイグレーションを型付きで管理できる。 |
| 画像保存 | MVP では写真なし。その後は Cloudflare KV（Q-005、2026-12-22 決定） | R2 は有効化に支払い情報の登録が必要で、無料枠を超えると自動で課金される（2026-12-21 確認、リスク R-03）。KV は登録不要だが、無料 1GB・書き込み 1,000 回/日。 |
| 認証 | Better Auth（D1 に保存）+ OAuth（Google 等）中心 | OSS・ベンダー依存なし・無料。パスワード認証は CPU 10ms 制限に抵触しやすいため避ける。代替: Clerk 無料枠（5 万 MRU）。 |
| bot 対策 | Cloudflare Turnstile | 無料・無制限。投稿・登録フォームに使う。 |
| テスト | API: Vitest + `@cloudflare/vitest-pool-workers`（istanbul でカバレッジ計測）／画面: Vitest + jsdom + Testing Library／E2E: Playwright | カバレッジ 100% を CI で強制できる。地図描画部分の扱いは `quality.md` §2。 |
| 品質 | TypeScript strict、ESLint、Prettier | |
| CI/CD | GitHub Actions（lint・テスト・カバレッジ・シークレットスキャン）＋ Dependabot（依存パッケージの脆弱性チェック）→ Wrangler でデプロイ | パブリックリポジトリなら無料。プライベートは月 2,000 分程度（決済手段未登録なら超過時に停止するだけで課金なし）。見積り: 1 回約 6 分（lint・UT 約 3 分＋E2E 約 3 分）× 月 100 プルリクエスト × 2 回 ≒ 1,200 分。超えそうな場合は E2E を main へのマージ時のみに減らす。 |
| ローカル環境 | Docker（Debian/Ubuntu ベースの Node イメージ）+ Docker Compose で `wrangler dev` | workerd は glibc 2.35 以上が必要なため Alpine は不可。`--ip 0.0.0.0` 指定と `.wrangler/state` のボリューム永続化が必要。 |

## 3. 無料枠の主な上限（2026-12-20 時点）

| サービス | 無料枠 | 超過時の挙動 |
|---|---|---|
| **使用予定** | | |
| Workers | 10 万リクエスト/日、CPU 10ms/リクエスト | エラー（Error 1027）。課金なし |
| D1 | 読み取り 500 万行/日、書き込み 10 万行/日、合計 5GB（1 DB 500MB） | UTC 0 時までエラー |
| Turnstile | 無制限 | — |
| GitHub Actions | パブリック無料／プライベート月 2,000 分程度 | 停止 |
| **画像の保存先（MVP の後に使う）** | | |
| KV | 読み取り 10 万/日、書き込み 1,000/日、保存 1GB | エラー。支払い情報の登録は不要 |
| R2 | 10GB/月、Class A 100 万回/月、Class B 1,000 万回/月、エグレス無料 | 支払い情報の登録が必要。超過分は自動で課金され、自動停止の仕組みはない（2026-12-21 確認） |
| **参考（現時点で不使用）** | | |
| Images | 変換 5,000 回/月（保存は有料） | 新しい変換がエラー |
| Workers Builds | 3,000 分/月 | — |

設計上の注意:
- **D1 の 1 DB 500MB** と **書き込み 10 万行/日** が成長時の主なボトルネック。投稿一覧はページングし、閲覧数カウント等で毎回書き込む実装は避ける。
- 画像は **ブラウザ側で縮小・再エンコードし、その時点で EXIF（撮影位置などの情報）を除去** してから保存する（保存先は Q-005 で決める）。Worker は CPU 10ms の制限があり画像の再エンコードはできないため、サーバー側はファイル先頭を検査して EXIF/GPS 情報が残っていれば拒否するだけにする。Images の変換回数も使わない。
- 使用量の監視は自動化する: GitHub Actions の定期実行（1 日 1 回）で Cloudflare の GraphQL Analytics API から使用量を取得し、上限の 70% を超えたら GitHub Issue を自動起票する（FND-013）。API トークン（読み取り専用）は指示者が発行する。

## 4. 地図・外部データ

| 用途 | 推奨 | 制約・注意 |
|---|---|---|
| 地図描画 | MapLibre GL JS（OSS） | — |
| 地図タイル | **OpenFreeMap**（商用可・閲覧数無制限・API キー不要） | 帰属表示「© OpenMapTiles Data from OpenStreetMap」必須（MapLibre が自動表示）。SLA なし。代替: 地理院タイル（出典明示で利用可、PDL1.0） |
| 使わないもの | OSM 公式タイル、MapTiler/Stadia 無料枠、Google Maps | OSM 公式は本番の主力利用不可、MapTiler/Stadia 無料枠は非商用のみ、Google は請求先アカウント（支払い情報）登録が必須 |
| 現在地・エリア指定 | ブラウザの Geolocation API ＋ 地図上でのタップ指定 | 外部 API 不要で 0 円 |
| 地名検索（ジオコーディング） | MVP では必須にしない。必要時は Nominatim をサーバー側キャッシュ付きで低頻度利用 | Nominatim はアプリ全体で 1 リクエスト/秒、入力補完は禁止。国土地理院の逆ジオコーダは継続提供保証なし |
| 天気（セブ島） | **MET Norway**（CC BY 4.0、全球対応、商用可） | User-Agent の設定とキャッシュが必須。出典を表示する。詳細は `research-cebu.md` §1 |
| 潮汐（セブ島） | **未定**（Q-014） | 商用で無料、かつ再利用条件が明確な提供元が見つからない。NAMRIA・PAGASA などフィリピン政府のデータを営利目的で使うには、機関の事前承認が必要（二次情報） |
| 天気・潮汐（日本、参考） | 気象庁のデータ（PDL1.0、出典を表示） | 日本を対象に加えるときに使う。独自予報は気象業務法上の許可が必要 |
| 使わないもの | Open-Meteo 無料 API、X API | Open-Meteo 無料 API は非商用限定。X API は従量課金のみで無料枠なし → **投稿はアプリ内のユーザー投稿のみ** とする |

### 法令・規約上の設計前提（要件定義で確定）

> 最初の対象エリアはセブ島（Q-012）。フィリピンの法令（データプライバシー法 RA 10173、漁業法 RA 10654、海洋保護区）は `research-cebu.md` §3 を参照。以下は日本の法令に関する前提で、運営者が日本在住のため、引き続き参考にする。
- 公開投稿のみでユーザー間 DM を持たない構成なら、電気通信事業法の届出は不要とされる（二次情報。リリース前に総合通信局へ確認）。**DM 機能を追加すると届出が必要**になる可能性が高い。
- 個人情報保護法は小規模事業者にも適用される。利用規約・プライバシーポリシーをリリース時に用意する。
- 投稿画像の EXIF（撮影位置などの情報）を除去し（方式は §3）、投稿位置は精度を丸められるようにする（自宅などの特定を防ぐため）。
- 漁業権・釣り禁止区域は都道府県ごとに異なり、全国統一のデータはない。注意書きの表示と不適切投稿の通報機能で対応する。

## 5. 出典
- Workers 上限: https://developers.cloudflare.com/workers/platform/limits/
- D1: https://developers.cloudflare.com/d1/platform/pricing/
- R2: https://developers.cloudflare.com/r2/pricing/
- Containers（有料のみ）: https://developers.cloudflare.com/containers/pricing/
- Pages から Workers への誘導: https://developers.cloudflare.com/pages/
- React on Workers: https://developers.cloudflare.com/workers/framework-guides/web-apps/react/
- ローカル開発: https://developers.cloudflare.com/workers/local-development/
- Better Auth（Auth.js の後継）: https://better-auth.com/blog/authjs-joins-better-auth
- Clerk プラン: https://clerk.com/changelog/2026-02-05-new-plans-more-value
- GitHub Actions 課金: https://docs.github.com/en/billing/concepts/product-billing/github-actions
- Workers Builds: https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- OpenFreeMap: https://openfreemap.org/
- OSM タイル利用ポリシー: https://operations.osmfoundation.org/policies/tiles/
- 地理院タイル: https://maps.gsi.go.jp/development/ichiran.html
- Nominatim 利用ポリシー: https://operations.osmfoundation.org/policies/nominatim/
- Google Maps 料金: https://developers.google.com/maps/billing-and-pricing/pricing-categories
- 気象庁 利用規約: https://www.jma.go.jp/jma/kishou/info/coment.html
- 気象庁 潮位表: https://www.data.jma.go.jp/kaiyou/db/tide/suisan/readme.html
- Open-Meteo 料金: https://open-meteo.com/en/pricing
- X API 料金: https://docs.x.com/x-api/getting-started/pricing
- 個人情報保護委員会（令和 8 年改正）: https://www.ppc.go.jp/personalinfo/legal/r8kaiseihogohou
- （参考。統括 PM には使わないことになった: 2026-12-22）Meta Muse（個人向け AI エージェント、2026-09 公開）: https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/
- Meta Muse Code（開発者向けコーディングエージェント、月 5/15/50/200 ドル）: https://dev.meta.ai/products/muse-code/
- Muse Code の公開経緯: https://developer.meta.com/ai/resources/blog/build-with-muse-code/
