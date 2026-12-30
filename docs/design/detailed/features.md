# 詳細設計書: 釣り場・釣果・タイムライン・地図・通報と非表示・利用規約

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-28 | Claude（設計担当） | 未承認 | 初版 |
| 0.2 | 2026-12-28 | Claude（設計担当） | 未承認 | レビュー（2026-12-28、1 回目）の指摘 14 件（Major 7・Minor 7）を反映（§11 の 1〜15）。PM の判断で、変更履歴の行数の上限（U-12）を後に回さず F3 で作る（`rate_limit` を F1 で作り、超えたら 429 `rate_limited`。§3.6・P-F02）。`test/api-inventory.ts`・`worker/api-matrix.test.ts` と `requireAdmin` を F1 に移した。batch の失敗の UT をトリガーで実行時に失敗させる形にし、同時の編集の UT の期待値を §3.2 に合わせた。地図の出典・拡大・移動の E2E を足した。文言の直書きを lint で禁止した。運営者向けの非表示を釣果と釣り場に分けた。規約・プライバシーポリシーの案に、見える範囲・利用許諾・安全・管轄・退会後の扱い・Cloudflare のログを足した。PR-6 の知らないパスの `RequireOnboarding` と矛盾がないことを確かめ、§4.7.1 に書いた |
| 0.3 | 2026-12-28 | Claude（設計担当） | 未承認 | 再レビュー（2026-12-28、2 回目）の指摘 5 件（Major 1・Minor 4）を反映（§11 の 16〜20）。変更履歴の行数の上限を、batch の前に読む形から、batch の各 `INSERT`・`UPDATE` に「今日の数 + n ≤ 250」の条件を付ける形に替え、同時の保存でも上限を超えないようにした（§2.3・§2.5・§2.6・§3.1・§3.2・§3.6・§4.4・C-F05・C-F14・P-F02、UT-FT-019 を追加）。`src/api.ts` の `knownErrorCodes` の 1 行と UT-FT-109 を F1 に入れた。`withAbortTrigger`・`beforeBatchDb`・`setRateLimit` を F3 に移した。F10 の依存に F2 を書き、12/29 に間に合わないときに 12/30 の朝へ回す PR（F9）を決めた。UT-FT-014・037 の書き方を直した |
| 0.4 | 2026-12-28 | Claude（設計担当） | 未承認 | 最終レビュー（2026-12-28、3 回目）の指摘 3 件（Minor 3）と、PR-F1 の実装（コミット `3333d65`）で分かったことを反映（§11 の 21〜24）。UT-FT-014 を、F1 で「使わない」行が既存の 4 本とちょうど一致することを確かめる形にした。`beforeBatchDb` の `hook` は最初の batch で 1 回だけ呼び、`hook` の中の要求 2 は本物の D1 で送ると書いた（#25・UT-FT-019）。12/29 の進め方の手順 3 に F10 を入れた。F1 で足したテストのヘルパー・一覧の列・型・`decodeCursor` の戻り値・`shared/domain.test.ts`（UT-FT-100）を書き戻し、要確認 C-F07〜09 を確かめた結果を書いた |

- 対応要件（`docs/requirements/requirements.md` 版 1.1）:
  - 釣り場: FR-020（登録）、FR-021（料金）、FR-022（釣りの可否）、FR-023（情報源と確認日）、FR-024（変更履歴）、FR-025（注意書き）、FR-026（SNS の情報の表示）
  - 釣果: FR-010（投稿）、FR-011（自分の投稿の削除）、FR-013（タイムライン）、FR-014（地図）
  - 通報・非表示: FR-030（通報）、FR-032（運営者による非表示）
  - そのほか: FR-042（利用規約・プライバシーポリシーのページ。文面は指示者が確認する）、FR-001 の受入基準の残り（ログイン後にタイムラインが表示される。`auth.md` §9.1）
  - 非機能: NFR-001（性能）、NFR-002（とくに (1) 401・(2) 他人の釣果の 403・(3) 運営者の API の 403 の UT）、NFR-004（費用）、NFR-005（現在地を取らない・プライバシーポリシーの項目）、NFR-006（カバレッジ 100%）、NFR-007（スマホの画面の大きさの E2E）
- 対応基本設計: `docs/design/basic-design.md` 版 1.0（承認済み）の §3（画面）・§4（API・共通のきまり・入力の規則・SNS の URL の条件）・§5（データモデル）・§6.4（権限の表）・§7.1〜7.2（性能・セキュリティ）・§7.5（無料枠）・§8（カバレッジの対象外 CX-1〜6）、`docs/decisions/ADR-0004-map.md`
  - 画面: SCR-04（タイムライン）、SCR-05（地図）、SCR-06（釣果の投稿。編集は対象外）、SCR-07（釣り場の詳細。通報の履歴は対象外）、SCR-08（釣り場の登録）、SCR-09（釣り場の情報の編集）、SCR-10（通報）、SCR-12・13（利用規約・プライバシーポリシーの本文）、SCR-14（通報の一覧。対応状況の変更は対象外）、SCR-15（共通のヘッダーのメニュー）
  - API: API-020・021・023（釣果）、API-030〜034（釣り場）、API-050（通報）、API-060・062・063（運営者）
- **対象外（CR-005。初回リリース（v0.1.0）の後）**: FR-006（退会）、FR-012（釣果の編集。API-022・`/catches/:id/edit`）、FR-027（SNS 要約の取り込み。API-040・SCR-11）、FR-031（通報の履歴と対応状況。API-035・API-061）、FR-040（投稿回数の制限）、FR-041（Turnstile）。基本設計書の該当部分は、後に実装するときの設計としてそのまま残る（CR-005）。本書の作りは、後から足すときに作り直しが要らない形にする（§2.2 の列、§2.4 の表、§4.5 の `ErrorCode`）。
  - **ただし、変更履歴の行数の上限（基本設計 U-12 = A、1 人 1 日 250 行）は後に回さない**（指示者の決定のため。PM の判断、2026-12-28。§10.2 P-F02）。そのために `rate_limit` テーブル（基本設計 §5 の形）と 429 `rate_limited` を本書で作る（§2.2・§3.6・§4.5）。FR-040 の回数の上限（釣果 30 回など）は後に回したまま。
- **ログインの機能の仕組みをそのまま使う**（`docs/design/detailed/auth.md` 版 0.11）: ①〜④ の確認の順番（`requireMember`・`checkWriteOrigin`・`limitBody`・`requireOnboarded`。auth.md §3.2・§3.3）、エラーの形と `errorResponse`（auth.md §4.5）、予期しない例外の `handleUnexpectedError`（auth.md §2.1 #15）、本文の大きさの上限（auth.md §4.8 の「以後の機能」の行に従い、API ごとの上限を §2.4 で決める）、画面の `request`・`ApiError`・`handleApiError`（auth.md §2.1 #22・#23・§4.6）、i18n の辞書（`src/i18n/messages.ts`）、門番の `RequireAuth`・`RequireOnboarding`（auth.md §2.1 #24）、UT のヘルパー（`signInOnboarded`・`apiRequest`・`failingDb`。auth.md §2.1 #37）。
- **前提**: ログインの機能の PR-6（`feat/FR-004-welcome`。SCR-03 と `/welcome` のルート、文言 `errorInvalidInput`・`errorUnknown`）が先に main にマージされていること。本書の PR は、どれもその後の main から作る。
- 本書の作成時、設計担当はネットワークに接続していない。パッケージの版・ライセンス・設定の書き方で、入れた版で確かめる必要があるものは「要確認」と書き、§10.1 にまとめた。**要確認の点は、実装の PR で、入れた版の型定義と UT で確かめる。** UT の期待値（何が保存されるか、何が返るか）は本書で決めた値を変えない。書き方が本書の想定と違ったときは、同じ結果になる別の書き方に替え、本書を改訂する。
- 本書の PR の番号は「PR-F1〜F10」と書く（auth.md の PR-0〜6 と区別するため）。

## 1. 処理概要

1. **釣り場の登録（FR-020）**: メンバーは地図（SCR-05）を長押し（パソコンはクリック）して位置を選び、確認の表示から SCR-08 に移って名前を付ける。API-031 が `spot` に 1 行（料金・釣りの可否は「未確認」）と、変更履歴 `spot_change` に「登録」の 1 行を、1 つのまとまり（D1 の batch）で保存する。
2. **釣り場の情報の更新（FR-021〜024）**: SCR-09 で料金・釣りの可否と、それぞれの情報源・補足・URL・確認日、変更の備考を入力する。API-033 は、画面とサーバーで同じ規則（`shared/validation/`）で確かめたあと、**前の値と違う項目だけ** を 1 項目 1 行で `spot_change` に残し、`spot` を更新する。2 人が同時に編集したときは、あとから保存した人に 409 を返す（読み込んだ時点の `version` を送る。§3.2）。変更履歴の行は 1 人 1 日 250 行まで（U-12。登録の 1 行も数える）で、超える保存はその全体を保存せず 429 を返す（§3.6）。
3. **釣り場の詳細（FR-023・025・026）**: SCR-07 は、料金・釣りの可否のそれぞれの横に、情報源・確認日・入力したメンバーを出す。情報源が「SNS の投稿」の値には「SNS の情報」の印と、元の投稿へのリンク（新しいタブ、`rel="noopener noreferrer"`）を出す。注意書き（FR-025）は、すべての釣り場の詳細に出す。この釣り場の釣果（API-020 の `spotId`）と変更履歴（API-034）も出す。
4. **釣果の投稿とタイムライン（FR-010・013）**: SCR-06 で釣り場（登録済みから選ぶ）・釣った日などを入力し、API-021 が `catch_post` に 1 行を保存する。SCR-04 は API-020 で新しい順に 20 件ずつ読み、下までスクロールすると次の 20 件を読む。
5. **自分の投稿の削除（FR-011）**: API-023 は本人の行だけを消す。他人の投稿は 403。
6. **地図（FR-014・022）**: SCR-05 は、開いたときに初めて MapLibre を読み込み（NFR-001）、API-030 の釣り場を、釣りの可否の色のピンで出す（禁止 = 赤、条件付き = 黄、釣り可 = 青、未確認 = 灰。凡例と一覧の文字でも示す）。ピンを押すと SCR-07 に移る。地図のタイルはブラウザが OpenFreeMap から直接読む（Worker を通さない）。
7. **通報（FR-030）**: 他人の釣果と釣り場に「通報」のボタンを出し、SCR-10 で理由（6 種類）とメモ（200 文字まで）を送る（API-050）。運営者は SCR-14（API-060）で一覧を見る。
8. **非表示（FR-032）**: 運営者は SCR-14・SCR-04・SCR-07 から、釣果・釣り場を非表示にし、元に戻せる（API-062・063）。非表示のものは、運営者以外には API でも画面でも出ない（存在しないものと同じ 404）。釣り場を非表示にすると、その釣り場の釣果も運営者以外には出ない（基本設計 §5.2）。
9. **利用規約・プライバシーポリシー（FR-042・NFR-005）**: auth.md の PR-5 で置いた仮のページ（`src/pages/LegalPages.tsx`）の中身を、本文に置き換える。文面の案は §4.9。**文面は指示者が確認してからマージする。**

範囲外（本書で作らないもの）: CR-005 の 6 件、釣り場の名前と位置の修正（U-04 = 作らない。登録を間違えたときは運営者が非表示にして登録し直す）、写真・天気・潮汐・地名検索（要件定義書 §3）、ログインした状態の E2E（U-05。§6.3 の注）。

## 2. モジュール構成（ファイル・関数）

### 2.1 作る・変えるファイル

「新」は新しく作るファイル、「変」は既存のファイルの変更、「消」は消すファイル。パスは `apps/web/` からの相対パス（#30・#31 を除く）。「PR」の列は §9 の PR の番号。

**Worker（API）と共通**

| # | ファイル | 新/変 | 役割 | 主な関数・値 | 対応要件 | PR |
|---|---|---|---|---|---|---|
| 1 | `worker/db/schema.ts` | 変 | `spot`・`catchPost`・`spotChange`・`report`・`rateLimit` のスキーマを足す（§2.2）。既存の 5 つは変えない | `spot`、`catchPost`、`spotChange`、`report`、`rateLimit` | FR-010, FR-020〜024, FR-030, FR-032, U-12 | F1 |
| 2 | `migrations/0002_features.sql` ほか `meta/` | 新 | `pnpm db:generate --name features` で生成する（手で書かない。CX-4・CX-5） | ― | 同上 | F1 |
| 3 | `shared/domain.ts` | 新 | 値の一覧（料金・釣りの可否・情報源・通報の理由・通報の対象・変更履歴の項目）。画面とサーバーで同じものを使う | `FEE_STATUSES`、`FISHING_STATUSES`、`INFO_SOURCES`、`REPORT_REASONS`、`REPORT_TARGET_TYPES`、`SPOT_CHANGE_FIELDS`、各型。値の一覧が §2.2・§4.2 と順番まで一致することを `shared/domain.test.ts`（UT-FT-100）で確かめる | FR-021〜024, FR-030 | F1 |
| 4 | `shared/api.ts` | 変 | §4 の要求・応答の型を足す（§4.4〜4.7）。`ErrorCode` に `rate_limited` を 1 つだけ足す（基本設計 §4.2 の記号。U-12。§4.5）。`src/api.ts` の `knownErrorCodes`（`Record<ErrorCode, true>`）は、`ErrorCode` に足すと型の確かめで失敗するので、同じ F1 で 1 行足す（#27） | `SpotSummary`、`SpotListResponse`、`SpotDetailResponse`、`SpotInfo`、`CreateSpotRequest`、`CreatedResponse`、`SpotInfoInput<S>`（API-033 の要求の 1 組。`S` は料金・釣りの可否の値の型）、`UpdateSpotRequest`、`UpdateSpotResponse`、`SpotChangeItem`、`SpotChangesResponse`、`CatchItem`、`CatchListResponse`、`CreateCatchRequest`、`CreateReportRequest`、`ReportTargetState`（API-060 の対象そのものの状態 `visible`・`hidden`・`deleted`）、`AdminReportItem`、`AdminReportsResponse`、`VisibilityRequest`、`OkResponse` | ― | F1 |
| 5 | `worker/middleware/body-limit.ts` | 変 | 本文の大きさの上限を API ごとに選ぶ（§2.4）。既存の `MAX_REQUEST_BODY_BYTES = 1024` は既定の上限として残す | `maxBodyBytes(method, path)`、`limitBody`（中で上限ごとの `bodyLimit` を 1 回だけ作って選ぶ） | NFR-002 | F1 |
| 6 | `worker/lib/ids.ts` | 新 | ID（UUID）の形の判定。形の違う ID は D1 を読まずに 404 | `isUuid(value)`、`newId()`（`crypto.randomUUID()`） | NFR-002 | F1 |
| 7 | `worker/lib/cursor.ts` | 新 | ページングの「続きの印」の作成と読み取り（§4.1） | `encodeCursor(at, id)`、`decodeCursor(value)` → `Cursor`（`{ at, id }`。`at` は時刻のミリ秒の数値）。不正なら `null` | FR-013, FR-024 | F1 |
| 8 | `worker/lib/json-body.ts` | 新 | 本文を JSON のオブジェクトとして読む（読めない・配列・`null` は `null`）。`me.ts` の `isPlainObject` と同じ判定。`me.ts` は変えない | `readJsonObject(c)`、`isPlainObject(value)` | NFR-002 | F1 |
| 9 | `worker/lib/viewer.ts` | 新 | 非表示のものを見られるか（運営者か）。毎回 `isAdminEmail` で判定する（基本設計 §6.2） | `canSeeHidden(env, member)` | FR-032 | F1 |
| 10 | `shared/text.ts` | 変 | 改行の正規化を足す | `normalizeNewlines(text)`（`\r\n`・`\r` → `\n`）。既存の 2 つは変えない | NFR-002 | F2 |
| 11 | `shared/validation/text-field.ts` | 新 | 自由入力の文字の規則（§4.2.1）。表示名（`display-name.ts`）と同じ考え方で、1 行の項目と複数行の項目を分ける。`display-name.ts` は変えない | `validateText(input, rule)`、`TextRule`、`TextError` | NFR-002, FR-010, FR-021〜024, FR-030 | F2 |
| 12 | `shared/date.ts` | 新 | フィリピン時間の今日、`YYYY-MM-DD` の判定、日時の表示の形 | `manilaToday(now)`、`isIsoDate(value)`、`formatManilaDateTime(ms)` | FR-010, FR-023 | F2 |
| 13 | `shared/validation/sns-url.ts` | 新 | SNS の投稿の URL の条件（基本設計 §4.4）。正規化した形を返す | `ALLOWED_SNS_HOSTS`、`normalizeSnsUrl(input)` | FR-023, FR-026, NFR-002 | F2 |
| 14 | `shared/validation/spot.ts` | 新 | 釣り場の登録と、情報の更新の規則（§4.2.2・4.2.3） | `roundCoordinate(value)`、`validateCreateSpot(input)`、`validateSpotInfo(kind, input, today)`、`validateUpdateSpot(input, today)` | FR-020〜024 | F2 |
| 15 | `shared/validation/catch.ts` | 新 | 釣果の投稿の規則（§4.2.4） | `validateCreateCatch(input, today)` | FR-010 | F2 |
| 16 | `shared/validation/report.ts` | 新 | 通報の規則（§4.2.5） | `validateCreateReport(input)` | FR-030 | F2 |
| 17 | `worker/lib/spot-diff.ts` | 新 | 今の値と、確かめたあとの新しい値を比べ、変わった項目の一覧を決まった順番で返す（純粋な関数） | `diffSpotInfo(current, next)` → `{ field, oldValue, newValue }[]`。比べる値の形 `SpotInfoValues`（列の名前ごとの 12 項目）と、それを作る `toSpotInfoValues(fee, fishing)`（確かめたあとの 2 組から）・`spotRowInfoValues(row)`（`spot` の今の行から）も置く（PR-F3 の実装で足した） | FR-024 | F3 |
| 18 | `worker/routes/spots.ts` | 新 | API-030〜034 | `spotRoutes`（Hono）、`spotChangesQuery(db, spotId, cursor)`（API-034 の一覧の問い合わせ。UT-FT-007 が `toSQL()` で計画を確かめるため書き出す）、`SPOT_CHANGES_PAGE_SIZE`（50） | FR-014, FR-020〜026, FR-032 | F3 |
| 19 | `worker/routes/catches.ts` | 新 | API-020・021・023 | `catchRoutes`（Hono） | FR-010, FR-011, FR-013, FR-032 | F4 |
| 20 | `worker/middleware/admin.ts` | 新 | ⑤ 運営者の確認。運営者でなければ 403 `forbidden`（基本設計 §4.2）。`worker/app.ts` で `app.use("/admin/*", requireAdmin)` として、§3.3 の 6 の最初（各 API のルートより前）に F1 で付ける（運営者の API がまだない F1 でも、`/api/admin/*` の知らないパスの 403・404 を UT-FT-015 で確かめられる） | `requireAdmin` | FR-032, NFR-002 | F1 |
| 21 | `worker/routes/reports.ts` | 新 | API-050 | `reportRoutes`（Hono） | FR-030 | F5 |
| 22 | `worker/routes/admin.ts` | 新 | API-060・062・063（`requireAdmin` は #20 で `app.ts` に付いているので、このファイルには付けない） | `adminRoutes`（Hono） | FR-030, FR-032 | F5 |
| 23 | `worker/app.ts` | 変 | §3.3 の 6 の位置の最初に `app.use("/admin/*", requireAdmin)` を足し（F1）、そのあとにルートを 1 行ずつ足す（`/spots`・`/catches`・`/reports`・`/admin`。F3〜F5）。順番の 1〜5・7・8 は変えない | ― | ― | F1, F3〜F5 |
| 24 | `test/api-inventory.ts` | 新 | Worker の UT 用（CX-1）。`/api/auth/*` 以外の API の一覧。列は `id`（API の番号）・`method`・`route`（`app.routes` のパス）・`path`（例の ID を入れた、呼ぶときのパス）・`admin`（運営者用か）・`beforeOnboarding`（同意前でも呼べるか。API-010・011 だけ true。UT-FT-012）・`usesFeatureTables`（本書のテーブルを使うか。UT-FT-014）・`body`（書き込みの API で送る本文。その API の入力の規則に合う値。GET はなし）。書き込みかは `method` から `isWrite(entry)` で決める。UT-FT-010〜015 がこれを使う。F1 で、既存の 4 本（API-010・011・090・091）の行で作る | `ApiEntry`、`API_INVENTORY`、`isWrite(entry)` | NFR-002 | F1（F3〜F5 で行を足す） |
| 25 | `test/feature-helpers.ts` | 新 | Worker の UT 用（CX-1）。F1: D1 に釣り場・釣果・通報を直接入れる、行を数える、テーブルを空にする。F3: 回数を直接入れる、batch の失敗とその直前の変更を作る仕組み（§6.1 の UT-FT-019・032・036〜038。使うのは F3 だけなので F3 で足し、F1 を小さくする） | F1: `insertSpot(values)`、`insertCatch(values)`、`insertReport(values)`、`countFeatureRows(table)`、`featureRowsSnapshot()`（本書の 5 つのテーブルの全部の行。「行が変わらない」の確かめに使う）、`resetFeatureTables()`、`FEATURE_TABLES`、`touchesFeatureTables(sql)`（SQL が本書の 5 つのテーブルを読み書きするか。`failingDb` の判定に使う。UT-FT-014）、`insertUser(email, displayName?)`（ログインせずに同意済みの利用者を D1 に直接入れる。`signIn` は Google の `sub` が既定で同じなので、2 人目はこれで入れる）、`userIdOf(email)`（外部キーに使う `user.id` を読む）。F3: `setRateLimit(userId, day, count)`、`rateLimitCount(userId, day)`（今日などの回数を読む。行がなければ `null`。PR-F3 の実装で足した）、`withAbortTrigger(table, event, fn)`（テストの間だけ `RAISE(ABORT)` のトリガーを作り、終わったら消す）、`beforeBatchDb(db, hook)`（`batch` が呼ばれたら、先に `hook` を本物の D1 で実行してから本物の `batch` を呼ぶ D1 の偽物。**`hook` は最初の `batch` で 1 回だけ呼び**、2 回目からの `batch` はそのまま本物を呼ぶ。`hook` の中で別の要求（要求 2）を `apiRequest` で最後まで送ることもできる。そのとき**要求 2 は、この偽物ではなく本物の D1（`env`）で送る**（偽物で送ると、要求 2 の batch でも `hook` が動いてしまうため）） | ― | F1（F3 で足す） |
| 26 | `worker/api-matrix.test.ts` | 新 | 全 API の 401・403・415・413・500 の UT（UT-FT-010〜015）。`test/api-inventory.ts` を読んで、表のすべての行で確かめる。F1 で UT-FT-010〜015 をすべて書く（F3〜F5 は一覧に行を足すだけで、このファイルは変えない） | ― | NFR-002 | F1 |
| 62 | `worker/lib/rate-limit.ts` | 新 | 変更履歴の行数の上限（U-12。§3.6）。上限の値、超えるかの判定（純粋な関数）、batch の各行に付ける上限の条件の SQL、batch の最後に入れる数え上げの SQL、batch が 0 行だったときに今日の数を読む問い合わせ | `SPOT_CHANGE_ROWS_PER_DAY`（250）、`RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS`（`"spot_change_rows"`）、`exceedsLimit(current, adding, limit)`、`withinLimitSql(userId, day, adding)`（`COALESCE((SELECT count …), 0) + :adding <= 250` の条件。値は分けて渡す）、`countSpotChangeRows(userId, day, rows, condition)`（数え上げの文の `SQL` を返す。D1 の batch には #65 で文にして並べる。PR-F3 の実装で `db` の引数をやめた）、`readSpotChangeCount(db, userId, day)` | FR-024, U-12 | F3 |
| 64 | `shared/validation/fields.ts` | 新 | 入力の規則（#11・#14〜16）で共通に使う小さな判定（PR-F2 の実装で足した）。見た目が空の判定は表示名（`display-name.ts`）と同じ考え方。`isUuidString` は `worker/lib/ids.ts` の `isUuid` と同じ形（小文字の UUID）で、画面の `src/api.ts`（#27）のパスの ID の確かめにも使う | `isBlankText(value)`、`isEmptyValue(value)`、`readField(input, name)`、`isPlainObject(value)`、`isUuidString(value)`、`isOneOf(values, value)`、`hasErrors(errors)`、`validateDateField(...)`（確認日・釣った日の `required`・`invalid_date`・`future_date`）、型 `ValidationResult`・`DateFieldError` | NFR-002, FR-010, FR-021〜024, FR-030 | F2 |
| 65 | `worker/lib/d1-statement.ts` | 新 | Drizzle で組み立てた文（`sql` の文か、`toSQL()` を持つ `update` など）を、値を分けて渡す D1 の文（`D1PreparedStatement`）にする。API-031・033 の batch を D1 の `batch`（`env.DB.batch`）に直接並べるため（§2.5・C-F14。PR-F3 の実装で足した） | `prepareStatement(d1, query)` | FR-024, U-12 | F3 |

**画面（React）**

| # | ファイル | 新/変 | 役割 | 主な関数・値 | 対応要件 | PR |
|---|---|---|---|---|---|---|
| 27 | `src/api.ts` | 変 | 本書の API を呼ぶ関数を **まとめて** 足す（画面の PR どうしで、このファイルの取り合いにならないように F2 で入れる）。どれも共通の `request` を通す。書き込みは `sendJson(method, path, body?)`（`Content-Type: application/json` を必ず付ける。本文のない DELETE も。auth.md §4.1）。クエリは `URLSearchParams` で作る。パスの ID は `isUuidString`（#64）で確かめ、UUID の形でない ID（`..` など。送るとパスが変わる）は送らずに、サーバーと同じ 404 `not_found` の `ApiError` で投げる（失敗した Promise で返す。§2.3 の「ID の形」と同じ扱い）。`fetchHealth` と、その UT は F6 で消す（`HomePage`（#38）が使っているため。§10.2 P-F12）。**F1 では `knownErrorCodes` に `rate_limited: true` の 1 行だけを足す**（#4 で `ErrorCode` に足すと、`Record<ErrorCode, true>` の書き漏れで型の確かめが失敗するため。UT-FT-109） | `fetchSpots`、`fetchSpot`、`createSpot`、`updateSpot`、`fetchSpotChanges`、`fetchCatches`、`createCatch`、`deleteCatch`、`createReport`、`fetchAdminReports`、`setCatchVisibility`、`setSpotVisibility`、`knownErrorCodes`（F1） | FR-010〜014, FR-020〜026, FR-030, FR-032, U-12 | F1（`knownErrorCodes` の 1 行）, F2, F6（`fetchHealth` を消す） |
| 28 | `src/i18n/messages.ts` | 変 | §4.8 の文言を **まとめて** 足す（F2）。値の一覧（料金など）の文言の対応は #29 | ― | FR-043 | F2 |
| 29 | `src/i18n/labels.ts` | 新 | 値（`shared/domain.ts`）から文言の鍵への対応。`Record<値, MessageKey>` にして、値を足したときの書き漏れを型で見つける | `feeStatusLabel`、`fishingStatusLabel`、`infoSourceLabel`、`reportReasonLabel`、`spotChangeFieldLabel`、`targetStateLabel` | FR-043 | F2 |
| 30 | `src/i18n/index.ts` | 変 | `t(key, params?)`: 文言の `{名前}` を `params` の値に置き換える（例: `{max} 文字までです`）。`params` がなければ今のまま | `t` | FR-043 | F2 |
| 31 | `/eslint.config.js`（リポジトリの直下） | 変 | 基本設計 §7.2 の lint の禁止: JSX の `dangerouslySetInnerHTML`、`setHTML`・`innerHTML`・`outerHTML`・`insertAdjacentHTML` の使用を `no-restricted-syntax` で禁止する（`apps/web/src/**` と `apps/web/shared/**`）。オブジェクトのプロパティとして渡す書き方（`Object.assign(el, { innerHTML })`、JSX の展開 `<div {...{ dangerouslySetInnerHTML }} />` など。セレクター `ObjectExpression > Property` の `key.name`・`key.value` と、テンプレート文字列のキー（`` { [`innerHTML`]: x } ``）の `key.quasis.0.value.raw` が `innerHTML`・`outerHTML`・`dangerouslySetInnerHTML`。テンプレート文字列のキーは PR-F6 で足した）も禁止する。あわせて FR-043 の受入基準（画面の文言をコードに直接書かない）のため、`apps/web/src/**/*.tsx`（`*.test.tsx` を除く）で、空白以外の文字を含む JSX の文字（セレクター `JSXText[value=/\S/]`）を同じ `no-restricted-syntax` で禁止する（文言は `t(...)` で出す。`{" "}` のような式の中の文字は対象外）。属性に直接書いた文字（`aria-label="…"` など）は lint で見分けられないので、レビューで確かめる（auth.md の画面と同じく `t(...)` を渡す）。CX-3 | ― | NFR-002, HNS-021, FR-043 | F2 |
| 32 | `src/dialogs.ts` | 新 | 削除の確認（`window.confirm`）を 1 つの関数にする。jsdom の `window.confirm` は動かないので、UT はこのファイルを偽物にする（auth.md の `src/navigation.ts` と同じ考え方）。このファイル自体の UT は `window.confirm` を `vi.spyOn` で置き換えて確かめる | `confirmAction(message)` | FR-011 | F6 |
| 33 | `src/hooks/usePagedList.ts` | 新 | 「続きの印」の一覧を読む共通の仕組み（最初の読み込み・続きの読み込み・読み直し・エラー）。エラーは `handleApiError` に渡し、401・同意前以外は画面に出す状態にする | `usePagedList(fetchPage)` → `{ items, status, hasMore, loadMore, reload, remove }`（PR-F6）。`fetchPage(cursor)` は `{ items, nextCursor }`（`Page<T>`）を返す。`status` は `loading`・`idle`・`error`。`hasMore` は最初のページを読む前と読めなかったときも `true`（もう一度読めるように）。読み込み中の `loadMore` は送らない（同じ描画の間に 2 回呼ばれても 1 回）。`reload` の前に始めた読み込みの結果は捨てる | FR-013, FR-024 | F6 |
| 34 | `src/components/LoadMore.tsx` | 新 | 「もっと見る」のボタンと、画面の下に来たら自動で押す仕組み（`IntersectionObserver`。ない環境ではボタンだけ）。自動で押すのは読み終えた状態（`idle`）のときだけ（読めなかったときは押さない。PR-F6） | `LoadMore`（`status`・`hasMore`・`onLoadMore` を受ける） | FR-013 | F6 |
| 35 | `src/components/CatchCard.tsx` | 新 | 釣果 1 件の表示（SCR-04 と SCR-07 で使う）。自分の投稿には「削除」（確認・API-023・エラーの扱いまでこの部品で行い、一覧から除くときは `onRemoved(id, 文言の鍵)` で一覧の側に知らせる。PR-F6）。F9 で「通報」と運営者の「非表示にする／表示に戻す」（釣果そのものの `hidden` だけを切り替える）と「非表示」「釣り場が非表示」の印（`spotHidden`）を足す | `CatchCard` | FR-010, FR-011, FR-013 | F6（F9 で変） |
| 36 | `src/pages/TimelinePage.tsx` | 新 | SCR-04 | `TimelinePage` | FR-001, FR-013 | F6 |
| 37 | `src/pages/CatchNewPage.tsx` | 新 | SCR-06（投稿だけ。編集は FR-012） | `CatchNewPage` | FR-010 | F6 |
| 38 | `src/pages/HomePage.tsx`・`HomePage.test.tsx` | 消 | SCR-04 の仮の画面。#36 に置き換える（auth.md §2.1 #28、§10.2 P-7）。呼ぶ画面がなくなるので、同じ PR で `src/api.ts` の `fetchHealth` とその UT も消す（#27。§10.2 P-F12）。`HomePage` だけが使っていた文言（`tagline`・`healthLabel`・`healthLoading`・`healthOk`・`healthError`）も `src/i18n/messages.ts` から消す（PR-F6） | ― | ― | F6 |
| 39 | `src/components/Header.tsx` | 変 | SCR-15 のメニュー（§4.7）。運営者には「通報の一覧」も。メニューは同意済みのメンバーだけに出す（同意前はどの画面も `/welcome` に移るため。PR-F6）。ログアウトの動きは変えない | `Header` | FR-005, FR-032 | F6 |
| 40 | `src/App.tsx` | 変 | §4.7 のルートを足す（F6・F7・F8・F9 がそれぞれの行を足す）。地図の画面は `lazy` で読み込む | `App` | ― | F6〜F9 |
| 41 | `src/map/config.ts` | 新 | 地図の決まった値（スタイルの URL、最初の中心とズーム）。UT（`src/map/config.test.ts`）は、#46 の CSP にスタイルのホストが入っていることと `Permissions-Policy` も確かめる（`public/_headers` を `?raw` で読む。PR-F7） | `MAP_STYLE_URL`、`MAP_INITIAL_VIEW` | FR-014 | F7 |
| 42 | `src/map/spot-features.ts` | 新 | 判断の処理（ADR-0004）: 釣り場の一覧から GeoJSON を作る、ピンの色、凡例、ピンの色の MapLibre の式、地図を押した場所にあるピンから釣り場の ID を決める | `toFeatureCollection(spots)`、`PIN_COLORS`、`legendItems()`、`circleColorExpression()`、`spotIdFromFeatures(features)`。PR-F7 の実装で足した: source と layer の ID（`SPOT_SOURCE_ID`・`SPOT_LAYER_ID`）、押した点の周りの四角 `hitBox(point)`（`PIN_HIT_PADDING` = 10px。指でもピンを押せるように、`queryRenderedFeatures` に点ではなく四角を渡す）、型 `SpotFeatureCollection`・`LegendItem`・`ScreenPoint`。再レビューで足した: 描かれたピンの釣り場の数 `countDistinctSpots(features)`（`properties.id` の重複を除く。§11 の 39） | FR-014, FR-022 | F7 |
| 43 | `src/map/pointer.ts` | 新 | 長押しとクリックの判定（純粋な状態の機械。時計は引数で受ける）。長押し（500ms、動きが 10px 以内）とマウスのクリック → 「場所を選んだ」、ピンの上のタップ・クリック → 「釣り場を選んだ」、タッチのあとに来るクリックは無視 | `createMapPointer(options)` → `{ touchStart, touchMove, touchEnd, touchCancel, click, dispose }`。`options` は `now`・`setTimer`・`clearTimer`・`spotAt(point)`（押した点の釣り場の ID）・`onSelectSpot`・`onPickLocation`。PR-F7 の実装で `touchCancel`（ブラウザが指の操作を取り消したとき。長押しにもタップにもしない）を足した。タッチのあとのクリックを無視するのは、最後の指の出来事から 800ms 以内（800ms ちょうどは無視、801ms は受ける） | FR-014, FR-020 | F7 |
| 44 | `src/map/MapCanvas.tsx` | 新 | **CX-6（地図描画の薄いラッパー。カバレッジの対象外）**。MapLibre の地図を作り、GeoJSON の `source` と円の `layer` を足し、地図の出来事を #43 に渡すだけ。吹き出し（Popup）は使わない（`setHTML` を使う場面を作らない）。判断はすべて #42・#43 に置く。PR-F7 の実装: ① `maplibre-gl` は自分のファイルの隣から Worker（`maplibre-gl-worker.mjs`）を読むが、ビルドでは隣に置かれないので、`maplibre-gl/dist/maplibre-gl-worker.mjs?url` を Vite に自分のファイルとして出させ、`setWorkerUrl` で渡す（同じオリジンのモジュールの Worker になるので、#46 の CSP の `worker-src` に `'self'` を足した）。② `onError` は、地図の作成の例外（WebGL がない・要素がない）と、スタイルを読む前（最初の `styledata` の前）の `error` だけ（スタイルを読んだあとのタイルのエラーでは地図は使えるので呼ばない）。③ 押す操作は `load` で layer を足したあとから受ける。④ 地図は回さない（`dragRotate`・`pitchWithRotate`・`touchPitch` を止め、指の回転も止める。方位のボタンがなく戻せないため）。⑤ 地図の要素は `useId` の id で渡す（`ref` の `null` の確かめの分岐を作らない）。⑥ 作成の例外とスタイルを読む前の `error` は、`console.error`（決まった文と例外）に出してから `onError` を呼ぶ（listener があると MapLibre は自分で出さないため。PR-F7 のレビュー）。⑦ 描き終えるたび（`idle`）に、描かれているピンの数を地図の要素の `data-rendered-spots` に書く（E2E-FT-01・03 がピンを描いたのを待ってから 1 回だけ押すため。画面の動きには使わない） | `MapCanvas`（`spots`・`onSelectSpot`・`onPickLocation`・`onError` を受ける） | FR-014 | F7 |
| 45 | `src/pages/MapPage.tsx` | 新 | SCR-05。`MapCanvas`、凡例、場所を選んだときの確認の表示、釣り場の一覧（地図が使えない人・読めないときのため）、「地図を表示できません」 | `MapPage`（`default export`。`lazy` で読む）。API-030 を読み終えてから `MapCanvas` を出す（読めなければ `errorUnknown` だけ）。場所を選んだときの確認は、地図の下の `section`（見出し `mapPickTitle`）で、出したら「ここに登録する」にフォーカスを移す（地図の下に出るので見える所まで動かす。PR-F7） | FR-014, FR-020, FR-022 | F7 |
| 46 | `public/_headers` | 新 | 基本設計 §1.4 #5・§7.2 の HTTP ヘッダー（§4.7.3）。地図に要る `https://tiles.openfreemap.org` と `blob:` を含める。`worker-src` は `'self' blob:`（MapLibre の Worker を同じオリジンのファイルから作るため。#44 の ①。PR-F7） | ― | NFR-002, NFR-005 | F7 |
| 47 | `e2e/map.spec.ts`、`e2e/fixtures/map-style.json`、`e2e/fixtures/tile.png` | 新 | 地図の E2E（§6.3。CX-6 の代わりの確かめ方）。API と地図のスタイル・タイルは `page.route` で偽物にする（ログインもしない。アプリのコードに抜け道は作らない）。`map-style.json` は、ラスターのタイルの `source`（タイルの URL は `https://tiles.openfreemap.org/e2e/{z}/{x}/{y}.png`、`attribution` に決まった文字）を 1 つだけ持つ小さなスタイル。`tile.png` は 1 点だけの小さな画像。API の偽物は #63 を使う。パソコンだけの E2E（01・02・08）は `chromium` のプロジェクトだけ、スマホだけの E2E（03・09）は `mobile` のプロジェクトだけで動かし（`test.skip`）、07 は両方で動かす。スタイル・タイル以外の `tiles.openfreemap.org` の要求は止めて記録し、テストの終わりに 0 件を確かめる（PR-F7） | ― | FR-014, NFR-007 | F7 |
| 48 | `playwright.config.ts` | 変 | スマホの画面の大きさのプロジェクト（`devices["Pixel 7"]`、名前は `mobile`）を足す（NFR-007。CX-3）。既存の E2E もスマホの大きさで動く | ― | NFR-007 | F7 |
| 49 | `src/components/SpotInfoView.tsx` | 新 | 料金・釣りの可否のどちらか 1 つの表示（値・メモ・情報源・補足・確認日・入力したメンバー・「SNS の情報」の印とリンク） | `SpotInfoView` | FR-021〜023, FR-026 | F8 |
| 50 | `src/pages/SpotDetailPage.tsx` | 新 | SCR-07（注意書き、料金・釣りの可否、この釣り場の釣果、変更履歴） | `SpotDetailPage` | FR-021〜026 | F8 |
| 51 | `src/pages/SpotNewPage.tsx` | 新 | SCR-08 | `SpotNewPage` | FR-020 | F8 |
| 52 | `src/pages/SpotEditPage.tsx` | 新 | SCR-09 | `SpotEditPage` | FR-021〜024 | F8 |
| 53 | `src/components/ReportDialog.tsx` | 新 | SCR-10（通報の入力。ページの中に開く囲み）。「通報」のボタン（開閉。`aria-expanded`）と、送れたときの文言の `role="status"` の枠もこの部品に置く（フォーカスを開いたボタンに戻すため。PR-F9） | `ReportDialog`（`targetType`・`targetId` を受ける） | FR-030 | F9 |
| 54 | `src/components/VisibilityToggle.tsx` | 新 | 運営者の「非表示にする／表示に戻す」。運営者（`/api/me` の `isAdmin`）でなければ何も描かない（呼ぶ側で運営者かを確かめない。PR-F9） | `VisibilityToggle`（`targetType`・`targetId`・`hidden`・`onChange(hidden)` を受ける） | FR-032 | F9 |
| 55 | `src/pages/AdminReportsPage.tsx` | 新 | SCR-14（一覧と、対象の非表示・解除だけ。対応状況の変更は FR-031） | `AdminReportsPage` | FR-030, FR-032 | F9 |
| 56 | `src/auth/RequireAuth.tsx` | 変 | `RequireAdmin` を足す: 運営者でなければ文言 `notFound` だけを出す（運営者の画面があることも知らせない。API も呼ばない） | `RequireAdmin` | FR-032, NFR-002 | F9 |
| 57 | `src/i18n/legal.ts` | 新 | 利用規約・プライバシーポリシーの本文（§4.9。指示者が確認した文）。見出しと段落の並び。節の見出しは §4.9 の番号つき（「1. この規約について」）、段落は §4.9 の「—」のあとの文 | `termsContent`、`privacyContent`（型 `LegalDocument`: `enactedOn`（`YYYY-MM-DD`）と `sections`。型 `LegalSection`: `heading` と `paragraphs`） | FR-042, NFR-005, FR-043 | F10 |
| 58 | `src/pages/LegalPages.tsx` | 変 | 仮のページ（auth.md §2.1 #42）を、#57 を表示する形に置き換える。公開のページのまま（門番の外、API を呼ばない）。制定日は「制定日: 2026-12-31」の 1 行。仮のページの文言 `comingSoon`（「準備中です。」）は使わなくなるので `messages.ts` から消す（§11 の 40） | `TermsPage`、`PrivacyPage` | FR-042 | F10 |
| 59 | `e2e/legal.spec.ts` | 新 | ログインなしで SCR-01 から SCR-12・13 を開ける（FR-042 の受入基準） | ― | FR-042 | F10 |
| 60 | `vitest.client.config.ts` | 変 | カバレッジの `exclude` に `src/map/MapCanvas.tsx` を足す（**CX-6 だけ**。承認済みの種類。CX-3） | ― | NFR-006 | F7 |
| 61 | `docs/test/ut-report-features.md` | 新 | UT の報告書（`phase-implement` のテンプレートから。CI の URL・コミット・カバレッジの値） | ― | NFR-006, NFR-009 | F9 |
| 63 | `e2e/fixtures/mock-api.ts` | 新 | E2E の API の偽物の共通の仕組み（CX-1）。最初に `/api/**` のすべての要求を受ける「偽物を決めていない要求」の route を登録し、その要求のメソッドとパスを記録して止める（`route.abort()`）。各テストの偽物の route はそのあとに登録する（Playwright は後に登録した route を先に使う）。`afterEach` で「記録が 0 件」を確かめ、1 件でもあればテストを失敗にする（§6.3） | `mockApi(page)` → `{ json(method, path, body, status?), unexpected }` | NFR-007 | F2（F6〜F8 の E2E が使う） |

- テストのファイル（`*.test.ts`・`*.test.tsx`）は、上の各ファイルの隣に置く（既存のやり方と同じ）。
- #62・#63 は版 0.2 で、#64 は PR-F2 の実装のあとに足した（ほかの番号を変えないため、それぞれの表の終わりに置いた）。
- `worker/routes/me.ts` と `shared/validation/display-name.ts` は変えない（動いているものを変えない。同じ判定の関数が 2 つになるが、まとめるのは初回リリースの後でよい）。

### 2.2 D1 のテーブルと索引

列名は D1 では `snake_case`、Drizzle のプロパティ名は `camelCase`（auth.md §2.4 と同じ）。日時は `integer(..., { mode: "timestamp_ms" })`。「釣った日」「確認日」は `YYYY-MM-DD` の文字（基本設計 §5.1）。ID は `crypto.randomUUID()`（UUID。推測されにくい）。値の一覧（料金の値など）の正しさは API で確かめ、DB の CHECK 制約は付けない（規則を `shared/` の 1 か所にするため）。

D1 は外部キーの制約を守らせる（要確認 C-F08）。`user` を消したとき（FR-006 の手順。初回リリースの後）に備え、入力したメンバーなどの列は `ON DELETE SET NULL`（U-02 = 残して「退会したメンバー」と出す）、釣果は `ON DELETE CASCADE`（基本設計 §6.6 で消すもの）にする。

**`spot`（釣り場）**

| 列 | 型 | NULL | 既定 | 中身 |
|---|---|---|---|---|
| `id` | text | 不可 | ― | 主キー。UUID |
| `name` | text | 不可 | ― | 名前（1〜50 文字）。登録のあとは変えない（U-04） |
| `lat`・`lng` | real | 不可 | ― | 緯度・経度。小数 6 桁に丸めた値 |
| `fee_status` | text | 不可 | `'unknown'` | `free`・`paid`・`unknown` |
| `fee_note` | text | 可 | ― | 料金のメモ（`paid` のときだけ。100 文字まで） |
| `fee_source` | text | 可 | ― | `sign`・`government`・`word_of_mouth`・`sns`・`other`（`unknown` のときは空） |
| `fee_source_note` | text | 可 | ― | 情報源の補足（50 文字まで） |
| `fee_source_url` | text | 可 | ― | SNS の投稿の URL（`sns` のときだけ。正規化した形） |
| `fee_checked_on` | text | 可 | ― | 確認日 `YYYY-MM-DD` |
| `fee_updated_by` | text | 可 | ― | 料金を最後に変えたメンバー。`user.id` への外部キー（`ON DELETE SET NULL`） |
| `fishing_status` | text | 不可 | `'unknown'` | `allowed`・`conditional`・`banned`・`unknown` |
| `fishing_note`・`fishing_source`・`fishing_source_note`・`fishing_source_url`・`fishing_checked_on`・`fishing_updated_by` | （料金と同じ） | 可 | ― | 釣りの可否の同じ組。`fishing_note` は `conditional`・`banned` のときだけ（200 文字まで） |
| `created_by` | text | 可 | ― | 登録したメンバー（外部キー、`ON DELETE SET NULL`） |
| `created_at`・`updated_at` | integer（ms） | 不可 | ― | `updated_at` は情報の更新の日時で、API-033 の `version` に使う（§3.2）。非表示・解除では変えない |
| `hidden_at` | integer（ms） | 可 | ― | 非表示にした日時。表示中は空 |
| `hidden_by` | text | 可 | ― | 非表示にした運営者（外部キー、`ON DELETE SET NULL`） |

索引: 主キーだけ（§10.2 P-F01）。地図の一覧（API-030）は、全部の行を読むので索引で減らせない。並べ替えも画面で行う（名前の順）。

**`catch_post`（釣果）**

| 列 | 型 | NULL | 中身 |
|---|---|---|---|
| `id` | text | 不可 | 主キー。UUID |
| `spot_id` | text | 不可 | `spot.id` への外部キー（釣り場は消さないので `ON DELETE` は付けない） |
| `user_id` | text | 不可 | 投稿したメンバー。`user.id` への外部キー（`ON DELETE CASCADE`） |
| `caught_on` | text | 不可 | 釣った日 `YYYY-MM-DD` |
| `species`・`size_text` | text | 可 | 魚の種類・大きさ（それぞれ 50 文字まで） |
| `count` | integer | 可 | 数（1〜999） |
| `body` | text | 可 | 本文（500 文字まで。改行を含められる） |
| `created_at`・`updated_at` | integer（ms） | 不可 | `updated_at` は編集（FR-012）のための列。本書の範囲では `created_at` と同じ値 |
| `hidden_at`・`hidden_by` | | 可 | `spot` と同じ |

索引:
- `catch_post_created_idx`: (`created_at`, `id`)。タイムライン（新しい順、同じ時刻は `id` で並べる）
- `catch_post_spot_created_idx`: (`spot_id`, `created_at`, `id`)。釣り場ごとの釣果
- `catch_post_user_idx`: (`user_id`)。退会の削除（FR-006）と、`ON DELETE CASCADE` の探索
- 基本設計 §5.2 の「非表示でないもの」の部分の索引（`WHERE hidden_at IS NULL`）にはしない。運営者は非表示のものも同じ並びで見るため、同じ索引を使えるようにする（§10.2 P-F01）

**`spot_change`（釣り場の変更履歴）**

| 列 | 型 | NULL | 中身 |
|---|---|---|---|
| `id` | text | 不可 | 主キー。UUID |
| `spot_id` | text | 不可 | `spot.id` への外部キー |
| `field` | text | 不可 | 変えた項目。`created`（登録）か、`shared/domain.ts` の `SPOT_CHANGE_FIELDS` の 12 個（`fee_status`・`fee_note`・`fee_source`・`fee_source_note`・`fee_source_url`・`fee_checked_on`・`fishing_status`・`fishing_note`・`fishing_source`・`fishing_source_note`・`fishing_source_url`・`fishing_checked_on`） |
| `old_value`・`new_value` | text | 可 | 変更前・変更後の値（保存した形の文字。値の一覧は記号のまま。空は NULL）。`created` の行は `old_value` が空、`new_value` が名前 |
| `note` | text | 可 | 変更の備考（100 文字まで）。1 回の保存の行すべてに同じ値 |
| `changed_by` | text | 可 | 変えたメンバー（外部キー、`ON DELETE SET NULL`） |
| `changed_at` | integer（ms） | 不可 | 1 回の保存の行すべてに同じ値 |

索引: `spot_change_spot_changed_idx`: (`spot_id`, `changed_at`, `id`)。

**`report`（通報）**

| 列 | 型 | NULL | 既定 | 中身 |
|---|---|---|---|---|
| `id` | text | 不可 | ― | 主キー。UUID |
| `target_type` | text | 不可 | ― | `catch`・`spot` |
| `target_id` | text | 不可 | ― | 釣果か釣り場の ID。どちらも指すので外部キーは付けない（基本設計 §5.2。API で確かめる）。釣果が消されても行は残す |
| `spot_id` | text | 不可 | ― | 釣り場の ID（釣果への通報は、その釣果の釣り場）。外部キー。FR-031 の釣り場ごとの一覧のための列 |
| `reason` | text | 不可 | ― | `illegal`・`wrong_fee`・`danger`・`abuse`・`spam`・`other` |
| `memo` | text | 可 | ― | メモ（200 文字まで。改行を含められる） |
| `status` | text | 不可 | `'open'` | `open`・`resolved`・`dismissed`。本書の範囲では常に `open`（変えるのは FR-031） |
| `reporter_id` | text | 可 | ― | 通報したメンバー（外部キー、`ON DELETE SET NULL`）。運営者への応答にだけ名前を入れる |
| `created_at` | integer（ms） | 不可 | ― | |
| `handled_at`・`handled_by` | | 可 | ― | FR-031 のための列。本書の範囲では常に空（`handled_by` は外部キー、`ON DELETE SET NULL`） |

索引: `report_created_idx`: (`created_at`, `id`)。運営者の一覧（新しい順）。基本設計 §5.2 の `status`+`created_at` と `spot_id`+`created_at` は、使う API（FR-031 の API-035・API-060 の `status` の絞り込み）と同じ PR で足す（使わない索引の書き込みを増やさない。§10.2 P-F01）。

**`rate_limit`（回数。本書では変更履歴の行数の上限 U-12 だけに使う。§3.6）**

基本設計 §5.1・§5.2 の形のまま作る（FR-040 の回数の上限を足すときに、`action` の値を増やすだけで使えるように）。

| 列 | 型 | NULL | 既定 | 中身 |
|---|---|---|---|---|
| `user_id` | text | 不可 | ― | `user.id` への外部キー（`ON DELETE CASCADE`。退会のときに消すもの。基本設計 §6.6） |
| `action` | text | 不可 | ― | 数える操作の種類。本書では `spot_change_rows`（変更履歴の行）の 1 種類だけ |
| `day` | text | 不可 | ― | フィリピン時間の日付 `YYYY-MM-DD`（`manilaToday`） |
| `count` | integer | 不可 | `0` | その日に数えた数（`spot_change_rows` では、作った `spot_change` の行の数） |

主キー: (`user_id`, `action`, `day`)。ほかの索引は作らない。古い日の行は消さない（1 人 1 日 1 行で、3 名で 1 年に約 1,100 行。容量に影響しない。FR-040 を足すときに扱いを決める）。

- 主キーが文字（text）のテーブル（`spot`・`catch_post`・`spot_change`・`report`・`rate_limit`）は、SQLite が主キーの索引（`sqlite_autoindex_…`）を自動で作る。行を足す・消すと、その索引の行も書き込まれる（§2.6 の見積りに入れた）。
- マイグレーション: スキーマを変えたあと `pnpm db:generate --name features` で `migrations/0002_features.sql` を生成する（名前を付ける書き方は要確認 C-F09。付けられなければ生成された名前のまま）。生成した SQL に、上の列・NULL・既定・外部キー（`ON DELETE` を含む）・索引がすべてあることを、PR のレビューで確かめる。UT の前に `test/apply-migrations.ts` で毎回当たる（CX-5）。
- 本番・ステージングへのマイグレーションの適用は、指示者が `d1 export` で書き出してから行う（HNS-032。基本設計 §7.3）。本書の PR はコードとマイグレーションのファイルだけを作り、当てるのは指示者。
- 保存する個人情報は、基本設計 §5.3 の一覧（表示名・投稿内容・SNS の投稿の URL）の範囲。投稿者の位置は持たない（釣果の位置は釣り場の位置。FR-010・NFR-005）。D1 には IP アドレスとブラウザの情報（User-Agent）を保存しない。ただし `wrangler.jsonc` の `observability`（Workers Logs）が有効なので、Cloudflare が要求の記録（日時・URL のパス・応答の状態・`console.error` の文など）を一定の期間だけ残す（保存の期間は無料プランも 7 日。C-F12 で 2026-12-28 に Cloudflare の公式文書 Workers Logs の Limits と Observability の Pricing で確かめた）。プライバシーポリシーの案（§4.9）は、この記録があることと期間を書く。

### 2.3 確認の順番（⑤ 運営者・⑥ 本人）

auth.md §3.2・§3.3 の ①〜④ のあとに、各ルートの中で次を行う（基本設計 §4.2）。

| 確認 | どこで | だめなとき |
|---|---|---|
| ⑤ 運営者か | `/api/admin/*` の最初の `requireAdmin`（#20。`app.ts` の `app.use("/admin/*", requireAdmin)`、F1）。`isAdminEmail(env, member.email)` を毎回呼ぶ（DB に運営者の印を持たない） | 403 `forbidden`。D1 は読まない |
| 非表示のものを見られるか | 各ルートで `canSeeHidden(env, member)`（#9）。運営者だけ true | 運営者以外には、非表示の釣果・釣り場・非表示の釣り場の釣果は、ないものとして扱う（一覧に出さない、1 件なら 404 `not_found`） |
| ⑥ 本人の投稿か | API-023 の削除（§4.6.3） | 他人の投稿は 403 `forbidden`。運営者でも他人の投稿は消せない（基本設計 §6.4。非表示で対応する） |
| ID の形 | パスの `:id`・クエリの `spotId`・本文の `spotId`・`targetId` を `isUuid` で確かめる | パスの ID は 404 `not_found`、本文の ID は 400 `invalid_input`（D1 を読まない） |
| 変更履歴の行数の上限（U-12） | API-031・033 で、入力の規則と対象の確かめのあと、batch の各 `INSERT`・`UPDATE` の条件（§3.6）。batch の前には読まない | 429 `rate_limited`。何も保存しない（同時の保存でも超えない） |

- `/api/admin/*` の下の知らないパスは、運営者には 404、運営者以外には 403（`requireAdmin` が先に効くため。運営者の API があることは、運営者以外に区別して見せない）。
- 運営者は、許可アドレス（`ALLOWED_EMAILS`）**と** 運営者のアドレス（`ADMIN_EMAILS`）の両方にある人（auth.md §4.2）。

### 2.4 本文の大きさの上限（`worker/middleware/body-limit.ts`。auth.md §4.8 の「以後の機能」）

auth.md §4.8 の共通の上限（1KB）を既定として残し、本文の大きい API だけ広げる。上限は「入力の規則（§4.2）のいちばん長い場合の UTF-8 のバイト数」に、JSON の書き方の違い（`\"`・`\n`・`\uXXXX` の書き方で、1 文字が最大 6 バイトになる）と項目の名前の分を足して決めた。

| API | 上限 | 決め方 |
|---|---|---|
| API-021 `POST /api/catches` | **8KB（8,192 バイト）** | 本文 1,500 バイト + 種類 150 + 大きさ 150 = 1,800 バイトの文字が、すべて `\uXXXX` で書かれても約 3,600 バイト（3 バイトの文字 → 6 バイト）。ほかの項目と名前は 200 バイト未満。2 倍の余裕をとる |
| API-033 `PATCH /api/spots/:id` | **16KB（16,384 バイト）** | 文字の項目の合計: メモ 300 + 内容 600 + 補足 150 × 2 + URL 500 × 2 + 備考 300 = 2,500 バイト。`\uXXXX` で書かれて約 5,000 バイト。URL は正規化の前の形で送られうるので、さらに余裕をとる |
| API-050 `POST /api/reports` | **4KB（4,096 バイト）** | メモ 600 バイト、`\uXXXX` で約 1,200 バイト |
| そのほか（API-031・API-023・API-062・API-063 と、auth.md の API） | 1KB（既定のまま） | API-031 は名前 150 バイト（`\uXXXX` で約 300）と数値 2 つ。API-023 は本文なし。API-062・063 は `{"hidden":true}` |

- `maxBodyBytes(method, path)` は、メソッドと `c.req.path`（`/api` を含むパス）から上限を返す純粋な関数。`PATCH /api/spots/:id` は `^/api/spots/[^/]+$` で判定する（ID の形は見ない。形の違う ID はあとで 404）。
- `limitBody` は、上の 4 つの上限ごとに Hono の `bodyLimit` を **モジュールを読んだときに 1 回だけ** 作り、要求ごとに選んで呼ぶ（要求ごとに作らない）。超えたときは今と同じ 413 `invalid_input`。
- 位置（§3.3 の 4 の `checkWriteOrigin` のすぐあと）と、`Content-Length` の扱い（auth.md §4.8 の注）は変えない。auth.md の UT-AU-060 はそのまま通る（既定の 1KB の API で確かめているため）。

### 2.5 そのほかの共通の決めごと

- **D1 のエラー**: 新しいルートでは `try/catch` を書かず、`app.onError` の `handleUnexpectedError`（auth.md §2.1 #15）に任せる。応答は 500 `internal`、ログは決まった文 `"unexpected error"` だけ（例外の本文には SQL の値＝投稿の中身が入りうるため。HNS-043 (6)）。`me.ts` のようにルートごとにログの文を変えないのは、受け止める分岐を増やさず、ログに出すものを 1 か所で決めるため（§10.2 P-F08）。
- **まとまりで保存する**: 2 つ以上の行を書く保存（API-031・API-033）は D1 の `batch`（1 つのトランザクションとして、全部が成功するか全部が失敗し、batch の文の間にほかの要求の書き込みが入らない。要確認 C-F05）で行う。**本書の上限と同時の編集の扱いは、この前提に頼る**（成り立たなければ §3.2・§3.6 の作りを PM と決め直す）。batch の各 `INSERT`・`UPDATE` に変更履歴の行数の上限の条件を付け、数え上げ（`rate_limit`。§3.6）を同じ batch の最後に入れる。
- **「あれば保存」の 1 回の SQL**: 釣果の投稿と通報は、対象が「あって、非表示でない」ときだけ行を作る `INSERT ... SELECT ... WHERE ...` の 1 回の SQL で行う（読んでから書く 2 回にしない。間に非表示にされても、非表示の対象に行が増えない）。作った行数（`meta.changes`）が 0 なら 400 `invalid_input`。Drizzle の `insert().select()`（drizzle-orm 0.45.4 の型定義にあることを 2026-12-28 に別の作業ディレクトリの `node_modules` で確かめた）か、値を分けて渡す `sql` の書き方で書く（SQL を文字でつながない。基本設計 §7.2）。`insert().select()` では、選ぶ項目を表の列と同じ順番で並べ、`sql` で渡す値には `.as("列の名前")` の別名を付ける（付けないと型の確かめで失敗する。PR-F4 で確かめた。§11 の 29）。
- **batch の書き方（PR-F3 で確かめた。C-F14）**: drizzle-orm 0.45.4 の `db.batch([...])` は、`db.run(sql\`...\`)` の値つきの文を並べると、batch を作るところで失敗する（`SQLiteRaw` に `stmt` がない）。そのため API-031・033 の batch は、各文を `prepareStatement`（#65）で D1 の文にして、D1 の `batch`（`env.DB.batch`）に直接並べる。各文の結果の `meta.changes` は D1 の結果から読む。条件つきの `INSERT ... SELECT` と数え上げは値を分けて渡す `sql` の書き方、`UPDATE` は Drizzle の `update()` で書く（どちらも SQL を文字でつながない）。
- **応答に入れないもの**: メールアドレス、利用者の ID（`user_id`・`created_by`・`changed_by`・`reporter_id` などの値）。名前は表示名だけを入れる（FR-004）。自分の投稿かは、サーバーで比べた結果の `isMine` だけを返す。

### 2.6 無料枠の見積り（基本設計 §7.5 の見直し）

前提は基本設計 §7.5 と同じ（メンバー 3 名、1 人 1 日 100 回の操作、アプリを開く 30 回、釣り場 300 件）。FR-040（回数の制限）は後に回したので、`rate_limit` の読み書きは変更履歴の行数の上限（U-12。§3.6）の分だけになる。

**D1 の書き込み行数（上限 10 万行/日）**。索引の更新も 1 行と数える。主キーが文字のテーブルは、主キーの自動の索引（§2.2）も 1 行と数える。`rate_limit` は、その日の最初の行を作るとき 2 行（本体 + 主キーの索引）、2 回目からは 1 行（`count` は索引にない）だが、安全側でいつも 2 行と数える。

| 操作 | 1 回あたり | 内訳 | 通常（1 人 1 日の回数 → 行） | 多め（基本設計の回数の上限の回数 → 行。今は変更履歴の行数の上限だけが効き、ほかは制限なし） |
|---|---|---|---|---|
| 釣果の投稿（API-021） | 5 | 本体 1 + 主キーの索引 1 + 索引 3 | 5 回 → 25 | 30 回 → 150 |
| 釣果の削除（API-023） | 5 | 本体 1 + 主キーの索引 1 + 索引 3 | 1 回 → 5 | 30 回 → 150 |
| 釣り場の登録（API-031） | 7 | 釣り場 2（本体 + 主キーの索引）+ 履歴 3（本体 + 主キーの索引 + 索引）+ 回数 2 | 1 回 → 7 | 10 回 → 70 |
| 釣り場の情報の更新（API-033。12 項目すべて変えた場合） | 39 | 釣り場 1（更新する列は索引にない）+ 履歴 12 × 3 + 回数 2 | 5 回 → 195 | 20 回 → 780（変更履歴の行数の上限 250 行から登録の 10 行を引いた 240 行 ÷ 12 = 20 回） |
| 通報（API-050） | 3 | 本体 1 + 主キーの索引 1 + 索引 1 | 1 回 → 3 | 20 回 → 60 |
| 非表示・解除（API-062・063。運営者だけ） | 1 | 本体 1（`hidden_at` は索引にない） | 0 回 | 10 回 → 10 |
| ログインとセッションの延長（auth.md） | 10 | | 1 回 → 10 | 1 回 → 10 |
| 1 人の合計 | | | 245 | 1,230 |
| 3 名の合計 | | | **735 行/日（0.7%）** | **3,690 行/日（3.7%）** |
| 安全側（通常の 10 倍） | | | 7,350 行/日（7.4%） | ― |

- 変更履歴の行数の上限（250 行）のほかは回数の制限がないので、「多め」の列は上限ではない。画面の不具合（同じ要求を繰り返し送るなど）で増えることはありうる。3 名の限定公開で、使用量の監視（ADR-0008）で気づける範囲として受け入れる（CR-005 の判断）。画面は、保存のボタンを押したら終わるまで押せなくする（二重送信を作らない。§4.7.2）。

**D1 の読み取り行数（上限 500 万行/日）**。認証の 2 行（auth.md）を含む。結合した表の行も 1 行と数える。

| 操作（3 名の 1 日の合計） | 回数 | 1 回あたり | 行数 |
|---|---|---|---|
| タイムライン（釣果 21 + 釣り場 21 + 利用者 21 + 認証 2） | 120 | 65 | 7,800 |
| 地図（釣り場 300 + 認証 2） | 60 | 302 | 18,120 |
| 釣り場の詳細（詳細 1 + 利用者 3 + 認証 2 = 6、釣果 65、変更履歴（51 + 利用者 51 + 釣り場 1 + 認証 2）= 105） | 90 | 176 | 15,840 |
| 書き込み（いちばん多い API-033: 認証 2 + 今の行 1 + batch の中の条件の確かめ 26（履歴 12 と更新 1 の 13 の文で、それぞれ釣り場 1 + 今日の回数 1）+ 回数の数え上げ 2（条件の確かめ 1・今の行 1）+ batch が 0 行のときの今日の回数 1） | 30 | 32 | 960 |
| `/api/me`（認証 2） | 90 | 2 | 180 |
| 運営者の一覧（通報 21 + 釣果 21 + 釣り場 21 + 利用者 21 + 認証 2） | 5 | 86 | 430 |
| 合計 | | | 43,330 ≒ **4.3 万行/日（0.87%）** |
| 安全側（10 倍） | | | 43.3 万行/日（**8.7%**） |

- 非表示の釣果が多いと、タイムラインは飛ばした行の分も読む。限定公開では非表示は少ない見込み。

**Workers のリクエスト（上限 10 万/日）**: 基本設計 §7.5 の 1,500/日（1.5%）と同じ（地図のタイルは OpenFreeMap に直接行き、Worker を通らない）。釣り場の詳細は API を 3 本呼ぶが、1 人 100 回の操作の見積りの内側。

**D1 の容量（上限 500MB）**: 基本設計 §7.5 の通常（1 年で約 112MB・22.5%）と同じ。変更履歴の行数の上限（U-12 = 250 行/人/日）は本書で作る（F3。§3.6）ので、基本設計 §7.5 の最悪の見積り（3 名が毎日上限まで使って、変更履歴は 1 年で 273,750 行・約 137MB、全体で約 219MB・44%）の前提がそのまま成り立つ。取り込み（FR-027）は後に回したので、変更履歴の行は登録と情報の更新だけで作られる。`rate_limit` は 1 人 1 日 1 行で、1 年で約 1,100 行（1MB 未満）。

**1 リクエストあたりの制限**:

| 項目 | 上限 | 本書の見積り | 割合 |
|---|---|---|---|
| CPU 時間 | 10ms | いちばん重いのは API-030（釣り場 300 件の JSON、約 30KB）と API-033（URL の読み取り 2 回、`Intl.Segmenter` で 600 文字ほど、比べる 12 項目）。どちらも数十〜数百マイクロ秒の処理の見込み。API-033 の batch は 14 の文に同じ上限の条件（§3.6）を付けるので、Worker で組み立てる SQL と渡す値が増える（1 つの文に値が 3 つ増え、14 の文で 42 個）が、文字をつなぐ・値を並べるだけで数十マイクロ秒の見込み。条件の確かめは D1 の中で行い、Worker はその間は待つだけなので、Worker の CPU 時間には入らない。正規表現は文字の種類を見るだけのもの（戻りの多い書き方をしない）。**実測は、最初のステージングへのデプロイのあと**（FND-008。auth.md §9 の注と同じ日程） | ― |
| D1 への問い合わせ | 設計の上限 30 回（基本設計 §4.2） | いちばん多い API-033 で、認証 2 + 今の行 1 + batch の中の 14（履歴 12 + 更新 1 + 回数の数え上げ 1）+ batch の更新が 0 行のときだけ今日の回数 1（429 か 409 かを決める。§3.6）= 最大 18 回。batch の前には今日の回数を読まない。404 と 409 の区別は、batch の前の「今の行」の読み込みで決まる（ないなら 404、batch の更新が 0 行なら 409。§3.2）ので、釣り場の読み直しはしない。API-031 は、認証 2 + batch の中の 3 = 5 回（0 行なら 429 で、読み直さない） | 60% |
| 本文の大きさ | §2.4 | ― | ― |

## 3. 処理フロー

### 3.1 釣り場の登録（SCR-05 → SCR-08 → API-031）

```mermaid
sequenceDiagram
  actor U as メンバー
  participant M as 地図（SCR-05）
  participant N as 登録（SCR-08）
  participant A as API-031
  participant D as D1
  U->>M: 地図を長押し（パソコンはクリック）
  M-->>U: 「この場所に釣り場を登録しますか？」と緯度・経度
  U->>M: 「ここに登録する」
  M->>N: /spots/new?lat=10.3157&lng=123.8854
  U->>N: 名前を入力して「登録する」
  N->>N: validateCreateSpot（shared）。だめなら理由を出して送らない
  N->>A: POST /api/spots {name, lat, lng}
  A->>A: ①〜④（auth.md §3.2）、本文の大きさ（1KB）、validateCreateSpot（同じ規則）
  A->>D: batch: INSERT spot（条件: 今日の数 + 1 ≤ 250）、INSERT spot_change（field = created。条件: この spot がある）、rate_limit に 1 を足す（同じ条件）
  alt INSERT spot が 0 行（今日の数 + 1 が 250 を超える。U-12。§3.6）
    A-->>N: 429 rate_limited（何も保存しない）
  else
    A-->>N: 201 {status:"ok", id}
  end
  N->>N: /spots/:id に移る（replace）
```

- 緯度・経度は、地図で選んだ値を小数 6 桁に丸めて URL に入れる（画面）。サーバーも、受け取った値を同じ規則で確かめてから丸める（§4.2.2）。
- 同じ場所・同じ名前の釣り場があっても止めない（要件にない。取り込み（FR-027）の「近い釣り場」の判定は後の PR）。

### 3.2 釣り場の情報の更新と変更履歴（SCR-09 → API-033）

```mermaid
sequenceDiagram
  actor U as メンバー
  participant E as 編集（SCR-09）
  participant A as API-033
  participant D as D1
  E->>A: GET /api/spots/:id（API-032）
  A-->>E: 今の値と version（= updated_at）
  U->>E: 値・情報源・確認日・備考を入力して「保存する」
  E->>E: validateUpdateSpot（shared）。だめなら項目ごとに理由
  E->>A: PATCH /api/spots/:id {version, fee, fishing, note}
  A->>A: ①〜④、本文の大きさ（16KB）、validateUpdateSpot
  A->>D: SELECT spot（表示中のもの。運営者は非表示も）
  alt ない（運営者以外には非表示も）
    A-->>E: 404 not_found
  else 変わった項目が 0
    A-->>E: 200 {changed:0, version}（書き込まない）
  else 変わった項目が n 個
    A->>D: batch: INSERT spot_change × n（条件: updated_at = version かつ 今日の数 + n ≤ 250）、UPDATE spot（同じ条件）、rate_limit に n を足す（条件: 1 行目の履歴ができた）
    alt UPDATE が 1 行
      A-->>E: 200 {changed:n, version:新しい updated_at}
    else UPDATE が 0 行（履歴も 0 行、回数も足していない）
      A->>D: SELECT rate_limit（自分・spot_change_rows・今日）
      alt 今日の数 + n が 250 を超える（U-12。§3.6）
        A-->>E: 429 rate_limited
      else ほかの人が先に保存した・batch の直前に非表示にされた
        A-->>E: 409 conflict
      end
    end
  end
  E->>E: /spots/:id に移る
```

- **同時の編集**: batch の中は 1 つのトランザクションで、ほかの要求が間に入らない（要確認 C-F05）。履歴の `INSERT` と `spot` の `UPDATE` は、どちらも「`id = :id AND updated_at = :version AND hidden_at IS NULL`（運営者は `hidden_at` の条件なし）**かつ 今日の数 + n ≤ 250**（§3.6）」が成り立つときだけ行を作る・変える（履歴は `INSERT ... SELECT ... FROM spot WHERE ...`）。**履歴の `INSERT` を先に、`UPDATE` を最後に** 並べる（`UPDATE` で `updated_at` が変わると、そのあとの条件が成り立たなくなるため）。`UPDATE` の行数が 0 なら、履歴も 0 行で、回数も足していない。そのときだけ今日の数を 1 回読み、上限を超えるなら 429、超えないなら 409 を返す（§3.6）。
- 新しい `updated_at` は `max(今の時刻, version + 1)`（同じミリ秒に 2 回保存しても、必ず増える）。この保存の履歴の行の `changed_at` も同じ値にする（PR-F3 の実装で決めた。応答の `version` と履歴の時刻がそろう）。
- 404 と 409 の区別は、batch の前の「今の行」の読み込み（SELECT）で決まる。読み直しはしない（§2.6）。
  - 画面が `version` を読んだあと、API-033 の要求が届く前に非表示にされた場合: API の SELECT で行がなく、**404**（運営者以外）。
  - API の SELECT のあと、batch の直前に非表示にされた場合: 条件の `hidden_at IS NULL` で書き込まれず、**409**（履歴も 0 行、回数も足さない）。画面は 409 で「読み込み直す」を出し、読み直すと 404 になる。この場合は UT-FT-032 で、batch の直前に非表示にする D1 の偽物（`beforeBatchDb`）を使って確かめる。
- **変わった項目の決め方**（`diffSpotInfo`）: 確かめたあとの新しい値（空は NULL、文字は `trim` 後、URL は正規化した形）と、今の行の値を、項目ごとに `===` で比べる。順番は `SPOT_CHANGE_FIELDS` の順（料金の 6 項目 → 釣りの可否の 6 項目）。`fee_updated_by` は料金の 6 項目のどれかが変わったときだけ、`fishing_updated_by` は釣りの可否の 6 項目のどれかが変わったときだけ、自分にする。
- 値を「未確認」に戻すと、その組のメモ・情報源・補足・URL・確認日も空になり、それぞれ履歴の行になる（変わった項目ごとに 1 行。FR-024）。
- 変更の備考は、変わった項目の行すべての `note` に入れる。変わった項目が 0 のときは保存しない。

### 3.3 釣果の投稿とタイムライン（SCR-06 → API-021、SCR-04 → API-020）

1. SCR-06 を開くと、API-030 で釣り場の一覧を読み、名前の順の選択肢にする（`?spotId=` があれば、その釣り場を選んだ状態にする。一覧になければ選ばない）。釣った日の初めの値は、フィリピン時間の今日（`manilaToday`）。
2. 「投稿する」→ `validateCreateCatch`（shared）→ `POST /api/catches`。サーバーは同じ規則で確かめ、釣り場が「あって、非表示でない」ときだけ行を作る（§2.5 の 1 回の SQL）。
3. 201 なら `/` に移る（`replace`）。タイムラインは開くたびに 1 ページ目から読むので、投稿がすぐ一番上に出る（FR-010 の受入基準）。
4. SCR-04 は `GET /api/catches` で 20 件を読む。`nextCursor` があれば、一覧の下に「もっと見る」を出し、画面の下に来たら自動で読む（`IntersectionObserver`）。読み終えた続きは下に足す（FR-013）。

### 3.4 自分の投稿の削除（SCR-04・SCR-07 → API-023）

1. 自分の投稿（`isMine: true`）にだけ「削除」を出す。押すと `confirmAction`（「この投稿を削除しますか？元に戻せません。」）。キャンセルなら何もしない。
2. `DELETE /api/catches/:id`（本文なし、`Content-Type: application/json`。auth.md §4.1）。
3. 200 なら一覧からその 1 件を除き、「削除しました」を出す。404 なら一覧から除き、「見つかりません」を出す（すでに消された・非表示にされた）。403 なら「この操作はできません」を出す（画面は自分の投稿にしかボタンを出さないので、通常は起きない）。
4. サーバーは `DELETE FROM catch_post WHERE id = :id AND user_id = :me`（運営者以外は `AND hidden_at IS NULL` と、釣り場が表示中であることも条件にする）。0 行なら、同じ見え方の条件で行を読み直し、なければ 404、あれば（他人の投稿）403。
5. その釣果への通報の行は残す（基本設計 §5.2。運営者の一覧では「削除済み」）。

### 3.5 通報と非表示（SCR-10 → API-050、SCR-14 → API-060・062・063）

```mermaid
sequenceDiagram
  actor M as メンバー
  actor O as 運営者
  participant S as 画面
  participant A as API
  participant D as D1
  M->>S: 他人の釣果・釣り場の「通報」
  S-->>M: SCR-10（理由 6 つ、メモ）
  M->>S: 理由を選んで「通報する」
  S->>A: POST /api/reports {targetType, targetId, reason, memo}
  A->>D: INSERT report SELECT ... WHERE 対象が表示中（1 回の SQL）
  A-->>S: 201（対象がなければ 400）
  O->>S: SCR-14 通報の一覧
  S->>A: GET /api/admin/reports（⑤ 運営者だけ）
  A-->>S: 通報（通報したメンバーの表示名、対象の中身と状態）
  O->>S: 「非表示にする」
  S->>A: PATCH /api/admin/catches/:id/visibility {hidden:true}
  A->>D: UPDATE catch_post SET hidden_at, hidden_by
  A-->>S: 200
```

- 通報の対象は、表示中の釣果（その釣り場も表示中）か、表示中の釣り場。自分の投稿への通報も止めない（要件にない）。同じ人が同じ対象を何度通報しても止めない（回数の制限は FR-040）。
- 非表示にしても通報の状態（`status`）は変えない（FR-031）。

### 3.6 変更履歴の行数の上限（U-12。`worker/lib/rate-limit.ts`。PR-F3）

基本設計 §7.5・U-12 = A（指示者の決定）のとおり、1 人がフィリピン時間の 1 日に作る `spot_change` の行の合計を **250 行まで** にする。PM の判断（2026-12-28）で、FR-040 の回数の上限とは分けて、本書で作る（§10.2 P-F02）。

| 項目 | きまり |
|---|---|
| 数えるもの | 釣り場の登録（API-031）の 1 行と、情報の更新（API-033）で変わった項目の行（n 行）。取り込み（FR-027）は後に回したので、まだない。変わった項目が 0 の保存（`changed: 0`）は書き込まないので数えない |
| 数える場所 | `rate_limit` の 1 行（`user_id` = 自分、`action = 'spot_change_rows'`、`day` = `manilaToday(new Date())`）の `count` |
| 超えるかの判定 | **batch の中で、各 `INSERT`・`UPDATE` の条件として** 判定する（batch の前には読まない）。上限の条件 `withinLimitSql(me, day, n)` は `COALESCE((SELECT count FROM rate_limit WHERE user_id = ? AND action = 'spot_change_rows' AND day = ?), 0) + ? <= 250`（値は分けて渡す。基本設計 §7.2）。ちょうど 250 になる保存は通る |
| batch の形 | API-033（変わった項目が n 個）: ① 履歴の `INSERT ... SELECT ... FROM spot WHERE <釣り場の条件（§3.2）> AND <上限の条件>` × n → ② `UPDATE spot ... WHERE <釣り場の条件> AND <上限の条件>` → ③ 数え上げ（下の「足し方」。条件は「この保存の 1 行目の履歴ができた」）。API-031: ① `INSERT INTO spot ... SELECT ... WHERE <上限の条件（n = 1）>` → ② 履歴の `INSERT ... SELECT ... WHERE EXISTS (SELECT 1 FROM spot WHERE id = :新しい釣り場の id)` → ③ 数え上げ（条件は同じ `EXISTS`）。どの文も `SELECT` に `WHERE` があるので、SQLite の `INSERT ... SELECT ... ON CONFLICT` の書き方の決まり（`SELECT` に `WHERE` が要る）にも合う（C-F14） |
| 全部か何もないか | `rate_limit` は batch の **最後** の文でだけ変わるので、①② のどの文から見ても今日の数は同じ値で、上限の条件の結果はそろう。釣り場の条件も ② の `UPDATE` まで変わらない（§3.2）。そのため、batch は「すべての文が行を作る・変える」か「どの文も何もしない」かのどちらかになる（C-F05 の前提のもと） |
| 足し方 | batch の **最後** に、`INSERT INTO rate_limit (user_id, action, day, count) SELECT ?, 'spot_change_rows', ?, ? WHERE <条件> ON CONFLICT (user_id, action, day) DO UPDATE SET count = count + excluded.count` を入れる（値は分けて渡す。基本設計 §7.2）。`<条件>` は、API-031 では「この保存の釣り場ができた」（`EXISTS (SELECT 1 FROM spot WHERE id = :新しい釣り場の id)`）、API-033 では「この保存の 1 行目の履歴ができた」（`EXISTS (SELECT 1 FROM spot_change WHERE id = :1 行目の履歴の id)`）。id はこの要求で作った UUID なので、ほかの人の保存と取り違えない。そのため、429・409 で何も書かれなかった保存は数えない |
| 超えたとき | batch の結果で決める。API-031 は ① の行数（`meta.changes`）が 0 なら 429 `rate_limited`（ほかに 0 行になる理由がないので読み直さない）。API-033 は ② の `UPDATE` の行数が 0 のときだけ、`readSpotChangeCount` で今日の数を 1 回読み、`exceedsLimit(count, n, 250)`（`count + n > 250` なら true）なら 429 `rate_limited`、そうでなければ 409 `conflict`（§3.2）。どちらも、基本設計 §4.2・§7.5 の「上限を超える保存は、その保存の全体を保存しない」のとおり、`spot`・`spot_change`・`rate_limit` のどれも書かれていない。画面は文言 `errorRateLimited` を出し、入力を残す（§4.7.2） |
| 429 と 409 が重なるとき | 上限を超え、かつ `version` も古いときは 429（上限が先）。batch のあとに読む今日の数は、batch の中で見た数以上になる（同じ日の数は増えるだけ）ので、batch の中で上限を超えていれば必ず 429 になる。batch の中では超えていなかったが、読むまでの間にほかの保存で超えたときも 429 になるが、どちらの場合も何も保存されておらず、同じ日にもう一度送っても 429 なので、利用者への案内として誤りにならない |
| 全部が戻る | 数え上げは同じ batch の中なので、batch のどこかが失敗すれば、数え上げも戻る（C-F05。UT-FT-036） |
| 日の区切り | フィリピン時間の 0 時で新しい行になる（前の日の数は見ない）。古い日の行は消さない（§2.2） |
| 運営者 | 運営者も同じ上限（基本設計 §7.5 に例外がない） |

- **同時の保存**: 同じ人が k 本の保存をほぼ同時に送っても、上限を超えない。D1 の batch は 1 つのトランザクションとして 1 本ずつ順に動き、文の間にほかの要求が入らない（C-F05）。先に動いた batch が最後の文で今日の数を足して確定すると、あとの batch の上限の条件はその数で判定されるので、超える保存の batch はどの文も何もせず（0 行）、429 になる。版 0.2 の「batch の前に読んで判定する」形では、k 本の保存がどれも古い数で「超えない」と判定され、(k − 1) × 12 行まで超えうるため替えた（§11 の 16。P-F02）。UT-FT-019 で確かめる。画面も保存のボタンを送っている間は押せなくする（§4.7.2）。
- 問い合わせの回数: batch の中の数え上げ 1 回（上限の条件は各文の中なので、問い合わせの回数は増えない）と、API-033 の `UPDATE` が 0 行のときだけ今日の数の読み込み 1 回（§2.6）。
- FR-040 を足すときは、`action` に操作ごとの値（`catch_post` など）を足し、同じ仕組み（書き込みの文に上限の条件を付ける → batch の最後で足す → 0 行なら読んで理由を決める）を使う。

## 4. 入出力仕様・バリデーション

### 4.1 共通のきまり

| 項目 | きまり |
|---|---|
| 成功の形 | `{ "status": "ok", ... }`。作ったときは 201、それ以外は 200 |
| エラーの形 | `{ "status": "error", "code": "<code>" }`（基本設計 §4.2、auth.md §4.5） |
| 日時 | 応答の日時は UNIX 時刻のミリ秒の数値（`createdAt` など）。画面はフィリピン時間で `YYYY-MM-DD HH:mm` の形で出す（`formatManilaDateTime`。基本設計 §3.3） |
| ID | `crypto.randomUUID()` の小文字の UUID。`isUuid` は `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` |
| 続きの印（`cursor`） | `"<created_at の数値>_<id>"`（変更履歴は `changed_at`）。読み取りは `^(\d{1,15})_(UUID の形)$`。画面は中身を読まず、受け取った値をそのまま返す。形が違えば 400 `invalid_input` |
| ページの大きさ | 釣果 20 件、変更履歴 50 件、通報 20 件。次のページがあるかを知るため 1 件多く読む（基本設計 §7.1）。`nextCursor` は最後のページで `null` |
| 並び | 新しい順。同じ時刻は `id` の大きい順。続きは「(時刻, id) が、前のページの最後の (時刻, id) より小さい」もの（SQLite の行の値の比べ方 `(created_at, id) < (?, ?)`。索引が使われることを UT-FT-007 で確かめる。要確認 C-F06） |
| 知らないクエリ・本文の項目 | 無視する |
| 表示名 | 応答の名前（`authorName`・`updatedByName` など）は表示名。その人が退会して行がないとき（FR-006 の後）は `null`。画面は `null` を「退会したメンバー」と出す（U-02） |

### 4.2 入力の規則（`shared/validation/`。画面とサーバーで同じもの）

#### 4.2.1 自由入力の文字（`validateText`）

基本設計 §4.3 の「見た目の文字数」と「UTF-8 のバイト数は文字数の上限の 3 倍まで」に、表示名（auth.md §4.3）と同じ考え方の「使えない文字」を足す（§10.2 P-F05）。

| 確かめる順番 | 規則 | だめなとき（`reason`） |
|---|---|---|
| 1. 型 | `undefined`・`null` は「空」。文字列でなければ不可 | 必須なら `required`、任意なら空として通す。文字列でも空でもないもの（数値など）は `invalid_type` |
| 2. 改行の正規化 | 複数行の項目だけ: `\r\n`・`\r` を `\n` にする | ― |
| 3. 前後の空白 | `trim()`（全角の空白・前後の改行も取れる） | ― |
| 4. 見た目が空 | 表示名と同じ: 空白（`\p{White_Space}`）と幅のない文字（`\p{Default_Ignorable_Code_Point}`）を除いて空なら「空」 | 必須なら `required`。任意なら空（`value: null`）として通す |
| 5. 使えない文字 | 1 行の項目: 制御文字（`\p{Cc}`。改行・タブを含む）。複数行の項目: `\n` を除く制御文字（タブも不可）。どちらも、文字の向きを変える記号（U+202A〜202E、U+2066〜2069、U+200E・U+200F、U+061C）と、対になっていないサロゲート（`\p{Cs}`）は不可 | `invalid_char` |
| 6. 文字数 | `countGraphemes(value) <= max`（改行も 1 文字） | `too_long` |
| 7. バイト数 | `utf8ByteLength(value) <= max * 3` | `too_many_bytes` |

- 戻り値: `{ ok: true, value: string | null } | { ok: false, reason: "required" | "invalid_type" | "invalid_char" | "too_long" | "too_many_bytes" }`。保存するのは 2・3 のあとの値（判定のために除いた文字は残す）。
- 正規表現は、1 行用 `/[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u` と、複数行用 `/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u` の 2 つ。

| 項目 | 必須 | 最大（文字） | 行 | 対応要件 |
|---|---|---|---|---|
| 釣り場の名前 | 必須 | 50 | 1 行 | FR-020 |
| 料金のメモ | 任意（`paid` のときだけ） | 100 | 1 行 | FR-021 |
| 釣りの可否の内容 | 任意（`conditional`・`banned` のときだけ） | 200 | 複数行 | FR-022 |
| 情報源の補足 | 任意（値が `unknown` 以外のときだけ） | 50 | 1 行 | FR-023 |
| 変更の備考 | 任意 | 100 | 1 行 | FR-024 |
| 魚の種類・大きさ | 任意 | 50 | 1 行 | FR-010 |
| 釣果の本文 | 任意 | 500 | 複数行 | FR-010 |
| 通報のメモ | 任意 | 200 | 複数行 | FR-030 |

#### 4.2.2 釣り場の登録（`validateCreateSpot`。API-031）

要求: `{ "name": "Moalboal の桟橋", "lat": 9.9426, "lng": 123.3962 }`

| 項目 | 規則 | だめなとき |
|---|---|---|
| 本文 | JSON のオブジェクト | 400 `invalid_input` |
| `name` | §4.2.1（必須、50 文字、1 行） | 400 |
| `lat` | JSON の数値で有限（`Number.isFinite`。文字の `"10.3"` は不可）、−90 以上 90 以下（丸める前の値で判定） | 400（理由 `invalid_lat`） |
| `lng` | 同上で −180 以上 180 以下 | 400（理由 `invalid_lng`） |

- `roundCoordinate(v)`: `Math.round(v * 1e6) / 1e6`。結果が `-0` なら `0` にする。
- セブ島の外の位置も止めない（要件にない。地図はセブ島を中心に開くだけ）。

#### 4.2.3 釣り場の情報の更新（`validateUpdateSpot`・`validateSpotInfo`。API-033）

要求（`UpdateSpotRequest`）:

```json
{
  "version": 1767000000000,
  "fee": { "status": "paid", "note": "1 人 100 PHP", "source": "sign", "sourceNote": null, "sourceUrl": null, "checkedOn": "2026-12-28" },
  "fishing": { "status": "banned", "note": "海洋保護区", "source": "sns", "sourceNote": "Facebook", "sourceUrl": "https://www.facebook.com/...", "checkedOn": "2026-12-20" },
  "note": "現地の看板で確認"
}
```

| 項目 | 規則 | だめなとき（項目ごとの理由） |
|---|---|---|
| `version` | 0 以上の整数（`Number.isSafeInteger`）で、`MAX_SPOT_VERSION`（8.64e15 − 1）以下。`Date` が表せる最大の時刻は 8.64e15 ms で、新しい `updated_at` は `max(今の時刻, version + 1)`（§3.2）なので、`version + 1` もその範囲に収める（範囲の外だと `new Date` が不正になり、D1 に `NaN` が渡る） | `invalid_version`（サーバーは 400 `invalid_input`） |
| `fee`・`fishing` | どちらも必須のオブジェクト（画面は 2 つの組を必ず両方送る。一部だけの更新はしない） | `required` |
| `status` | 料金は `free`・`paid`・`unknown`、釣りの可否は `allowed`・`conditional`・`banned`・`unknown` | `invalid_value` |
| `status = unknown` のとき | `note`・`source`・`sourceNote`・`sourceUrl`・`checkedOn` はすべて空（`null`・項目なし・空白だけの文字） | `not_allowed`（FR-023「未確認は情報源なしで保存できる」。値が残ったまま「未確認」にさせない） |
| `note` | 料金は `paid` のときだけ、釣りの可否は `conditional`・`banned` のときだけ入れられる（§4.2.1）。それ以外で値があれば不可 | `not_allowed`、または §4.2.1 の理由 |
| `source` | `status` が `unknown` 以外なら必須で、`sign`・`government`・`word_of_mouth`・`sns`・`other` のどれか | `required`・`invalid_value`（FR-023） |
| `sourceNote` | 任意（§4.2.1） | §4.2.1 の理由 |
| `sourceUrl` | `source = sns` なら必須で、`normalizeSnsUrl`（§4.3）を通ること。`sns` 以外で値があれば不可 | `required`・`invalid_url`・`not_allowed`（FR-023・Q-020） |
| `checkedOn` | `status` が `unknown` 以外なら必須。`isIsoDate`（`YYYY-MM-DD` で、実在する日。年は 1900 以上）で、フィリピン時間の今日（サーバーの時刻）以前 | `required`・`invalid_date`・`future_date` |
| `note`（変更の備考） | 任意（§4.2.1、100 文字、1 行） | §4.2.1 の理由 |

- 戻り値: `{ ok: true, value: { version, fee, fishing, note } }`（空は `null`、URL は正規化した形）か、`{ ok: false, errors: { "fee.source": "required", ... } }`（項目の名前ごとの理由）。画面は理由を項目の下に出す。サーバーは理由を応答に入れず 400 `invalid_input` だけを返す（auth.md §4.3 と同じ）。
- `today`（フィリピン時間の今日）は引数で受ける（UT で境目の日を作るため）。サーバーは `manilaToday(new Date())`、画面も同じ関数を使う（端末の時計がずれていると、画面とサーバーの判定が 1 日違うことがある。サーバーの判定が正しい）。
- `manilaToday(now)`: `new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)`（フィリピンは夏時間がないので、8 時間を足すだけでよい）。
- `isIsoDate(value)`: 文字列で `^\d{4}-\d{2}-\d{2}$`、年が 1900 以上、`Date.UTC(年, 月 − 1, 日)` から作った日付が同じ年・月・日になる（2026-02-29 や 2026-13-01 は不可）。

#### 4.2.4 釣果の投稿（`validateCreateCatch`。API-021）

要求（`CreateCatchRequest`）:

```json
{ "spotId": "…UUID…", "caughtOn": "2026-12-28", "species": "アジ", "sizeText": "25cm", "count": 3, "body": "朝まずめに釣れた" }
```

| 項目 | 規則 | だめなとき |
|---|---|---|
| `spotId` | 必須。`isUuid`。さらにサーバーで「あって、非表示でない釣り場」（§2.5 の 1 回の SQL） | 400（理由 `required`・`invalid_value`。画面には `errorInvalidInput`。§4.7.2・§5） |
| `caughtOn` | 必須。`isIsoDate` で、フィリピン時間の今日以前 | 400（`required`・`invalid_date`・`future_date`） |
| `species`・`sizeText` | 任意（§4.2.1、50 文字、1 行） | 400 |
| `count` | 任意（`null`・項目なしは空）。JSON の数値の整数（`Number.isInteger`）で 1〜999 | 400（`invalid_count`） |
| `body` | 任意（§4.2.1、500 文字、複数行） | 400（FR-010「500 字超は投稿できず、理由が表示される」） |

#### 4.2.5 通報（`validateCreateReport`。API-050）

要求（`CreateReportRequest`）: `{ "targetType": "catch", "targetId": "…UUID…", "reason": "illegal", "memo": "保護区の中です" }`

| 項目 | 規則 | だめなとき |
|---|---|---|
| `targetType` | `catch`・`spot` | 400 |
| `targetId` | `isUuid`。サーバーで「あって、表示中」（釣果ならその釣り場も表示中） | 400（画面には「通報できませんでした（対象が見つかりません）」） |
| `reason` | `illegal`（違法の疑い）・`wrong_fee`（料金の誤り）・`danger`（危険）・`abuse`（誹謗中傷）・`spam`（スパム）・`other`（その他） | 400 |
| `memo` | 任意（§4.2.1、200 文字、複数行） | 400 |

#### 4.2.6 非表示と解除（API-062・063）

要求（`VisibilityRequest`）: `{ "hidden": true }`。`hidden` は真偽値だけ（`"true"`・`1` は不可）→ ほかは 400 `invalid_input`。

### 4.3 SNS の投稿の URL（`normalizeSnsUrl`。基本設計 §4.4 のとおり）

1. 文字列でなければ不可（`invalid_url`）。前後の空白を取る。
2. `URL.canParse` で読めなければ不可。`new URL(value)` で読み直した `href` を以後の判定と保存に使う。
3. `protocol === "https:"` でなければ不可（`http:`・`javascript:`・`data:` など）。
4. `username`・`password`・`port` のどれかが空でなければ不可。
5. `hostname` が `ALLOWED_SNS_HOSTS`（`facebook.com`、`www.facebook.com`、`m.facebook.com`、`web.facebook.com`、`fb.watch`、`instagram.com`、`www.instagram.com`、`tiktok.com`、`www.tiktok.com`、`m.tiktok.com`、`vt.tiktok.com`、`vm.tiktok.com`）のどれかと **完全に一致** しなければ不可（`evil-facebook.com`、`facebook.com.example`、末尾に点の `facebook.com.` は通らない）。
6. `utf8ByteLength(href) > 500` なら不可。
7. 戻り値は `{ ok: true, value: href } | { ok: false, reason: "invalid_url" }`。

- 画面のリンク（SCR-07）は、保存した形の URL を `href` に入れ、`target="_blank"`・`rel="noopener noreferrer"` を付ける。**表示の前にも `normalizeSnsUrl` を通し**、通らない値（DB を直接変えたなど）はリンクにせず文字としてだけ出す（二重の守り。§10.2 P-F10）。
- 変更履歴（SCR-07）では、URL も文字としてだけ出す（リンクにしない）。

### 4.4 釣り場の API（`worker/routes/spots.ts`。PR-F3）

#### API-030 `GET /api/spots`

応答 200（`SpotListResponse`）:

```json
{ "status": "ok", "spots": [ { "id": "…", "name": "Moalboal の桟橋", "lat": 9.9426, "lng": 123.3962, "fishingStatus": "banned", "hidden": false } ] }
```

- 運営者以外: `hidden_at IS NULL` の釣り場だけ。`hidden` は常に `false`。運営者: すべての釣り場、`hidden` は `hidden_at` があるか。
- 並びは決めない（画面が名前の順に並べる）。件数の上限は付けない（§2.6 の 300 件の見積り。増えたら使用量の監視で気づく）。
- 料金・情報源などは入れない（地図と選択肢に要るものだけ）。

#### API-031 `POST /api/spots`

§4.2.2。応答 201 `{ "status": "ok", "id": "…" }`。保存: `spot`（`fee_status`・`fishing_status` = `unknown`、`created_by` = 自分、`created_at` = `updated_at` = 今）と `spot_change`（`field = created`、`new_value` = 名前、`changed_by` = 自分）と、`rate_limit` に 1 を足すこと（§3.6）を batch で（各文に上限の条件。§3.6）。エラー: 400 `invalid_input`（規則）、429 `rate_limited`（今日の変更履歴の行が 250 行に達している。batch の最初の `INSERT` が 0 行。§3.6）。

#### API-032 `GET /api/spots/:id`

応答 200（`SpotDetailResponse`）:

```json
{
  "status": "ok",
  "spot": {
    "id": "…", "name": "…", "lat": 10.3157, "lng": 123.8854,
    "createdByName": "太郎", "createdAt": 1767000000000, "version": 1767000000000, "hidden": false,
    "fee": { "status": "paid", "note": "…", "source": "sign", "sourceNote": null, "sourceUrl": null, "checkedOn": "2026-12-28", "updatedByName": "太郎" },
    "fishing": { "status": "unknown", "note": null, "source": null, "sourceNote": null, "sourceUrl": null, "checkedOn": null, "updatedByName": null }
  }
}
```

- `:id` が UUID の形でない・ない・運営者以外で非表示 → 404 `not_found`。
- 名前は `user` を左結合して表示名を入れる（`created_by`・`fee_updated_by`・`fishing_updated_by` の 3 つ）。
- `version` は `updated_at`（§3.2）。
- 画面の「入力したメンバー」: `status` が `unknown` なら出さない。`unknown` 以外で `updatedByName` が `null` なら「退会したメンバー」。

#### API-033 `PATCH /api/spots/:id`

§4.2.3・§3.2。応答 200（`UpdateSpotResponse`）: `{ "status": "ok", "changed": 4, "version": 1767000000123 }`。変わった項目が 0 のときは `changed: 0` と今の `version`。エラー: 400 `invalid_input`（規則）、404 `not_found`（ない・非表示）、409 `conflict`（ほかの人が先に保存した・batch の直前に非表示にされた。§3.2）、429 `rate_limited`（今日の変更履歴の行に n を足すと 250 行を超える。§3.6）。確かめる順番は、パスの ID の形（404。D1 を読まない。§2.3）→ 規則（400）→ 今の行（404）→ 変わった項目が 0 なら 200 → batch（`version`・非表示・上限の条件つき）→ `UPDATE` が 0 行なら今日の数を読み、上限を超えるなら 429、超えないなら 409（両方に当たるときは 429。§3.6）。

#### API-034 `GET /api/spots/:id/changes?cursor=`

応答 200（`SpotChangesResponse`）:

```json
{ "status": "ok", "changes": [ { "id": "…", "field": "fee_status", "oldValue": "unknown", "newValue": "paid", "note": "看板で確認", "changedByName": "太郎", "changedAt": 1767000000000 } ], "nextCursor": null }
```

- 50 件ずつ、新しい順（`changed_at`・`id` の大きい順）。釣り場が 404 の条件（API-032 と同じ）なら 404。
- 1 回の保存の行は同じ `changed_at` で、`id` は順番を持たない。画面は、同じ `changedAt` の行を `SPOT_CHANGE_FIELDS` の順に並べ直して出す（§10.2 P-F13）。

### 4.5 エラーの `code`

`shared/api.ts` の `ErrorCode` には、`rate_limited` を **1 つだけ** 足す（基本設計 §4.2・§7.5 で決まっている記号。U-12 の上限のため。§3.6）。ほかは auth.md §4.5 の 7 つで足りる。FR-041 の `turnstile_failed` は、その PR で足す。

| code | HTTP | 本書で起きる場面 |
|---|---|---|
| `unauthorized` | 401 | ① ②（ログインなし・許可から外した人）。全 API |
| `onboarding_required` | 403 | ④（同意前）。全 API |
| `forbidden` | 403 | ③ の `Origin` の違い、⑤ 運営者以外の `/api/admin/*`、⑥ 他人の釣果の削除 |
| `invalid_input` | 400・413・415 | 入力の規則（§4.2）、対象の釣り場・釣果がない・非表示（本文の ID）、続きの印の形、本文の大きさ（§2.4）、`Content-Type` |
| `not_found` | 404 | パスの ID の形が違う・ない・運営者以外で非表示、知らないパス |
| `conflict` | 409 | API-033 の同時の編集 |
| `rate_limited` | 429 | API-031・033 で、変更履歴の行数の上限（1 人 1 日 250 行。U-12）を超える保存（§3.6） |
| `internal` | 500 | D1 のエラーなど（`app.onError`） |

### 4.6 釣果・通報・運営者の API

#### 4.6.1 API-020 `GET /api/catches?cursor=&spotId=`（PR-F4）

応答 200（`CatchListResponse`）:

```json
{
  "status": "ok",
  "catches": [
    { "id": "…", "spot": { "id": "…", "name": "Moalboal の桟橋" }, "authorName": "太郎", "caughtOn": "2026-12-28",
      "species": "アジ", "sizeText": "25cm", "count": 3, "body": "…", "createdAt": 1767000000000, "isMine": true, "hidden": false, "spotHidden": false }
  ],
  "nextCursor": "1767000000000_…"
}
```

- 20 件ずつ、`created_at`・`id` の大きい順。`catch_post` を `spot` と内部結合（釣り場の名前と、釣り場の非表示の判定）、`user` と左結合（表示名）。
- 運営者以外: `catch_post.hidden_at IS NULL AND spot.hidden_at IS NULL` のものだけ。`hidden`・`spotHidden` は常に `false`。運営者: すべて。`hidden` は **釣果そのもの** が非表示か（`catch_post.hidden_at` があるか）、`spotHidden` は **釣り場** が非表示か（`spot.hidden_at` があるか）。2 つを分けるのは、運営者の「表示に戻す」（API-062）が釣果そのものの状態だけを変えるため（釣り場だけが非表示の釣果に「表示に戻す」を出しても、押して何も変わらない、ということがないように。§4.7.2）。
- `spotId` があるとき: 先に釣り場を API-032 と同じ条件で確かめ、なければ 404（形が違うときも 404）。あれば、その釣り場の釣果だけ（索引 `catch_post_spot_created_idx`）。
- 確かめる順番: `cursor` の形（違えば 400）→ `spotId` の形（違えば 404）→ 釣り場（なければ 404）。D1 を読まない確かめを先にする。クエリの項目が空の値（`?cursor=`・`?spotId=`）でも、項目があるものとして確かめる（400・404）。画面は空の値を送らない（`src/api.ts` の `withQuery`）。PR-F4 で決めた（§11 の 29）。
- `isMine`: `catch_post.user_id = 自分の id`。`user_id` そのものは入れない。
- 索引を使う問い合わせ: `spotId` なしは `catch_post_created_idx`、ありは `catch_post_spot_created_idx`（UT-FT-007 で `EXPLAIN QUERY PLAN` を確かめる）。

#### 4.6.2 API-021 `POST /api/catches`（PR-F4）

§4.2.4。応答 201 `{ "status": "ok", "id": "…" }`。保存: `INSERT INTO catch_post (...) SELECT :値..., FROM spot WHERE spot.id = :spotId AND spot.hidden_at IS NULL`（運営者でも非表示の釣り場には投稿できない。基本設計 §4.3「非表示でない釣り場」）。作った行が 0 なら 400。`created_at` = `updated_at` = 今。

#### 4.6.3 API-023 `DELETE /api/catches/:id`（PR-F4）

§3.4。応答 200 `{ "status": "ok" }`。エラー: 404（形が違う・ない・運営者以外には非表示）、403 `forbidden`（他人の投稿。運営者が他人の投稿を消そうとしたときも）。本文は読まない（本文があっても 1KB の上限の内側なら無視する）。

#### 4.6.4 API-050 `POST /api/reports`（PR-F5）

§4.2.5。応答 201 `{ "status": "ok" }`（通報の ID は返さない。画面で使わないため）。保存: 対象が釣果なら `INSERT INTO report (...) SELECT :id, 'catch', c.id, c.spot_id, ... FROM catch_post c JOIN spot s ON s.id = c.spot_id WHERE c.id = :targetId AND c.hidden_at IS NULL AND s.hidden_at IS NULL`、釣り場なら `FROM spot WHERE id = :targetId AND hidden_at IS NULL`。0 行なら 400。`status = open`、`reporter_id` = 自分。

#### 4.6.5 API-060 `GET /api/admin/reports?cursor=`（PR-F5。運営者だけ）

応答 200（`AdminReportsResponse`）:

```json
{
  "status": "ok",
  "reports": [
    { "id": "…", "targetType": "catch", "targetId": "…", "targetState": "visible", "spotHidden": false,
      "spot": { "id": "…", "name": "…" },
      "catch": { "caughtOn": "2026-12-28", "species": "アジ", "body": "…", "authorName": "次郎" },
      "reason": "illegal", "memo": "…", "status": "open", "reporterName": "太郎", "createdAt": 1767000000000 }
  ],
  "nextCursor": null
}
```

- 20 件ずつ、`created_at`・`id` の大きい順（索引 `report_created_idx`）。`status` での絞り込みは FR-031 の PR で足す（本書の範囲では、すべて `open`）。
- `targetState`: **対象そのもの** の状態。釣果への通報は、釣果の行がなければ `deleted`、釣果そのものが非表示なら `hidden`、ほかは `visible`。釣り場への通報は、非表示なら `hidden`、ほかは `visible`。
- `spotHidden`: 対象の釣り場（釣果への通報は、その釣果の釣り場）が非表示か。釣り場への通報では `targetState` が `hidden` のときと同じ値。釣果への通報で `targetState` が `visible` でも、`spotHidden` が `true` ならメンバーには見えていない（画面は「釣り場が非表示」の印を出す。§4.7.2）。
- `catch` は釣果への通報で、行があるときだけ（ないときは `null`）。運営者が判断するために中身を入れる。
- `reporterName`: 通報したメンバーの表示名（NFR-002 (4)。この API は運営者だけ）。

#### 4.6.6 API-062 `PATCH /api/admin/catches/:id/visibility`・API-063 `PATCH /api/admin/spots/:id/visibility`（PR-F5。運営者だけ）

§4.2.6。応答 200 `{ "status": "ok" }`。

- `hidden: true`: `UPDATE ... SET hidden_at = 今, hidden_by = 自分 WHERE id = :id AND hidden_at IS NULL`。`hidden: false`: `SET hidden_at = NULL, hidden_by = NULL WHERE id = :id AND hidden_at IS NOT NULL`。
- 行数が 0 なら、行があるかを読み直し、あれば 200（すでにその状態。同じ要求を 2 回送っても結果は同じ）、なければ 404。
- 確かめる順番は、本文の規則（400）→ パスの ID の形（404。D1 を読まない）→ 更新（PR-F5 の実装で決めた。API-033 の「規則 → 今の行」と同じ順。§11 の 30）。
- `updated_at` は変えない（§2.2。編集中の `version` を無効にしない。非表示の判定は §3.2 の条件で別に効く）。
- 釣り場を非表示にしても、その釣り場の釣果の `hidden_at` は変えない（表示の判定で、釣り場の非表示も見る。解除すれば元の状態に戻る）。

### 4.7 画面

#### 4.7.1 ルーティング（`src/App.tsx`）

| パス | 画面 | 門番 | PR |
|---|---|---|---|
| `/` | SCR-04 タイムライン（`TimelinePage`。`HomePage` を置き換える） | `RequireAuth` + `RequireOnboarding` | F6 |
| `/catches/new` | SCR-06 釣果の投稿（`?spotId=` で釣り場を選んだ状態）。`?spotId=` が変わったら画面を作り直す（`useLocation().search` を `key` にする。ヘッダーの「釣果を投稿」で移ったとき、前の釣り場と入力を残さない） | 同上 | F6 |
| `/map` | SCR-05 地図（`lazy(() => import("./pages/MapPage"))`、読み込み中は文言 `loading`） | 同上 | F7 |
| `/spots/new` | SCR-08 釣り場の登録（`?lat=&lng=` は位置の欄の初めの値）。`?lat=&lng=` が変わったら画面を作り直す（`useLocation().search` を `key` にする。`/catches/new` と同じ。PR-F8） | 同上 | F8 |
| `/spots/:id` | SCR-07 釣り場の詳細（`:id` を `key` にして、釣り場が変わったら作り直す。PR-F8） | 同上 | F8 |
| `/spots/:id/edit` | SCR-09 釣り場の情報の編集（`:id` を `key` にする。PR-F8） | 同上 | F8 |
| `/admin/reports` | SCR-14 通報の一覧 | 同上 + `RequireAdmin`（#56） | F9 |
| `/terms`・`/privacy` | SCR-12・13（本文。#57・#58） | なし（公開。auth.md §4.6 のまま） | F10 |

- 新しいルートは、門番の下の共通の枠（auth.md §2.1 #30 の `MemberLayout`）の子にする。`RequireOnboarding` は、`MemberLayout` の子に **パスのない枠のルート**（`<Route element={<RequireOnboarding><Outlet /></RequireOnboarding>}>`）を 1 つ作り、その下に `/`（index）・本書のルート・知らないパス（`*`）をまとめて置く（ルートごとに書かない）。`/welcome` はこの枠の外（`MemberLayout` の直下）に残す（同意前の人が来る画面なので）。F6 で、PR-6 で `/`（index）と `*` にそれぞれ付けた `RequireOnboarding` を、この枠にまとめる。
  - **PR-6（auth.md 版 0.13）との関係**: PR-6 は PM の判断で、知らないパス（`*`）に `RequireOnboarding` を付けた（同意前の人は、知らないパスでも SCR-03 に移る）。上の枠は `*` もその下に置くので、動きは同じ（同意前 → `/welcome`、同意済み → 文言 `notFound`）。auth.md の UT-AU-119・124 は変えずに通る。`/welcome` が枠の外なので、`/welcome` → `*` → `/welcome` と移り続けることもない。
  - `/admin/reports` は、この枠の下で `RequireAdmin` を付ける（同意前の人は先に `/welcome` に移る）。運営者でない人には文言 `notFound` だけを出すので、知らないパス（`*`）と同じ見え方になる（運営者の画面があることを区別して見せない。§2.3 の API の扱いと同じ考え方）。
  - 本書のルートの下の知らないパス（`/spots/x/y` など）は `*` に落ちる（同じ枠の下なので、同意前なら `/welcome`）。
- 画面の API のエラーは、どの画面も `useAuth().handleApiError(error)` に渡す（401 → `/login`、`onboarding_required` → `/welcome`。auth.md §4.6）。ほかのエラーは、画面ごとに §4.8 の文言で出す（400 → `errorInvalidInput` か項目の理由、404 → `errorNotFound` か各画面の文言、403 → `errorForbidden`、409 → `errorConflict`、429 → `errorRateLimited`（SCR-08・09 だけで起きる）、そのほか・通信の失敗 → `errorUnknown`）。

#### 4.7.2 画面ごとの表示と操作

| 画面 | 表示 | 操作 |
|---|---|---|
| SCR-15 ヘッダー（F6 で変） | アプリ名、`<nav aria-label>` のメニュー: 「タイムライン」（`/`）・「地図」（`/map`）・「釣果を投稿」（`/catches/new`）、運営者（`/api/me` の `isAdmin`）には「通報の一覧」（`/admin/reports`）。メニューは同意済みのメンバーだけ（同意前は出さない。PR-F6）。「ログアウト」（auth.md §3.5 のまま） | メニューは `react-router` の `Link`（画面を読み直さない） |
| SCR-04 タイムライン | 見出し、釣果の一覧（`CatchCard`）。0 件なら「まだ釣果がありません」と「釣果を投稿」へのリンク（読み込み中・読めなかったときは出さない）。下に `LoadMore`。削除の「削除しました。」「見つかりません。」は、カードが一覧から消えるので、一覧の上の `role="status"` に出し、その枠（`tabIndex=-1`）にフォーカスを移す（押したボタンがカードごと消え、フォーカスが body に落ちないように）。続けて同じ文言になっても読み上げ直すよう、文言は何回目かを `key` にした要素に入れて入れ替える。403・そのほかの失敗はカードの中に `role="alert"` で出す（カードは残る。PR-F6） | `CatchCard`（長い URL などがスマホの幅からはみ出さないよう、カード全体に `overflow-wrap: anywhere`）: 釣り場の名前（`/spots/:id` へのリンク）、投稿者の表示名（`null` は「退会したメンバー」）、釣った日、魚の種類・大きさ・数（空の項目は出さない）、本文（改行をそのまま出す。`white-space: pre-wrap`、文字としてだけ）、投稿の日時。自分の投稿には「削除」（§3.4）。F9 で、他人の投稿に「通報」、運営者に「非表示にする／表示に戻す」（釣果そのものの `hidden` で切り替える）と、`hidden` なら「非表示」、`spotHidden` なら「釣り場が非表示」の印（両方のこともある。釣り場だけが非表示の釣果は「非表示にする」を出し、「釣り場が非表示」の印で、メンバーに見えていないことを示す） |
| `LoadMore` | `hasMore` のときだけ「もっと見る」のボタン。読み込み中は「読み込み中…」でボタンを押せない。失敗したら「読み込めませんでした。」とボタン | ボタン → 次のページ（読めなかったあとは、同じ続きの印で読み直す）。`IntersectionObserver` があれば、ボタンが画面に入ったら自動で押す（読み込み中と、読めなかったときは押さない。失敗を繰り返さないため。PR-F6）。ないときはボタンだけ（UT では両方を通す） |
| SCR-06 釣果の投稿 | 釣り場（選択肢。名前の順。「釣り場を選んでください」が初め）、釣った日（`<input type="date">`、初めの値は今日、`max` は今日）、魚の種類、大きさ、数（`<input type="number" min=1 max=999 step=1>`）、本文（`<textarea>`）、「投稿する」。釣り場が 0 件なら「釣り場がまだありません。地図から釣り場を登録してください。」と地図へのリンクだけ。運営者に返る非表示の釣り場は選択肢に入れない（非表示の釣り場には運営者も投稿できない。§4.6.2。非表示だけなら 0 件と同じ）。API-030 を読んでいる間は `loading`、401・同意前以外で読めなければ `errorUnknown` だけ（PR-F6） | 押したら `validateCreateCatch`。数の欄に読めない値（「1e」など。ブラウザは `value` を空にする）があれば、`validity.badInput` で見分けて「なし」にせず `fieldInvalidCount` を出す。だめなら項目の下に理由（`aria-describedby` でつなぐ）、最初のだめな項目にフォーカス。送っている間はボタンを押せない。201 → `/`（`replace`）。400 → `errorInvalidInput`（釣り場が非表示にされた場合も含む）。入力欄の `maxLength` は使わない（auth.md §4.6 と同じ理由） |
| SCR-05 地図 | 見出し、使い方の文（「ピンを押すと…長押し（パソコンはクリック）すると…」）、`MapCanvas`（高さは画面の 60% ほど）、凡例（4 色の丸と文字）、場所を選んだときの確認（「この場所に釣り場を登録しますか？」、緯度・経度、「ここに登録する」「キャンセル」）、地図が使えないとき「地図を表示できません。釣り場の一覧は下から開けます。」、釣り場の一覧（名前の順。名前と釣りの可否の文字。`/spots/:id` へのリンク。運営者には「非表示」の印） | ピン → `/spots/:id`。場所を選ぶ → 確認の表示（緯度・経度は 6 桁に丸めた値）→「ここに登録する」→ `/spots/new?lat=&lng=`。地図の出典は MapLibre が地図の右下に出す（`attributionControl` を小さく畳まない設定。要確認 C-F01）。拡大・縮小は、指（2 本指のピンチ）・マウスのホイールと、地図の右上の拡大・縮小のボタン（MapLibre の `NavigationControl`、方位のボタンなし。指を 2 本使えない人のため）で行う。移動は 1 本指・マウスのドラッグ（`MapCanvas.tsx` の中の設定だけで、判断の分岐は増えない） |
| SCR-07 釣り場の詳細 | 名前、**注意書き（FR-025。いつも出す）**、料金と釣りの可否の `SpotInfoView`（値の文字。「未確認」もそのまま出す。メモ・内容、情報源と補足、確認日、入力したメンバー。情報源が SNS なら「SNS の情報」の印と「元の投稿を開く（新しいタブ）」のリンク）、「情報を編集」（`/spots/:id/edit`）、「この釣り場の釣果を投稿」（`/catches/new?spotId=`）、「この釣り場の釣果」（API-020 の `spotId`。`CatchCard`、`LoadMore`。0 件なら `timelineEmpty`「まだ釣果がありません。」。削除の文言とフォーカスは SCR-04 と同じく一覧の上の `role="status"`。PR-F8）、「変更履歴」（API-034。項目の名前・変更前 → 変更後（空は「（なし）」、値の一覧は文字に置き換え）・備考・変えたメンバー・日時。`LoadMore`）。F9 で「通報」と運営者の「非表示にする／表示に戻す」（運営者がこの画面で切り替えたら、読み終えたこの釣り場の釣果の「釣り場が非表示」の印もそろえる。PR-F9）。運営者で非表示なら「非表示」の印 | 404 → 「釣り場が見つかりません」と地図へのリンク（釣果と変更履歴は読まない）。SCR-09 から `changed: 0` で移ってきたとき（移るときの `state` の `noChange: true`）は「変更はありません。」を `role="status"` で出す（PR-F8）。出したら履歴の印を消す（再読み込みや戻る操作でまた出さない。§11 の 34 の③） |
| SCR-08 釣り場の登録 | 見出し、位置の `fieldset`（`legend`「位置（緯度・経度）」）: 緯度と経度の入力欄（`type="text"`・`inputMode="decimal"`。初めの値は `?lat=`・`?lng=` の文字のまま。説明 `spotPositionHelp`）、名前の入力、「登録する」。**PR-F8 で変更**: 地図の画面（F7）がまだないので、`lat`・`lng` がない・正しくないときに文言と地図へのリンクだけを出す形をやめ、緯度・経度を入力欄にした（地図なしでも登録できる。F7 は選んだ位置を `?lat=&lng=` で渡すだけでつながる。§11 の 34） | 押したら `validateCreateSpot`（緯度・経度の欄は 10 進の小数の形 `^-?\d+(\.\d+)?$` のときだけ数にし、ほか（空・`abc`・`1e2`・`0x10`・`+1`）は `NaN` にして規則に止めてもらう。理由は `fieldInvalidLat`・`fieldInvalidLng`）。だめなら項目の下に理由、最初のだめな項目（緯度 → 経度 → 名前の順）にフォーカス。201 → `/spots/:id`（`replace`）。429 → `errorRateLimited`（入力を残す）。400 → `errorInvalidInput`。送っている間は押せない |
| SCR-09 釣り場の情報の編集 | 見出しと名前、料金の `fieldset`（`legend`「料金」）: 値のラジオ 3 つ、メモ（`paid` のときだけ押せる）、情報源の選択肢（初めは `sourcePlaceholder`「情報源を選んでください」）、補足、URL（情報源が SNS のときだけ出す。説明「Facebook・Instagram・TikTok の https:// で始まる URL」）、確認日（`max` は今日）。釣りの可否の `fieldset`: 同じ形で値は 4 つ、内容は `conditional`・`banned` のときだけ。変更の備考。「保存する」「キャンセル」 | 初めの値は API-032 の値。値を `unknown` にしたら、その組のほかの欄を空にして押せなくする。`unknown` 以外にしたら、確認日が空なら今日にする（入っている確認日は変えない。PR-F8）。メモ・内容を入れられない値にしたら、メモ・内容を空にする（押せない欄に値を残さない。PR-F8）。情報源を SNS 以外にしたら URL を空にする。押したら `validateUpdateSpot`、だめなら項目ごとの理由。200 → `/spots/:id`（`replace`）。`changed: 0` でも同じ（「変更はありません」は、移るときの `state` に `noChange: true` を付け、移った先の SCR-07 が出す。PR-F8）。409 → `errorConflict` と「読み込み直す」（押すと API-032 を読み直し、入力を捨てる）。404 → 「釣り場が見つかりません」。429 → `errorRateLimited`（入力を残す。§3.6） |
| SCR-10 通報（F9） | ボタンのすぐ下に開く囲み（`role="dialog"`、`aria-labelledby` で見出し「通報する」）。理由のラジオ 6 つ（必須）、メモ（任意）、「通報する」「キャンセル」 | 開いたら最初のラジオにフォーカス。キャンセル・Esc で閉じ、開いたボタンにフォーカスを戻す。送っている間は押せない（「通報する」「キャンセル」に加え「通報」のボタンも押せず、Esc でも閉じない。失敗の文言を見せるため。§11 の 36）。「通報」のボタンには、何を通報するかの説明を `aria-describedby`（画面には出さない要素）で付ける（`reportSpotHelp`・`reportCatchHelp`。SCR-04・07 で釣り場と釣果の「通報」が同じ名前で並ぶため。§11 の 36）。201 → 囲みを閉じ「通報しました。運営者が確認します。」を `role="status"` で出す。400 → 「通報できませんでした（対象が見つかりません）」。**PR-F9 で決めたこと**: 「通報」のボタンは開閉を切り替える（開いている間に押すと閉じる。`aria-expanded`）。押したら `validateCreateReport`（理由がない → `fieldSelectRequired` で最初の理由にフォーカス、メモの規則 → 理由の文言でメモにフォーカス。対象の形が違う（通常は起きない）→ 送らずに `reportTargetGone`）。5xx・通信の失敗 → `errorUnknown`、401・同意前 → `handleApiError`。`role="status"` の枠は最初に開いたときに置き（カードごとに空の枠を置かない）、開き直すと文言と入力を消す |
| SCR-14 通報の一覧（F9） | 見出し、通報の一覧（新しい順）: 通報の日時、理由、メモ、通報したメンバー、対象の種類（釣果・釣り場）と状態（`targetState` の表示中・非表示・削除済み）、釣果への通報で `spotHidden` なら「釣り場が非表示」の印、釣り場の名前（`/spots/:id` へのリンク）、釣果なら釣った日・種類・本文・投稿者。対象が削除済みでなければ「非表示にする／表示に戻す」（`targetState` で切り替える。釣果への通報では釣果そのものの非表示、釣り場への通報では釣り場の非表示）。0 件なら「通報はありません」。`LoadMore` | 非表示の切り替え → API-062・063 → 200 なら、その行の状態を変える（同じ対象のほかの行も。釣り場を切り替えたときは、その釣り場の釣果への通報の行の `spotHidden` も変える）。運営者でなければ（`RequireAdmin`）文言 `notFound` だけで API を呼ばない。**PR-F9 で決めた表示**: 1 行は `article` で、見出しは「対象の種類: 釣り場の名前（リンク）」、その下に状態の文字。メモの見出しは `adminReportMemo`「メモ」（入力欄の「（任意）」を付けない）、釣果の投稿者は `adminCatchAuthor`「投稿したメンバー」（`null` は「退会したメンバー」）。対応状況（`status`。本書の範囲ではすべて「未対応」）は出さない（FR-031 で足す）。「釣り場が非表示」の印は釣果への通報だけに出す（釣り場への通報は状態の「非表示」で分かる）。切り替えた状態は、あとから「もっと見る」で読んだ行にも効かせる |
| SCR-12・13（F10） | 見出し、制定日、§4.9 の各節の見出しと段落。ログイン画面に戻るリンク | なし。API を呼ばない |

- 画面に出す利用者の入力（名前・本文・メモ・URL など）は、すべて React の文字の表示だけで出す（HTML として解釈しない。基本設計 §3.3・§7.2、#31 の lint）。
- 保存のボタンは、送っている間は押せなくし、終わったら戻す（二重送信で行が 2 つにならないように。§2.6）。
- 「通報」（F9）は、表示中の対象にだけ出す。運営者が見ている非表示の釣り場（SCR-07 の `hidden`）と、非表示の釣果・釣り場が非表示の釣果（`CatchCard` の `hidden`・`spotHidden`）には出さない（API-050 が 400 になるため。運営者が切り替えたら、出す・出さないもそろえる。§11 の 36）。
- `VisibilityToggle`（F9）: 運営者だけに出す。押したら確認なしで切り替える（元に戻せる操作のため）。送っている間は押せない。失敗したら状態は元のままで、ボタンの下に `role="alert"` で文言を出す（404 → `errorNotFound`、403 → `errorForbidden`、401・同意前 → `handleApiError`、そのほか・通信の失敗 → `errorUnknown`。PR-F9）。

#### 4.7.3 HTTP ヘッダー（`public/_headers`。PR-F7）

基本設計 §7.2 の案を、本書の範囲（Turnstile なし）で確定する。

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:; child-src blob:; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=()
```

- `https://challenges.cloudflare.com`（Turnstile）は FR-041 の PR で足す。
- `worker-src 'self' blob:`（PR-F7 で `'self'` を足した）: `maplibre-gl` 6.23.1 は Worker を自分のファイルの隣の `maplibre-gl-worker.mjs` から作る。ビルドでは `setWorkerUrl` で同じオリジンの `/assets/maplibre-gl-worker-*.mjs` を渡すので（§2.1 #44 の ①）、モジュールの Worker が `'self'` から作られる。`blob:` は、別のオリジンの Worker を読むときに MapLibre が作る `blob:` の Worker のために残す。
- OpenFreeMap が使うホスト（スタイル・タイル・文字・アイコン）が `tiles.openfreemap.org` だけかは要確認 C-F02。ほかにあれば、ここに足す。
- `style-src 'self'`: MapLibre の CSS（`maplibre-gl/dist/maplibre-gl.css`）はビルドで自分のファイルになる。MapLibre が要素に直接付ける `style` の値（JavaScript からの設定）は CSP で止まらない。
- `public/_headers` は、Cloudflare の静的ファイルの配信で付く（本番・ステージング）。開発サーバー（`vite dev`）で付くか、付いたときに開発用の埋め込みのスクリプト（React の更新の仕組み）と食い違わないかは要確認 C-F04。付いて開発が動かなくなるときは、ステージングで確かめる（§6.3 の注）。
- API の応答のヘッダー（Hono）は本書では足さない（API は JSON だけを返し、`no-store` は auth.md の `noStore` で付く）。

### 4.8 足す文言（`src/i18n/messages.ts`。PR-F2 でまとめて足す）

`{max}` は `t(key, { max })` で置き換える（#30）。値の一覧の文言は `src/i18n/labels.ts`（#29）で鍵につなぐ。

| まとまり | 鍵と文言 |
|---|---|
| メニュー | `navLabel`「メニュー」、`navTimeline`「タイムライン」、`navMap`「地図」、`navPostCatch`「釣果を投稿」、`navAdminReports`「通報の一覧」 |
| 共通 | `loadMore`「もっと見る」、`loadFailed`「読み込めませんでした。」、`cancel`「キャンセル」、`reload`「読み込み直す」、`deletedMember`「退会したメンバー」、`hiddenBadge`「非表示」、`emptyValue`「（なし）」、`errorNotFound`「見つかりません。」、`errorForbidden`「この操作はできません。」、`errorConflict`「ほかのメンバーが先に更新しました。読み込み直してください。」、`errorRateLimited`「今日の釣り場の変更の上限（1 日 250 項目）に達したため、保存できませんでした。明日（フィリピン時間の 0 時のあと）にもう一度お試しください。」（429。§3.6） |
| 入力の理由 | `fieldRequired`「入力してください。」、`fieldSelectRequired`「選んでください。」、`fieldInvalidChar`「改行や、文字の向きを変える記号などは使えません。」、`fieldInvalidCharMultiline`「タブや、文字の向きを変える記号などは使えません。」、`fieldTooLong`「{max} 文字までです。」、`fieldTooManyBytes`「長すぎます。絵文字などは 1 文字でも長く数えることがあります。」、`fieldNotAllowed`「この値のときは入力できません。」、`fieldInvalidDate`「日付を正しく入力してください。」、`fieldFutureDate`「今日より後の日付は選べません。」、`fieldInvalidUrl`「Facebook・Instagram・TikTok の https:// で始まる URL を入力してください。」、`fieldInvalidCount`「1〜999 の整数で入力してください。」 |
| 料金 | `feeTitle`「料金」、`feeFree`「無料」、`feePaid`「有料」、`statusUnknown`「未確認」（料金と釣りの可否で共通）、`feeNoteLabel`「金額や支払い先のメモ」 |
| 釣りの可否 | `fishingTitle`「釣りの可否」、`fishingAllowed`「釣り可」、`fishingConditional`「条件付き」、`fishingBanned`「禁止」、`fishingNoteLabel`「条件や禁止の内容」 |
| 情報源 | `sourceLabel`「情報源」、`sourceSign`「看板」、`sourceGovernment`「自治体」、`sourceWordOfMouth`「人づて」、`sourceSns`「SNS の投稿」、`sourceOther`「その他」、`sourceNoteLabel`「情報源の補足」、`sourceUrlLabel`「元の投稿の URL」、`sourceUrlHelp`「Facebook・Instagram・TikTok の https:// で始まる URL」、`checkedOnLabel`「確認日」、`updatedByLabel`「入力したメンバー」、`snsBadge`「SNS の情報」、`snsLink`「元の投稿を開く（新しいタブ）」 |
| 釣り場 | `spotDisclaimer`「利用者が登録した情報で、公式の情報ではありません。現地の規則を確認してください」（FR-025 の文のまま）、`spotNotFound`「釣り場が見つかりません。」、`spotEdit`「情報を編集」、`spotPostCatch`「この釣り場の釣果を投稿」、`spotCatchesTitle`「この釣り場の釣果」、`spotChangesTitle`「変更履歴」、`spotNoChanges`「変更履歴はありません」、`changeCreated`「登録」、`changeNoteLabel`「変更の備考」、変更履歴の項目の名前 12 個（`changeFeeStatus`「料金」、`changeFeeNote`「料金のメモ」、`changeFeeSource`「料金の情報源」、`changeFeeSourceNote`「料金の情報源の補足」、`changeFeeSourceUrl`「料金の元の投稿の URL」、`changeFeeCheckedOn`「料金の確認日」、釣りの可否の 6 つも同じ形。ただし `changeFishingNote` は §4.2.2 の項目の名前に合わせて「釣りの可否の内容」）、`spotNewTitle`「釣り場の登録」、`spotNameLabel`「釣り場の名前」、`spotPositionLabel`「位置（緯度・経度）」、`spotNewNoPosition`「地図で位置を選んでから登録してください。」、`spotNewSubmit`「登録する」、`spotLatLabel`「緯度」、`spotLngLabel`「経度」、`spotPositionHelp`「地図で選んだ位置が入ります。直接入力するときは、数で入力してください（例: 緯度 10.3157、経度 123.8854）。」、`fieldInvalidLat`「緯度は −90〜90 の数で入力してください。」、`fieldInvalidLng`「経度は −180〜180 の数で入力してください。」、`sourcePlaceholder`「情報源を選んでください」（この 6 つは PR-F8 で足した。`spotNewNoPosition` は使わなくなったが、F7 で使うかもしれないので残す）、`spotEditTitle`「釣り場の情報の編集」、`spotEditSubmit`「保存する」、`spotNoChangeSaved`「変更はありません。」 |
| 地図 | `mapTitle`「地図」、`mapZoomIn`「拡大」、`mapZoomOut`「縮小」（MapLibre の拡大・縮小のボタンの名前。`MapCanvas` が地図を作るときの `locale` の設定で渡す。要確認 C-F01）、`mapHelp`「ピンを押すと釣り場の詳細を開きます。地図を長押し（パソコンはクリック）すると、その場所に釣り場を登録できます。」、`mapUnavailable`「地図を表示できません。釣り場の一覧は下から開けます。」、`mapLegend`「凡例」、`mapPickTitle`「この場所に釣り場を登録しますか？」、`mapPickConfirm`「ここに登録する」、`mapLicense`「地図の部品（MapLibre）のライセンス」（P-F16 のリンク。PR-F7 のレビューで足した）、`spotListTitle`「釣り場の一覧」、`spotListEmpty`「まだ釣り場がありません。」、`backToMap`「地図に戻る」 |
| 釣果 | `timelineTitle`「タイムライン」、`timelineEmpty`「まだ釣果がありません。」、`catchNewTitle`「釣果の投稿」、`catchSpotLabel`「釣り場」、`catchSpotPlaceholder`「釣り場を選んでください」、`catchNoSpots`「釣り場がまだありません。地図から釣り場を登録してください。」、`catchCaughtOnLabel`「釣った日」、`catchSpeciesLabel`「魚の種類」、`catchSizeLabel`「大きさ（例: 30cm、1.2kg）」、`catchCountLabel`「数」、`catchBodyLabel`「本文」、`catchSubmit`「投稿する」、`catchDelete`「削除」、`catchDeleteConfirm`「この投稿を削除しますか？元に戻せません。」、`catchDeleted`「削除しました。」、`catchPostedAt`「投稿」 |
| 通報（F9 で使う） | `reportButton`「通報」、`reportSpotHelp`「この釣り場を通報します。」・`reportCatchHelp`「この釣果を通報します。」（「通報」のボタンの説明。§11 の 36 で足した）、`reportTitle`「通報する」、`reportReasonLabel`「理由」、理由 6 つ（`reasonIllegal`「違法の疑い」、`reasonWrongFee`「料金の誤り」、`reasonDanger`「危険」、`reasonAbuse`「誹謗中傷」、`reasonSpam`「スパム」、`reasonOther`「その他」）、`reportMemoLabel`「メモ（任意）」、`reportSubmit`「通報する」、`reportDone`「通報しました。運営者が確認します。」、`reportTargetGone`「通報できませんでした（対象が見つかりません）。」 |
| 運営者（F9 で使う） | `adminReportsTitle`「通報の一覧」、`adminReportsEmpty`「通報はありません。」、`adminTargetCatch`「釣果」、`adminTargetSpot`「釣り場」、`targetVisible`「表示中」、`targetHidden`「非表示」、`targetDeleted`「削除済み」、`spotHiddenBadge`「釣り場が非表示」、`adminHide`「非表示にする」、`adminUnhide`「表示に戻す」、`adminReporter`「通報したメンバー」、`adminReportedAt`「通報の日時」、`reportStatusOpen`「未対応」、`adminReportMemo`「メモ」・`adminCatchAuthor`「投稿したメンバー」（この 2 つは PR-F9 で足した。SCR-14 の見出し） |
| 規約（F10） | `legalEnactedOn`「制定日」（本文は `src/i18n/legal.ts`） |

- 文字の上限の説明（「50 文字まで」など）は、入力欄の説明に `fieldTooLong` と同じ書き方の `{max}` で出す（`fieldMaxHelp`「{max} 文字まで」を足す）。
- 文言の鍵は、使う画面の PR より先に F2 で入る。使われない鍵があっても、辞書はただの値なのでカバレッジに影響しない。

### 4.9 利用規約・プライバシーポリシーの文面の案（SCR-12・13。PR-F10。**指示者が確認する**）

文面は `src/i18n/legal.ts` に、節ごとの見出しと段落で置く。下は案で、**指示者が確認・修正した文だけを入れる**（FR-042）。法令の専門家への確認は、一般公開を決めてから行う（Q-016・Q-021）ため、この文は「招待した 3 名の限定公開」の前提で書いた。リポジトリは公開なので、文に個人のメールアドレス・住所を書かない（HNS-043 (5)。CI の確認で止まる）。

**利用規約（案）**

1. この規約について — fisherman（以下「本サービス」）の使い方の決まりです。本サービスは、運営者が招待したメンバーだけが使えます。使い始めるときに、この規約とプライバシーポリシーに同意していただきます。
2. 使える人 — 運営者が許可したメールアドレスの Google アカウントでログインした人だけが使えます。自分のアカウントを、ほかの人に使わせないでください。
3. 投稿してよいもの・いけないもの — 釣果、釣り場の情報（料金・釣りをしてよいか・情報源・確認日など）、変更の備考、通報を投稿できます。自分で確かめたことを書いてください。次のものは投稿しないでください: ほかの人の個人情報、ほかの人の権利を侵す内容、禁漁の場所での釣りなど法令に反する行いをすすめる内容、悪口や嫌がらせ、宣伝。SNS の投稿の URL は、情報の根拠をたどるためにだけ登録してください。
4. 投稿が見える範囲 — 釣果、釣り場の情報、変更履歴と、それを投稿したメンバーの表示名は、本サービスにログインしたすべてのメンバーに表示されます。通報の内容と、通報したメンバーの表示名は、運営者だけが見られます。通報されたメンバーには、誰が通報したかを知らせません。
5. 投稿の権利と利用の許可 — 投稿の著作権は、投稿したメンバーに残ります。投稿したメンバーは、運営者が本サービスの中で投稿を保存・表示すること（表示のために形を整えることを含みます）と、ほかのメンバーが本サービスの中で見ることを、無料で許可したものとします。この許可は、退会したあとも、本サービスに残る釣り場の情報と変更履歴（プライバシーポリシーの 7）について続きます。運営者は、本サービスの外で投稿を使いません。
6. 情報の性質 — 本サービスの情報は、メンバーが登録したもので、公式の情報ではありません。釣りをする前に、現地の看板・自治体などの規則を必ず確かめてください。
7. 釣りに行くときの安全 — 釣りに行くかどうか、行く場所と時間は、ご自身の判断と責任で決めてください。天候・波・潮・足場などの安全と、現地の規則（禁漁の区域や期間、立ち入りの禁止、許可の要否など）を、必ずご自身で確かめてください。本サービスは、釣り場の安全を確かめていません。
8. 運営者の対応 — 運営者は、この規約に反する投稿や通報された投稿を、非表示にできます。この規約に反した人のログインを止めることがあります。
9. 責任 — 運営者は、本サービスを無料で提供しています。情報の正しさや、本サービスがいつも使えることは約束できません。本サービスの情報を使って生じた損害について、運営者は、運営者にわざと、または大きな不注意があった場合を除き、責任を負いません。
10. 変更・停止 — 運営者は、本サービスの内容を変えたり、止めたりすることがあります。この規約を変えるときは、本サービスの中で知らせます。
11. 準拠法と裁判所 — この規約は日本の法律に従って解釈します。本サービスについて争いが起きたときは、運営者の住所地を管轄する地方裁判所を、第一審の専属的な合意管轄裁判所とします。
- 制定日: 2026-12-31

**プライバシーポリシー（案。NFR-005 の記載項目を含む）**

1. 取得する情報 — Google アカウントのメールアドレス、Google のアカウント ID（ログインの紐付けに使います）、表示名、利用規約に同意した日時、投稿の内容（釣果、釣り場の情報、変更の備考、通報の内容）、SNS の投稿の URL（URL に投稿者のアカウント名が含まれることがあります）、ログインを保つための情報（セッション ID とその有効期限）。
2. 取得・保存しない情報 — Google アカウントの名前（本名）とプロフィール画像、現在地、Google から受け取るログイン用のトークン。本サービスのデータベースには、IP アドレスとブラウザの情報を保存しません。ただし、本サービスの配信に使う Cloudflare の仕組みが、不具合への対応のために、要求の記録（日時、開いたページや API の場所、応答の結果など。IP アドレスやブラウザの情報が含まれることがあります）を短い期間（7 日間）だけ残します。
3. 使う目的 — ログインと、招待したメンバーであることの確認、利用規約に同意したことの確認、投稿の表示、不適切な投稿への対応、不具合への対応。
4. ほかの人への提供 — 法令に基づく場合を除き、メンバー以外の人に提供しません。
5. 外部の事業者 — 本サービスは、次の海外の事業者のサービスを使い、データの保存や処理を任せています。Cloudflare, Inc.（米国。本サービスの配信とデータの保存）、Google LLC（米国。ログイン）。また、地図を表示するときに、ブラウザが地図の配信元の OpenFreeMap に直接つながります。このとき、IP アドレスなどの通信の情報が OpenFreeMap に送られます。
6. Cookie — ログインを保つための Cookie だけを使います。広告や利用状況の分析のための Cookie は使いません。
7. 保存する期間と削除 — 退会を申し出るまで保存します。退会や、データの削除を希望するときは、招待を受けたときの連絡の方法で、運営者に申し出てください。運営者は本人であることを確かめてから、メールアドレス・Google のアカウント ID・表示名・利用規約に同意した日時・釣果の投稿・ログインの情報を削除します。ほかのメンバーが使い続ける情報（登録した釣り場、釣り場の情報とその変更履歴、通報）は、退会したあとも残りますが、表示名は消え、「退会したメンバー」と表示されます（誰の投稿だったかは分からなくなります）。
8. 安全のための対策 — 招待したメンバーだけが見られるようにし、通信は暗号化しています。
9. 変更 — このポリシーを変えるときは、本サービスの中で知らせます。
10. 問い合わせ — 運営者（招待した人）に、招待を受けたときの連絡の方法で問い合わせてください。
- 制定日: 2026-12-31

- 指示者に確かめたい点と、その確認の記録は §10.3 の J-2（2026-12-28 承認済み）。

## 5. エラー処理

| 場面 | 応答・画面 | 保存 | ログ |
|---|---|---|---|
| ログインなし・許可から外した人・同意前・書き込みの元の違い・本文の大きさ | auth.md §5 のとおり（401・403・415・413） | しない | 出さない |
| 入力の規則に合わない（§4.2） | 400 `invalid_input`。画面は項目ごとの理由（画面で先に確かめるので、通常はサーバーまで届かない） | しない | 出さない |
| 続きの印の形が違う | 400 `invalid_input`。画面は `loadFailed` と「もっと見る」 | ― | 出さない |
| 対象の釣り場・釣果がない・非表示（本文の ID。API-021・050） | 400 `invalid_input`。画面は、SCR-06（API-021）が `errorInvalidInput`（§4.7.2）、SCR-10（API-050）が「通報できませんでした」 | しない | 出さない |
| パスの ID がない・形が違う・運営者以外で非表示 | 404 `not_found`。画面は「見つかりません」「釣り場が見つかりません」 | しない | 出さない |
| 他人の釣果の削除 | 403 `forbidden` | しない | 出さない |
| 運営者以外の `/api/admin/*` | 403 `forbidden`。画面は `RequireAdmin` で API を呼ばない | しない | 出さない |
| 同時の編集（API-033） | 409 `conflict`。画面は `errorConflict` と「読み込み直す」 | しない（履歴も、回数も） | 出さない |
| 変更履歴の行数の上限を超える（API-031・033。U-12） | 429 `rate_limited`。画面は `errorRateLimited`（入力を残す） | しない（釣り場・履歴・回数のどれも） | 出さない |
| D1 のエラー（新しい API のすべて） | 500 `internal`（`app.onError`。§2.5） | しない（batch は全部が戻る） | 決まった文 `"unexpected error"` だけ（UT-FT-014） |
| 画面: 通信の失敗・5xx | `errorUnknown`。一覧は `loadFailed` と「もっと見る」、保存の画面は入力を残したまま | ― | ― |
| 地図: スタイルを読めない・WebGL が使えない | 「地図を表示できません。釣り場の一覧は下から開けます。」。釣り場の一覧とほかの画面は使える（ADR-0004） | ― | ― |
| 地図: 読み込んだあとのタイル 1 枚の失敗 | 何もしない（MapLibre が続けて表示する。地図全体を「表示できません」にしない） | ― | ― |

## 6. テスト観点（UT で確認する正常系・異常系・境界値）

- Worker の UT は、auth.md §6 と同じく workerd の中で、本物のローカルの D1（マイグレーション済み）に対して行う。ログインは `signInOnboarded`（`member@example.com`・`admin@example.com`）、呼び出しは `apiRequest`。行は `test/feature-helpers.ts` で直接入れて数える。テストのアドレスは `@example.com` だけ（HNS-043 (5)）。
- 「保存されない」「消えた」は、D1 の行を直接 `SELECT` して確かめる（応答だけで判定しない）。
- 「フィリピン時間の今日」の境目は、`shared/` の UT で `manilaToday` と `today` の引数で確かめる（Worker の UT では時計を止めない。今日・明日は `manilaToday(new Date())` から作る）。
- 期待値を検証しない UT は作らない（phase-implement スキル）。

### 6.1 Worker の UT

**共通・基盤（PR-F1・F3〜F5）**

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-001 | `schema.ts` | 正常 | `getTableConfig` で `spot`・`catch_post`・`spot_change`・`report`・`rate_limit` の主キー（`rate_limit` は 3 列の組）・外部キー（`reference()` も呼ぶ）・`ON DELETE`・索引を読む（auth.md UT-AU-053 と同じ方法） | §2.2 の表と一致。`schema.ts` の遅れて呼ばれる関数のカバレッジも満たす | FR-010, FR-020, FR-024, FR-030, U-12 |
| UT-FT-002 | `body-limit.ts` | 正常・境界 | `maxBodyBytes` の表: `POST /api/catches` → 8192、`PATCH /api/spots/<uuid>` → 16384、`PATCH /api/spots/x/y` → 1024、`POST /api/reports` → 4096、`POST /api/spots` → 1024、`GET /api/catches` → 1024、`PATCH /api/admin/spots/<uuid>/visibility` → 1024 | 左のとおり | NFR-002 |
| UT-FT-003 | `body-limit.ts` | 境界 | `limitBody` だけを付けた小さなアプリで、`POST /api/catches` に 8,192 バイト／8,193 バイト、`POST /api/reports` に 4,096／4,097、`PATCH /api/spots/<uuid>` に 16,384／16,385、`POST /api/spots` に 1,024／1,025（それぞれ `Content-Length` あり・なしの 2 通り。auth.md UT-AU-060 と同じ分け方） | 上限ちょうどは通る、1 バイト多いと 413 `invalid_input` | NFR-002 |
| UT-FT-004 | `ids.ts`・`cursor.ts`・`json-body.ts` | 正常・異常 | `isUuid`（大文字・ハイフンなし・36 文字でない値は false）、`decodeCursor`（`encodeCursor` の往復で `{ at, id }` が戻る、`"x_y"`・`"123"`・16 桁の数・UUID でない後半・空文字 → `null`）、`readJsonObject`（読めない JSON・配列・`null`・数値 → `null`） | 左のとおり | NFR-002 |
| UT-FT-005 | `viewer.ts`・`admin.ts` | 正常・異常 | `canSeeHidden`: 運営者／メンバー。`requireAdmin` だけを付けた小さなアプリ: 運営者は通る、メンバーは 403 `forbidden` で次に進まない（どちらも PR-F1） | true／false、通る／403 | FR-032, NFR-002 |
| UT-FT-006 | `spot-diff.ts` | 正常・境界 | 変わらない（0 件）、料金の 1 項目、料金を `unknown` に戻す（6 項目のうち値のあったものすべて）、両方の 12 項目、NULL と空の扱い（NULL → NULL は変わらない） | 変わった項目だけを `SPOT_CHANGE_FIELDS` の順で。`oldValue`・`newValue` は保存の形 | FR-024 |
| UT-FT-007 | 問い合わせの計画 | 正常 | 各ルートの一覧の問い合わせ（ルートのファイルが、問い合わせを組み立てる関数を書き出し、Drizzle の `toSQL()` で SQL と値を取る）に `EXPLAIN QUERY PLAN` をかける。変更履歴は PR-F3、タイムライン・釣り場ごとの釣果は PR-F4、運営者の一覧は PR-F5 で足す | 計画の文に、それぞれ `spot_change_spot_changed_idx`・`catch_post_created_idx`・`catch_post_spot_created_idx`・`report_created_idx` の名前があり、かつ `USE TEMP B-TREE`（索引を使わずに並べ替える）がない。索引の順に読む計画は `SCAN catch_post USING INDEX …` のように `SCAN` の語を含むので、`SCAN` の有無では判定しない | NFR-001 |

**全 API の確認（`worker/api-matrix.test.ts`。PR-F1 で既存の 4 本の行で作り、F3〜F5 は `test/api-inventory.ts` に行を足すだけ）**

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-010 | API の一覧 | 正常 | `app.routes` から `ALL`（ミドルウェア）と `/api/auth/*` を除いたメソッドとパスの組を、`API_INVENTORY` と比べる（要確認 C-F07） | 完全に一致（一覧にない API を足すと、この UT が失敗する。足し忘れで 401 の確認から漏れないように） | NFR-002 |
| UT-FT-011 | 全 API | 異常 | ログインなしで、一覧のすべての API と、`/api/admin/*` の知らないパス（`GET`・`PATCH /api/admin/unknown`。UT-FT-015 と同じ行）を呼ぶ。書き込みは、`Origin` なし・違う `Origin`・`text/plain`・1KB を超える本文の 4 通りでも呼ぶ | すべて 401 `unauthorized`（`/api/admin/*` でも `requireAdmin` の 403 より先に 401 が返る順番を固定する）。本書の 5 つのテーブルの行数が変わらない | NFR-002 (1), FR-002 |
| UT-FT-012 | 全 API | 異常 | ログインして同意前の状態で、一覧のうち API-010・011（同意前でも呼べる 2 本）を除くすべての API を呼ぶ | すべて 403 `onboarding_required`。行数が変わらない | FR-004 |
| UT-FT-013 | 書き込みの API | 異常 | 同意済みの利用者で、違う `Origin`（403）・`text/plain`（415）・API ごとの上限を 1 バイト超える本文（413）。運営者用の行（F5 の API-062・063 など）は運営者で、ほかの行はメンバーで呼ぶ（メンバーで呼ぶと、違う `Origin` の 403 が `requireAdmin` の 403 でも通り、`Origin` の確かめが抜けても見つからないため。運営者が `requireAdmin` を通ることは UT-FT-015 で確かめる）。行の `admin` の印で決めるので、F1 で運営者用の行が 0 件でも、F5 で行を足せばこのファイルを変えずに働く | 403 `forbidden`・415・413 `invalid_input`。行数が変わらない | NFR-002 |
| UT-FT-014 | 全 API | 異常 | 運営者でログインし、`failingDb` で本書の 5 つのテーブルの SQL だけを失敗させて、一覧のすべての API を呼ぶ。`console.error` を見張る。一覧の行の「本書のテーブルを使うか」で期待値を分ける（F1 の時点では、既存の 4 本だけで、どれも「使わない」）。**書き方**: 「使う」行と「使わない」行を、それぞれ `API_INVENTORY` から絞り込んだ配列にする。① 分岐なしで常に、「使わない」行の ID の一覧が既存の 4 本（API-010・011・090・091）と **ちょうど一致する** ことを確かめる UT を 1 件置く（F1 では、これが行の印の確かめになる。F3〜F5 で足す API はどれも本書のテーブルを使うので、この UT は変えずに通り続け、新しい API の行に「使わない」の印を間違えて付けると失敗する）。② 「使う」行の配列が 1 件以上（F3 から）のときだけ `it.each(rows)` で各行を確かめ、空のとき（F1）は `it.each` を呼ばない（空の表は失敗する・テストが 0 件になる書き方を避ける。この分かれはテストのファイルの中なので、F3〜F5 でこのファイルを変えずに切り替わる）。版 0.3 の「使う行が 0 件である」（`toHaveLength(0)`）の UT は、分かれの条件と同じことを見るだけで必ず通り、何も確かめないので置かない。行の印が正しいことは、印を間違えると期待値が合わず失敗することで確かめる（「使う」の印なのに 500 にならない・「使わない」の印なのに 500 になる） | 使う API: 500 `internal`（`Cache-Control: no-store`）。ログは `"unexpected error"` の 1 回だけで、テストの名前・本文・メールアドレスを含まない。使わない API（既存の 4 本）: 偽物の D1 でもふだんと同じ応答で、`console.error` が呼ばれない（本書のテーブルの失敗が、ほかの API に響かない） | HNS-043 (6) |
| UT-FT-015 | 運営者の API | 異常 | 同意済みのメンバー（運営者でない）で、一覧の運営者用の行（F5 で API-060・062・063 を足す）と `/api/admin/unknown` を呼ぶ。運営者で `/api/admin/unknown` を呼ぶ | メンバーはすべて 403 `forbidden`。D1 の行が変わらない。運営者の知らないパスは 404 `not_found` | NFR-002 (3) |

**釣り場の API（PR-F3）**

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-020 | API-031 | 正常 | `{name: " 桟橋 ", lat: 10.31571234, lng: 123.88540009}` | 201 と `id`。`spot` に 1 行（名前は `trim` 後、`lat` 10.315712・`lng` 123.8854、料金・釣りの可否は `unknown`、情報源などは空、`created_by` は自分）。`spot_change` に `field = created`・`new_value` = 名前の 1 行。`rate_limit` に今日の `count = 1` | FR-020 |
| UT-FT-021 | API-031 | 異常 | 名前: 空・空白だけ・51 文字・151 バイト・改行入り・`\u202E` 入り。`lat`: `90.0000001`・`-90.0000001`・`"10.3"`・`null`・ない。`lng`: `180.0000001`。本文: 配列・読めない JSON | すべて 400 `invalid_input`。`spot`・`spot_change` の行が増えない | FR-020, NFR-002 |
| UT-FT-022 | API-031 | 境界 | 名前 50 文字・150 バイト、`lat` 90／−90、`lng` 180／−180、`lat: -0.0000001` | 201。最後は `lat` が `0`（`-0` でない） | FR-020 |
| UT-FT-023 | API-030 | 正常 | 表示中 2 件・非表示 1 件で、メンバー／運営者が呼ぶ | メンバーは 2 件（`hidden: false`）、運営者は 3 件（非表示の 1 件は `hidden: true`）。項目は `id`・`name`・`lat`・`lng`・`fishingStatus`・`hidden` だけ（`created_by` などがない） | FR-014, FR-022, FR-032 |
| UT-FT-024 | API-032 | 正常 | 料金を入力した釣り場（入力したメンバーの表示名）と、登録したままの釣り場 | 応答が §4.4 の形。`updatedByName` は表示名、未確認の組は値がすべて `null`。メールアドレス・利用者の ID が応答のどこにもない | FR-021〜023 |
| UT-FT-025 | API-032 | 異常 | ない ID、UUID の形でない ID（`abc`）、非表示の釣り場をメンバーが／運営者が | 404・404・404／200（`hidden: true`） | FR-032 |
| UT-FT-026 | API-033 | 正常 | 未確認の釣り場の料金を `paid`・メモ・`sign`・確認日 今日 に、備考「看板で確認」 | 200 `changed: 4`、新しい `version`。`spot` が更新され `fee_updated_by` は自分、`fishing_updated_by` は空のまま。`spot_change` に 4 行（`fee_status` unknown → paid、`fee_note` NULL → メモ、`fee_source`、`fee_checked_on`）、`note` はどれも「看板で確認」、`changed_by` は自分。`rate_limit` の今日の `count` が 4 増える | FR-021, FR-023, FR-024 |
| UT-FT-027 | API-033 | 正常 | 釣りの可否を `banned`・`sns`・URL `HTTPS://WWW.FACEBOOK.COM/groups/x`。全角の英字のドメインの URL `https://ｆａｃｅｂｏｏｋ.com/groups/x`（workerd での C-F13 の確認） | 200。保存された URL は `https://www.facebook.com/groups/x`・`https://facebook.com/groups/x`（正規化した形。画面の UT-FT-102 と同じ）。API-032 の `sourceUrl` も同じ | FR-023, FR-026, Q-020 |
| UT-FT-028 | API-033 | 異常 | FR-023 の受入基準: `paid` で情報源なし／確認日なし、`sns` で URL なし、URL が `http://`・`javascript:alert(1)`・`https://evil-facebook.com/x`・`https://facebook.com./x`・ユーザー名つきの URL（`https://` と `facebook.com` の間に `名前@` を入れたもの）・`https://facebook.com:8443/x`・正規化で 501 バイト、`sign` で URL あり、`unknown` で情報源あり、`free` でメモあり、`allowed` で内容あり、確認日が明日（フィリピン時間）・`2026-02-30`・`2026-1-1`、備考 101 文字、`version` が文字・`Number.MAX_SAFE_INTEGER`・8.64e15（この 2 つは値を変える本文で送る）、`fee` がない | すべて 400 `invalid_input`。`spot` の `updated_at` と `spot_change` の行数が変わらない | FR-021〜024, NFR-002 |
| UT-FT-029 | API-033 | 境界 | ① URL がちょうど 500 バイト、確認日が今日、メモ 100 文字、内容 200 文字（改行入り）、補足 50 文字の本文。② `version` が `MAX_SPOT_VERSION`（8.64e15 − 1）で値を変える本文 | ① 200。② `version` の上限ちょうどは規則を通るが、今の `version` と違うので 409 `conflict`（`spot`・`spot_change`・`rate_limit` が変わらない） | FR-021〜024 |
| UT-FT-030 | API-033 | 正常 | 今と同じ値を送る | 200 `changed: 0`、`version` は今のまま。`spot` の `updated_at` と `spot_change` の行数が変わらない | FR-024 |
| UT-FT-031 | API-033 | 正常 | FR-024 の受入基準: 料金を 2 回変える（unknown → free、free → paid） | `spot_change` の `fee_status` の行が 2 行（unknown → free、free → paid）。API-034 で 2 行とも見える | FR-024 |
| UT-FT-032 | API-033 | 異常 | ① 古い `version` で送る（先に別の更新をしておく）。② API の SELECT のあと、batch の直前に運営者が非表示にする（`beforeBatchDb` で、batch の前に `UPDATE spot SET hidden_at = …` を本物の D1 で実行する。メンバーが送る）。③ 画面が `version` を読んだあと、要求の前に非表示にした（メンバーが送る）。④ ない ID | ①② 409 `conflict`（`spot_change` の行も 0 行、`spot` の値と `updated_at`、`rate_limit` の `count` が変わらない）・③④ 404 `not_found`（§3.2 の区別のとおり） | FR-024, FR-032 |
| UT-FT-033 | API-033 | 正常 | 料金を `unknown` に戻す（前は `paid`・メモ・`sign`・確認日あり） | `spot` の料金の 5 つの列が空。`spot_change` に値のあった項目の数だけ行（`fee_status`・`fee_note`・`fee_source`・`fee_checked_on`） | FR-023, FR-024 |
| UT-FT-034 | API-034 | 正常・境界 | 履歴 51 行（`created` 1 + 更新 50）の釣り場で 1 ページ目・2 ページ目 | 1 ページ目は新しい順に 50 行と `nextCursor`、2 ページ目は 1 行（`created`）と `null`。`changedByName` は表示名 | FR-024 |
| UT-FT-035 | API-034 | 異常 | `cursor=abc`、ない釣り場、メンバーが非表示の釣り場 | 400・404・404 | FR-024, FR-032 |
| UT-FT-036 | API-031・033 | 異常 | batch が D1 に送られてから、D1 の中で失敗させる（C-F05）。`failingDb` は `prepare` で例外を投げ、batch が送られないので使わない。代わりに `withAbortTrigger` で、テストの間だけ `CREATE TRIGGER … BEFORE INSERT ON spot_change BEGIN SELECT RAISE(ABORT, 'test'); END` のようなトリガーを作る（終わったら `DROP TRIGGER`）。① API-031 で `spot_change` の `INSERT`（2 つ目）を失敗させる。② API-033 で `spot` の `UPDATE`（履歴の `INSERT` のあと）を失敗させる。③ API-033 で、batch の最後の `rate_limit` の `INSERT`（その日の行がない状態）を失敗させる | どれも 500 `internal`（本文の `code` が `internal`、ログは `"unexpected error"` が 1 回）。① `spot` の行も増えない。②③ `spot_change` の行が増えず、`spot` の値と `updated_at` も変わらない。①〜③ `rate_limit` の `count` が変わらない（全部が戻る） | FR-024, NFR-002, U-12 |
| UT-FT-037 | API-033 | 正常・異常・境界 | U-12: 今日の `rate_limit` が 238 の人が、12 項目を変える保存 → もう一度 1 項目を変える保存。昨日の行だけが 250 の人が保存する。今日 250 の人が、今と同じ値（`changed: 0`）を送る。今日 245 の人が、**変える項目を 1 項目にして** 古い `version` で送る（245 + 1 = 246 で上限の内側なので 409 になる）・規則に合わない値（400）で送る。今日 245 の人が、12 項目を変える保存を古い `version` で送る（上限と `version` の両方に当たる）。ほかの人の今日の行が 250 | 1 回目は 200 で `count` が 250（ちょうどは通る）。2 回目は 429 `rate_limited` で、`spot`・`spot_change`・`count` が変わらない。昨日の 250 は数えず 200（今日の行ができる）。`changed: 0` は 200 で `count` は 250 のまま。1 項目の古い `version` は 409 `conflict`、400 はどちらも `count` が 245 のまま。両方に当たる保存は 429（§3.6 の「429 と 409 が重なるとき」）で、何も保存されない。ほかの人の数は自分に効かない | FR-024, U-12 |
| UT-FT-038 | API-031 | 正常・異常・境界 | U-12: 今日の `rate_limit` が 249 の人が登録 → もう一度登録。今日の行がない人が登録 | 1 回目は 201 で `count` が 250。2 回目は 429 `rate_limited` で、`spot`・`spot_change` の行が増えない。行がない人は 201 で、今日の行が `count = 1` でできる | FR-020, U-12 |
| UT-FT-039 | `rate-limit.ts` | 境界 | `exceedsLimit`: (238, 12, 250) → false、(239, 12, 250) → true、(250, 0, 250) → false、(0, 1, 250) → false、(250, 1, 250) → true | 左のとおり | U-12 |
| UT-FT-019 | API-031・033 | 異常・境界 | U-12 の同時の保存（§3.6。C-F05）。① 今日の `count` が 238 の人が、釣り場 A に 12 項目を変える保存（要求 1）を送り、`beforeBatchDb` の `hook` で、要求 1 の batch の直前に、同じ人の釣り場 B に 5 項目を変える保存（要求 2）を `apiRequest` で最後まで送る（要求 2 の batch が先に確定する。`hook` は要求 1 の最初の batch で 1 回だけ呼ばれ、要求 2 は偽物ではなく本物の D1 で送る。#25）。② 今日の `count` が 249 の人が登録（要求 1）を送り、`hook` で同じ人の登録（要求 2）を最後まで送る。③ 今日の `count` が 230 の人が、別々の釣り場に 12 項目を変える保存を 3 本 `Promise.all` で同時に送る（k = 3。どの順に動くかは決めない） | ① 要求 2 は 200 で `count` が 243。要求 1 は 429 `rate_limited`（243 + 12 > 250）で、釣り場 A の値と `updated_at` が変わらず、釣り場 A の `spot_change` は 0 行。② 要求 2 は 201 で `count` が 250、要求 1 は 429 で `spot` は 1 行だけ増える。③ 200 は 1 本だけ、ほかの 2 本は 429。どれも、今日の `count` が 250 以下で、その日の `count` の増えた数と、増えた `spot_change` の行数が等しい（上限を超えない・数え漏れがない） | FR-024, U-12 |

- UT-FT-019・109 は版 0.3 で、UT-FT-100 は版 0.4 で足した（ほかの番号を変えないため、空いている番号を使い、UT-FT-019 は釣り場の API の表の終わりに置いた。UT-FT-100 は PR-F1 の実装で書いたものを書き戻した）。

**釣果の API（PR-F4）**

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-040 | API-021 | 正常 | 全項目あり（本文に改行 `\r\n`）／必須だけ | 201 と `id`。`catch_post` に 1 行（本文の改行は `\n`、任意の項目は空、`user_id` は自分）。直後の API-020 の 1 件目がこの投稿（FR-010「すぐタイムラインに出る」） | FR-010 |
| UT-FT-041 | API-021 | 異常 | FR-010 の受入基準: 釣り場なし・釣った日なし・本文 501 文字。加えて、本文 1,501 バイト、種類 51 文字、数 0・1000・1.5・`"3"`、釣った日が明日・`2026-02-29`、`spotId` が UUID の形でない | すべて 400 `invalid_input`。行が増えない | FR-010, NFR-002 |
| UT-FT-042 | API-021 | 境界 | 本文 500 文字（改行入り）、数 1・999、釣った日が今日 | 201 | FR-010 |
| UT-FT-043 | API-021 | 異常 | ない釣り場、非表示の釣り場（メンバーも運営者も） | 400。行が増えない | FR-010, FR-032 |
| UT-FT-044 | API-020 | 正常・境界 | FR-013 の受入基準: 50 件の投稿（うち 3 件は同じ `created_at`）で 1〜3 ページ目 | 20 件・20 件・10 件。1・2 ページ目に `nextCursor`、3 ページ目は `null`。新しい順で、同じ時刻は `id` の大きい順。重なり・抜けがない | FR-013 |
| UT-FT-045 | API-020 | 正常 | 応答の項目 | `spot`（id・名前）、`authorName`（表示名）、自分の投稿は `isMine: true`、他人は `false`。`user_id`・メールアドレスがない | FR-004, FR-013 |
| UT-FT-046 | API-020 | 正常 | 非表示の釣果 1 件・非表示の釣り場の釣果 1 件・表示中 1 件で、メンバー／運営者が呼ぶ | メンバーは 1 件（`hidden`・`spotHidden` は `false`）、運営者は 3 件（非表示の釣果は `hidden: true`・`spotHidden: false`、非表示の釣り場の釣果は `hidden: false`・`spotHidden: true`）。FR-032 の受入基準（API に出ない） | FR-032 |
| UT-FT-047 | API-020 | 正常・異常 | `spotId` で絞る（2 つの釣り場の釣果）、ない釣り場、UUID の形でない `spotId`、メンバーが非表示の釣り場、`cursor=1_x`、UUID の形でない `spotId` と `cursor=1_x` | その釣り場の釣果だけ／404／404／404／400／両方とも形が違うときは 400（cursor が先） | FR-013, FR-032 |
| UT-FT-048 | API-023 | 正常 | 自分の投稿を消す | 200。行がない。その投稿への通報の行は残る | FR-011 |
| UT-FT-049 | API-023 | 異常 | NFR-002 (2): 他人の投稿をメンバーが／運営者が消す | どちらも 403 `forbidden`。行が残る | FR-011, NFR-002 (2) |
| UT-FT-050 | API-023 | 異常 | ない ID、UUID の形でない ID、自分の投稿で非表示のもの（メンバー）、`Content-Type` なし | 404・404・404・415。行が残る | FR-011, FR-032 |

**通報・運営者の API（PR-F5）**

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-060 | API-050 | 正常 | 釣果への通報（メモあり）、釣り場への通報（メモなし） | 201。`report` の行: `target_type`・`target_id`、`spot_id` は釣果の釣り場／その釣り場、`status = open`、`reporter_id` は自分、`handled_*` は空 | FR-030 |
| UT-FT-061 | API-050 | 異常 | 理由が `foo`・ない、メモ 201 文字、`targetType: "user"`、`targetId` が UUID の形でない・ない、非表示の釣果、非表示の釣り場の釣果、非表示の釣り場、消された釣果 | すべて 400 `invalid_input`。行が増えない | FR-030, NFR-002 |
| UT-FT-062 | API-060 | 正常 | FR-030 の受入基準: メンバーが通報したあと、運営者が一覧を読む（釣果への通報・釣り場への通報・消された釣果への通報・非表示の対象への通報・通報のあとで釣り場だけを非表示にした釣果への通報） | 新しい順。`reporterName` は通報したメンバーの表示名、`targetState` は `visible`・`visible`・`deleted`・`hidden`・`visible`、`spotHidden` は最後だけ `true`（ほかは `false`。非表示の対象が釣り場なら `true`）、消された釣果の `catch` は `null` | FR-030, NFR-002 (4) |
| UT-FT-063 | API-060 | 境界 | 通報 21 件 | 20 件と `nextCursor`、続きで 1 件と `null` | FR-030 |
| UT-FT-064 | API-062 | 正常 | 釣果を非表示 → メンバーの API-020（全体・釣り場ごと）、API-023（本人）を確かめる → 解除 → もう一度 | 非表示の間は出ない（本人の削除も 404）。`hidden_at`・`hidden_by`（運営者）が入る。解除で空になり、また出る。同じ要求を 2 回送っても 200 | FR-032 |
| UT-FT-065 | API-063 | 正常 | 釣り場を非表示 → メンバーの API-030・032・034・020（その釣り場の釣果がタイムラインからも消える）・021（その釣り場への投稿）・050 → 解除 | 非表示の間は出ない・404・400。釣果の `hidden_at` は変わらない。解除で元に戻る | FR-032 |
| UT-FT-066 | API-062・063 | 異常 | `hidden: "true"`・`1`・ない、ない ID、UUID の形でない ID、UUID の形でない ID と `hidden: "true"` | 400・400・400・404・404・ID の形も本文も違うときは 400（本文が先） | FR-032, NFR-002 |

- UT-FT-064・065 のうち、ほかの PR の API（API-020・021・023（F4）、API-030・032・034（F3））で「非表示の間は出ない」を確かめる部分は、F5 のブランチにそれらのルートがないので F5 では書けない。F5 では、D1 の行（`hidden_at`・`hidden_by`・`updated_at`、釣果の `hidden_at` が変わらないこと）、API-050（非表示の間は 400、解除で 201）、API-060（`targetState`・`spotHidden`）で確かめた。残りは F3・F4・F5 がそろったあと、F9 で足す（§9 の F9 の完了条件。§11 の 30・31）。**F9 で足した**（`worker/routes/admin.test.ts` の UT-FT-064・065 に 1 件ずつ。釣果の非表示の間: メンバーの API-020（全体・釣り場ごと）に出ず、本人の API-023 は 404 で行が残り、運営者には `hidden: true` で出る。釣り場の非表示の間: メンバーの API-030 に出ず、API-032・034・020（`spotId`）は 404、タイムラインからその釣り場の釣果が消え、API-023 は 404、API-021 は 400（運営者も 400）、行は変わらず、運営者には `hidden`・`spotHidden` が `true` で出る。どちらも解除で元に戻る。§11 の 35）。

### 6.2 画面・共通（`shared/`）の UT

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-FT-100 | `shared/domain.ts`（PR-F1。`shared/domain.test.ts`） | 正常 | 値の一覧: 料金 `free`・`paid`・`unknown`、釣りの可否 `allowed`・`conditional`・`banned`・`unknown`、情報源 `sign`・`government`・`word_of_mouth`・`sns`・`other`、通報の理由 `illegal`・`wrong_fee`・`danger`・`abuse`・`spam`・`other`、通報の対象 `catch`・`spot`、変更履歴の項目 12 個 | §2.2・§4.2 と順番まで一致（DB と API の値なので、変えると保存済みの行と合わなくなる）。変更履歴の項目は料金の 6 項目 → 釣りの可否の 6 項目の順 | FR-021〜024, FR-030 |
| UT-FT-101 | `text-field.ts`・`text.ts` | 正常・異常・境界 | §4.2.1 の表のすべての行: `undefined`・`null`・数値、必須／任意、`\r\n`・`\r` の正規化、前後の改行と全角の空白、見た目が空の値（ZWJ だけ・U+200B だけ）、1 行の項目に `\n`・`\t`、複数行の項目に `\n`（可）・`\t`（不可）、向きを変える記号、対になっていないサロゲート、上限ちょうど・1 つ超え（文字数・バイト数） | `reason` が §4.2.1 の順番どおり。任意の空は `value: null`。保存の値は正規化・`trim` 後 | NFR-002 |
| UT-FT-102 | `sns-url.ts` | 正常・異常・境界 | §4.3 の 12 のホストそれぞれ、`HTTPS://WWW.FACEBOOK.COM/x`（正規化）、日本語の入ったパス（`%` の形になる）、日本語のドメイン（IDN。`https://フェイスブック.com/x` は `xn--` の形のホストになり、一覧にないので不可）、全角の英字のドメイン（`https://ｆａｃｅｂｏｏｋ.com/x` は URL の標準の規則で `facebook.com` になり、`https://facebook.com/x` として通る。実際の結果が違えば C-F13 として本書を直す）、500 バイトちょうど・501 バイト、`http:`・`javascript:`・`data:`、`evil-facebook.com`・`facebook.com.example`・`facebook.com.`、ユーザー名つき・ポートつき、読めない文字列、数値 | 通るものは正規化した `href`、ほかは `invalid_url` | FR-023, FR-026 |
| UT-FT-103 | `date.ts` | 正常・境界 | `manilaToday`: `2026-12-28T15:59:59.999Z` → `2026-12-28`、`2026-12-28T16:00:00.000Z` → `2026-12-29`。`isIsoDate`: `2028-02-29`（可）・`2026-02-29`・`2026-13-01`・`2026-1-01`・`" 2026-01-01"`・`1899-12-31`（不可）。`formatManilaDateTime` | 左のとおり。日時は `YYYY-MM-DD HH:mm`（フィリピン時間） | FR-010, FR-023 |
| UT-FT-104 | `spot.ts` | 正常・異常・境界 | `roundCoordinate`（`-0`、6 桁の丸め）、`validateCreateSpot`、`validateSpotInfo`・`validateUpdateSpot` の §4.2.3 の表のすべての行（UT-FT-028 と同じ値を含む）と `today` の境目 | 戻り値の `errors` の項目の名前と理由が表のとおり | FR-020〜024 |
| UT-FT-105 | `catch.ts` | 正常・異常・境界 | §4.2.4 の表のすべての行（UT-FT-041・042 と同じ値） | 同上 | FR-010 |
| UT-FT-106 | `report.ts` | 正常・異常 | §4.2.5 の表のすべての行 | 同上 | FR-030 |
| UT-FT-107 | `src/api.ts` | 正常・異常 | 新しい 12 の関数: メソッド・パス・クエリ（`cursor`・`spotId` を `URLSearchParams` で。空は付けない）・本文・`Content-Type`（`deleteCatch` も付く）を確かめる。4xx・5xx で `ApiError`（`status`・`code`）。パスの ID が UUID の形でない（`..`・`../me`・`.`・空・大文字・前の空白・`/` や `?` を含む）→ 送らない | 左のとおり。形の違う ID は `fetch` を呼ばず、失敗した Promise で `ApiError`（404・`not_found`）（`fetchHealth` とその UT は F6 で消す。§9 F6） | ― |
| UT-FT-108 | `i18n/index.ts`・`labels.ts` | 正常 | `t(key)` は今のまま、`t("fieldTooLong", { max: 50 })` → 「50 文字までです。」、置き換える値がない `{x}` は残す。`labels.ts` の対応がすべて辞書にある鍵 | 左のとおり | FR-043 |
| UT-FT-109 | `src/api.ts`（PR-F1） | 正常 | `ErrorCode` に足した `rate_limited`: `request` が 429 と本文 `{ "status": "error", "code": "rate_limited" }` を受け取る | `ApiError` の `status` が 429、`code` が `rate_limited`（`unknown` にならない）。既存のコードの UT（auth.md）はそのまま通る | U-12 |
| UT-FT-110 | `usePagedList`・`LoadMore` | 正常・異常 | 1 ページ目、続き（下に足す）、最後（`hasMore: false`）、失敗（`loadFailed` とボタン）、401（`handleApiError` → `/login`）、`IntersectionObserver` がある（偽物で交差を起こす → 自動で読む。読み込み中は 2 回目を呼ばない）／ない（ボタンだけ）、`remove(id)` | 左のとおり | FR-013 |
| UT-FT-111 | `TimelinePage`・`CatchCard` | 正常 | 20 件の表示（釣り場の名前のリンク、表示名、`authorName: null` は「退会したメンバー」、空の任意の項目は出ない、本文の改行、`<b>` などは文字のまま）、0 件の文言、「もっと見る」で 40 件 | 左のとおり。FR-001 の受入基準（ログインして同意したあと `/` でタイムラインが出る）を `App` の UT で確かめる | FR-001, FR-013 |
| UT-FT-112 | `CatchCard`・`dialogs.ts` | 正常・異常 | 自分の投稿だけ「削除」、確認でキャンセル → API を呼ばない、OK → `deleteCatch` → 一覧から消え「削除しました。」、404 → 消えて「見つかりません。」、403 → 「この操作はできません。」、5xx → `errorUnknown`。`confirmAction` は `window.confirm` の戻り値を返す | 左のとおり | FR-011 |
| UT-FT-113 | `CatchNewPage` | 正常・異常・境界 | 釣り場が名前の順、`?spotId=` で選ばれる（一覧にない ID は選ばない）、釣った日の初めは今日で `max` も今日、規則の理由が項目の下に出て最初の項目にフォーカス、送っている間は押せない、201 → `/`、400 → `errorInvalidInput`、釣り場 0 件の文言と地図へのリンク、API-030 の 401 → `/login` | 左のとおり | FR-010 |
| UT-FT-114 | `Header` | 正常 | メンバー: 3 つのメニュー、「通報の一覧」がない。運営者: 「通報の一覧」がある。ログアウトの UT（auth.md）はそのまま通る | 左のとおり | FR-005, FR-032 |
| UT-FT-115 | `App` | 正常 | 本書のルート（F6〜F9 の各 PR で足す）が、ログインなしで `/login`、同意前で `/welcome` に移り、同意済みで各画面になる。`/map` は `lazy` の読み込み中に `loading` を出してから地図の画面（PR-F7: 読み込み中の確かめは `src/App.map.test.tsx` に分けた。地図の画面のモジュールの読み込みを止めておき、ヘッダーのメニューが出たあとも「読み込み中…」で、止めを外すと地図の画面になることを確かめる。モジュールは 1 回読むと残るので、止めて確かめられるのはファイルの最初の 1 回だけのため） | 左のとおり | FR-002, FR-004 |
| UT-FT-120 | `spot-features.ts` | 正常 | `toFeatureCollection`（座標は `[lng, lat]` の順、`properties` は `id`・`fishingStatus` だけ）、`PIN_COLORS`（禁止 = 赤・条件付き = 黄・釣り可 = 青・未確認 = 灰）、`legendItems` が 4 つで文言の鍵つき、`circleColorExpression` が `match` の式で 4 つの値と既定の色、`spotIdFromFeatures`（ピンあり → ID、なし・`id` が文字でない → `null`） | 左のとおり | FR-014, FR-022 |
| UT-FT-121 | `pointer.ts` | 正常・境界 | 長押し 499ms／500ms（偽物の時計）、10px 以内／11px 動いた、指を 2 本置いた（長押しにしない）、ピンの上のタップ → 釣り場、何もない所のタップ → 何もしない、マウスのクリック（ピンの上 → 釣り場、何もない所 → 場所）、タッチのあと 800ms 以内のクリックは無視、`dispose` で時計を止める | 左のとおり | FR-014, FR-020 |
| UT-FT-122 | `MapPage` | 正常・異常 | `MapCanvas` を偽物にする（`vi.mock`。受け取った値を記録し、`onSelectSpot` などを呼べる）: 釣り場が GeoJSON で渡る、`onSelectSpot` → `/spots/:id`、`onPickLocation` → 確認の表示と 6 桁の緯度・経度 → 「ここに登録する」→ `/spots/new?lat=&lng=`、キャンセル、`onError` → 「地図を表示できません。」で一覧は残る、凡例の 4 つの文字、一覧が名前の順でリンクつき、運営者の「非表示」の印、API-030 の 401 → `/login`・5xx → `errorUnknown` | 左のとおり | FR-014, FR-020, FR-022 |
| UT-FT-130 | `SpotInfoView` | 正常・異常 | FR-026: 情報源が SNS → 「SNS の情報」の印とリンク（`href` は保存した URL、`target="_blank"`、`rel="noopener noreferrer"`）。SNS 以外 → 印とリンクがなく、入力したメンバーと確認日。未確認 → 「未確認」だけ。`updatedByName: null`（未確認以外）→ 「退会したメンバー」。保存した URL が条件に合わない（`javascript:`）→ リンクにせず文字だけ | 左のとおり | FR-021〜023, FR-026 |
| UT-FT-131 | `SpotDetailPage` | 正常・異常 | FR-025: 注意書きが、料金・釣りの可否の値によらず出る。釣果の一覧（`spotId` で呼ぶ）、変更履歴（値の一覧の文字への置き換え、空は「（なし）」、同じ日時の行が項目の順）、編集・投稿へのリンク、404 → 「釣り場が見つかりません。」、運営者で非表示 → 「非表示」の印、SCR-09 から移るときの印 `noChange` → 先に置いた空の `role="status"` に「変更はありません。」を入れ、出したら履歴の印を消す（再読み込みや戻る操作でまた出さない。§11 の 34 の③） | 左のとおり | FR-021〜026 |
| UT-FT-132 | `SpotNewPage` | 正常・異常・境界 | `?lat=&lng=` が位置の欄の初めの値、ないときは空。緯度・経度の直接入力（負の数、6 桁に丸めて送る）。緯度・経度が空／`abc`・`1e2`／`91`・`-180.000001`／`0x10`・`+1` → 項目ごとの理由と緯度にフォーカス。経度だけがだめ → 経度にフォーカス。90・−90・180・−180 は通る。名前の規則の理由（空・51 文字・タブ・バイト数）、201 → `/spots/:id`（`replace`）、429 → `errorRateLimited` で入力が残る、400・5xx・通信の失敗の文言、401 → `/login`、送っている間は押せない（PR-F8 で、地図なしで登録できる形に合わせて直した。§11 の 34） | 左のとおり | FR-020 |
| UT-FT-133 | `SpotEditPage` | 正常・異常 | 初めの値が API-032 の値、値を `unknown` にすると組のほかの欄が空で押せない、`unknown` 以外にすると確認日が空のときだけ今日（入っている日付は消さない。§11 の 34 の②）、SNS のときだけ URL の欄、規則の理由が項目ごと（FR-023 の受入基準の 3 つ）、送る本文に `version`、200 → `/spots/:id`、`changed: 0` → 印（`state` の `noChange`）を付けて `/spots/:id` に移る（文言は SCR-07 が出す。§11 の 34 の③）、409 → `errorConflict` と「読み込み直す」（押すと読み直す）、404、429 → `errorRateLimited` で入力が残る | 左のとおり | FR-021〜024, U-12 |
| UT-FT-140 | `ReportDialog` | 正常・異常 | 理由が 6 つ（文言）、理由なしで送ると `fieldSelectRequired`、メモの規則、送っている間は押せない（「通報」のボタンも。Esc でも閉じず、失敗の文言が出る）、「通報」のボタンの説明（釣果・釣り場）、201 → 閉じて「通報しました。」、400 → `reportTargetGone`、キャンセル・Esc で閉じて開いたボタンにフォーカスが戻る | 左のとおり | FR-030 |
| UT-FT-141 | `CatchCard`・`SpotDetailPage`（F9 の変更） | 正常 | 「通報」は他人の投稿と釣り場に出て、自分の投稿には出ない。運営者が見ている非表示の釣り場、`hidden`・`spotHidden` の釣果には出さない（切り替えたら消え、戻すと出る）。釣り場と釣果の「通報」は説明で読み分けられる。運営者にだけ `VisibilityToggle`。釣果: `hidden: true` → 「非表示」の印と「表示に戻す」、`hidden: false`・`spotHidden: true` → 「釣り場が非表示」の印と「非表示にする」（押すと `setCatchVisibility(id, true)`） | 左のとおり | FR-030, FR-032 |
| UT-FT-142 | `VisibilityToggle` | 正常・異常 | 非表示にする → `setCatchVisibility(id, true)` → 「表示に戻す」に変わる、解除、5xx → `errorUnknown` で元のまま、送っている間は押せない | 左のとおり | FR-032 |
| UT-FT-143 | `AdminReportsPage`・`RequireAdmin` | 正常・異常 | メンバー → `notFound` の文言で `fetchAdminReports` を呼ばない。運営者 → 一覧（理由・メモ・通報したメンバー・対象の状態の文字）、削除済みには切り替えがない、同じ対象の行の状態がそろって変わる、釣り場を非表示にするとその釣り場の釣果への通報の行に「釣り場が非表示」が出る、`targetState: visible`・`spotHidden: true` の釣果への通報は「非表示にする」と「釣り場が非表示」、0 件の文言、「もっと見る」 | 左のとおり | FR-030, FR-032, NFR-002 |
| UT-FT-150 | `LegalPages`・`legal.ts` | 正常 | `/terms`・`/privacy` で見出し・制定日・すべての節が出る。プライバシーポリシーに NFR-005 の項目（取得する情報、目的、Cloudflare・Google への委託、OpenFreeMap への送信、削除の申し出の方法）と、退会後に名前なしで残るもの、Cloudflare の要求の記録がある。利用規約に、見える範囲・利用の許可・安全・裁判所の節がある。文にメールアドレスの形の文字がない。API を呼ばない | 左のとおり | FR-042, NFR-005 |

### 6.3 E2E

ログインした状態の E2E（U-05）は、まだ CI で動かせない（Google のログインを自動で操作できないため。auth.md §6.3）。そこで本書の E2E は、**画面の API を Playwright の `page.route` で偽物の応答に置き換えて**、本物のブラウザで画面の動きを確かめる（アプリのコードにテスト用の抜け道は作らない。サーバーの確認は Worker の UT で済んでいる）。地図のスタイルとタイル（`https://tiles.openfreemap.org/**`）も、`e2e/fixtures/map-style.json`（ラスターのタイルの `source` を 1 つだけ持つ小さなスタイル。`attribution` は `"E2E の地図の出典"`）と `e2e/fixtures/tile.png` に置き換え、CI が外のサイトに頼らないようにする。タイルの偽物の route は、要求された `{z}/{x}/{y}` を記録する（拡大・移動の確かめに使う）。

**偽物を決めていない API の要求は失敗にする**: API の偽物は `e2e/fixtures/mock-api.ts`（#63）でだけ作る。最初に `/api/**` のすべてを受ける route を登録し、偽物を決めていない要求（メソッドとパス）を記録して止める。各テストの終わり（`afterEach`）に、その記録が 0 件であることを確かめる（1 件でもあれば失敗）。画面が想定していない API を呼んだことや、偽物の書き漏れ（本物のサーバーに届いて 401 になり、たまたま通る）を見逃さないため。E2E-FT-06 だけは偽物を使わず、本物の Worker に送る（ログインしていない状態の公開のページなので）。

| ID | PR | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|
| E2E-FT-01 | F7 | `/api/me` をメンバー、`/api/spots` を 1 件（地図の最初の中心の位置）にして `/map` を開く。地図の真ん中をクリック | 地図の `canvas` が見える。`/spots/<id>` に移る（ピンから詳細へ。CX-6 の代わりの確かめ方） | FR-014 |
| E2E-FT-02 | F7 | 同じ状態で、真ん中から離れた所をクリック → 「ここに登録する」 | 確認の表示に緯度・経度、`/spots/new?lat=…&lng=…` に移る | FR-014, FR-020 |
| E2E-FT-03 | F7 | スマホの大きさ（`Pixel 7`）で E2E-FT-01 をタップで行う | 同じ結果（NFR-007） | FR-014, NFR-007 |
| E2E-FT-04 | F8 | `/api/spots/:id` を SNS の情報つきにして `/spots/<id>` を開き、「元の投稿を開く」を押す（行き先の Facebook の URL も `context.route` で小さなページに置き換える） | FR-026 の受入基準: 新しいタブが開き、その URL が保存した URL。リンクに `rel="noopener noreferrer"` | FR-026 |
| E2E-FT-05 | F6 | `/api/catches` を 50 件（20・20・10 の 3 ページ）にして `/` を開き、下までスクロールする | FR-013 の受入基準: 最初は 20 件、下までスクロールすると 40 件、さらに 50 件 | FR-013 |
| E2E-FT-06 | F10 | ログインなしで `/login` → 「利用規約」・「プライバシーポリシー」のリンク | FR-042 の受入基準: 2 つのページが開き、見出しが出る（API の偽物は使わない） | FR-042 |
| E2E-FT-07 | F7 | 出典（CX-6 の承認の条件）: E2E-FT-01 と同じ状態で `/map` を開く。パソコンの大きさと、スマホの大きさ（`Pixel 7`）の両方 | 地図の右下の出典の部品（`.maplibregl-ctrl-attrib`）が見えていて、畳まれておらず（ボタンを押さなくても文字が見える）、文字に `map-style.json` の `attribution`（「E2E の地図の出典」）が入っている | FR-014 |
| E2E-FT-08 | F7 | 拡大・移動（パソコン）: `/map` を開き、最初に読まれたタイルの `z` を記録する。① 拡大のボタンを押す。② 地図の上でマウスのホイールを回す。③ 地図をマウスでドラッグする | ①② 最初より大きい `z` のタイルが読まれる。③ 最初と違う `x`・`y` のタイルが読まれる。①〜③ のどれでも、場所を選んだときの確認の表示（「この場所に釣り場を登録しますか？」）が出ない（ドラッグは長押し・クリックにならない） | FR-014 |
| E2E-FT-09 | F7 | 拡大・移動（スマホ。`Pixel 7`）: ① 拡大のボタンをタップする。② 1 本指でドラッグする。③ 2 本指で広げる（ピンチ）。②③ は Chromium の開発者向けの仕組み（CDP の `Input.dispatchTouchEvent`）で指の動きを送る（要確認 C-F11） | ①③ 最初より大きい `z` のタイルが読まれる。② 最初と違う `x`・`y` のタイルが読まれる。どれでも、場所を選んだときの確認の表示が出ない | FR-014, NFR-007 |

- 偽物の応答は `shared/api.ts` の型に合わせて作る（型が変われば E2E の型チェックで気づく）。
- 出典の **出し方**（スタイルの `attribution` が、畳まれずに地図の右下に出ること）は E2E-FT-07 で確かめる（CX-6 の承認の条件。基本設計 §8）。本物の OpenFreeMap の出典の **文字**（「© OpenMapTiles Data from OpenStreetMap」など）は本物のスタイルでしか出ないので、ステージングで指示者が目で確かめる（U-05 の確認項目に足す）。あわせて、CSP（`public/_headers`）が付いた状態で地図が出ること、最初の中心とズームがセブ島の全体を見せること（C-F04・C-F10）も確かめる。
- Playwright の Chromium（画面を出さない動かし方）で WebGL が使えるかは要確認 C-F03。使えないときは、起動のオプション（`--use-gl=swiftshader` など）を `playwright.config.ts` で足す。それでも使えなければ、E2E-FT-01〜03・07〜09 をステージングでの確認に回し、PM に報告する（カバレッジの例外ではない。CX-6 の代わりの確かめ方の場所が変わるだけ）。E2E-FT-09 の ②③ だけが CDP で送れないとき（C-F11）は、①（ボタン）を CI に残し、②③ を U-05 の確認項目に回す。
- ログインした状態の E2E（U-05、`phase-integration-test`）の確認項目に、次を入れる: FR-001（ログイン後にタイムライン）、FR-010（投稿がすぐタイムラインに出る）、FR-014（本物のスマホの指で拡大・移動。E2E-FT-09 は Chromium で指の動きをまねたもの）、FR-020（登録した釣り場が地図に出て「未確認」と出る）、FR-032（非表示にした投稿がメンバーの画面に出ない）、上の出典と CSP。

## 7. カバレッジを 100% にする方法

- 対象: `worker/**/*.ts`（Worker の設定）と `src/**/*.{ts,tsx}`・`shared/**/*.ts`（画面の設定）。行・分岐・関数・文がすべて 100%（auth.md §7 と同じ）。
- 対象外にするのは、基本設計 §8 で承認された種類だけ:
  - CX-1: テストのファイル（`*.test.ts(x)`、`test/**`（`test/api-inventory.ts`・`test/feature-helpers.ts` を含む）、`e2e/**`（`e2e/fixtures/` を含む））
  - CX-3: `eslint.config.js`、`playwright.config.ts`、`vitest.*.config.ts`
  - CX-4: `migrations/meta/*.json`
  - CX-5: `migrations/0002_features.sql`
  - **CX-6: `src/map/MapCanvas.tsx` の 1 ファイルだけ**（`vitest.client.config.ts` の `exclude` に足す。#60）。条件（基本設計 §8）: ピンの色・GeoJSON への変換・押した場所の判定・長押しの判定は `spot-features.ts`・`pointer.ts` に出し、そちらは 100%。`MapCanvas.tsx` の中に `if` の判断を書かない（地図の出来事を受けて、判定の関数に渡し、結果の関数を呼ぶだけ）。代わりの確かめ方は E2E-FT-01〜03・07〜09（地図の表示・ピンから詳細へ・出典・拡大と移動。基本設計 §8 の CX-6 の行の「代わりの確かめ方」）
- **対象外にしない**: `src/pages/MapPage.tsx`（`MapCanvas` を偽物にして UT する）、`src/map/config.ts`・`spot-features.ts`・`pointer.ts`、`src/dialogs.ts`、`src/i18n/legal.ts`（値だけのファイルで、読み込むと全部の文が通る）。`istanbul ignore` は使わない。
- 書き方の工夫（100% にできない分岐を作らない）:
  - 判定はすべて引数で受ける小さな関数にする（`maxBodyBytes`、`diffSpotInfo`、`normalizeSnsUrl`、`manilaToday(now)`、`validate*(input, today)`、`spotIdFromFeatures`、`createMapPointer({ now, setTimer, clearTimer })`）。
  - **`IntersectionObserver`**: jsdom にはないので、UT で `globalThis.IntersectionObserver` を偽物にする場合と、消した場合の両方を通す（UT-FT-110）。
  - **`window.confirm`**: `src/dialogs.ts` に分け、画面の UT では `vi.mock` で偽物にする（UT-FT-112）。
  - **`lazy` の地図の画面**: `App` の UT で `/map` を開き、`MapCanvas` は `vi.mock` で偽物にする（`maplibre-gl` を jsdom で読み込まない）。
  - **D1 のエラー**: 新しいルートは `try/catch` を書かない（§2.5）ので、受け止めの分岐がない。`app.onError` の分岐は auth.md の UT-AU-059 で通っている。UT-FT-014 は全 API で 500 になることを確かめる。
  - **404 と 403・409 の区別の読み直し**（API-023・033・062・063）: 「行がある／ない」の両方を UT で通す（UT-FT-032・049・050・064〜066）。
  - **運営者とメンバーの分かれ道**（`canSeeHidden`）: API ごとに、メンバーと運営者の両方で呼ぶ UT を置く（UT-FT-023・025・046・047・064・065）。
  - `worker/db/schema.ts` の遅れて呼ばれる関数（外部キーの `references(() => …)` と `(t) => [...]`）は、auth.md と同じく `getTableConfig` で通す（UT-FT-001）。
- それでも 100% にできない箇所が出たら、implementer が `docs/test/coverage-exceptions.md` に起票し、指示者の許可が出るまで除外の設定を入れない（phase-implement スキル）。

## 8. 新しく必要なパッケージ（入れない。実装の PR で、指示者の承認のあとに入れる）

| パッケージ（npm の名前） | 入れる先 | 版 | 用途 | 費用・ライセンス |
|---|---|---|---|---|
| `maplibre-gl` | `apps/web` の `dependencies` | **入れる時点の最新の安定版を、固定の版（`^` なし）で入れる**（auth.md の `react-router` と同じ扱い）。本書の作成時はネットワークに接続していないため版を確かめていない（5 系以降の認識。要確認 C-F01） | 地図の描画（ADR-0004）。型定義も同じパッケージに入っている認識（`@types/…` は入れない。要確認 C-F01） | 0 円。OSS。ライセンスは BSD-3-Clause の認識（要確認 C-F01: 入れたあと `node_modules/maplibre-gl/package.json` の `license` と `LICENSE.txt`、依存するパッケージのライセンスを確かめ、PR の説明に書く） |

- **指示者の承認が要る**（新しいパッケージのため。§10.3 の J-1）。承認が出るまで PR-F7 は始めない（PR-F7 以外は `maplibre-gl` なしで進められる）。
  - **承認済み（2026-12-28 14:27 マニラ時間）**: 指示者が自分のメッセージで、「地図の部品 maplibre-gl を作業用のパソコンに入れてよいですか？」に「入れてよい」と答えた。PR-F7 で `maplibre-gl@6.23.1` を `apps/web` の `dependencies` に固定の版（`^` なし）で入れた（`pnpm --filter @fisherman/web add maplibre-gl@6.23.1`）。型定義は同じパッケージにある（`dist/maplibre-gl.d.ts`。`@types/…` は入れていない）。ほかのパッケージは足していない（依存として一緒に入ったのは 25 個。§10.1 C-F01）。
- 入れないもの: React 用の地図の部品（`react-map-gl` など。部品を増やさず、`MapCanvas.tsx` で MapLibre を直接使う）、日付のライブラリ（`shared/date.ts` で足りる）、無限スクロールのライブラリ（`IntersectionObserver` で足りる）、Turnstile（FR-041）。
- サービスではなく 0 円のライブラリなので、`service-research` スキルの対象外。OpenFreeMap（サービス）は ADR-0004 で調査済み。
- 大きさ: `maplibre-gl` は大きい（圧縮して数百 KB の認識）ので、地図の画面を開いたときに初めて読み込む（`lazy`。NFR-001・基本設計 §3.2）。画面のファイルは静的ファイルで、Worker の大きさ（C-06）には入らない。PR-F7 のビルドで、最初の画面のファイルに `maplibre-gl` が入っていないことを確かめる（`pnpm build` の出力の、ファイルごとの大きさ）。

## 9. 実装を小さな PR に分ける順番（1 PR = 1 タスク）

12/29 のうちに実装を終えられるよう、`shared/` と型と文言を先に入れ（F1・F2）、そのあとは API と画面を並べて進める。画面の UT は `src/api.ts` を偽物にするので、API の PR のマージを待たずに作れる（実際につないで動かすのは、API の PR のマージのあと）。

| 順 | PR（ブランチ名の案） | 対応する要件 ID | 作業範囲 | 完了条件 | 依存 |
|---|---|---|---|---|---|
| F1 | `feat/FR-020-features-schema` | FR-010, FR-020〜024, FR-030, FR-032, NFR-002, U-12 | §2.1 #1〜9・20・23（`requireAdmin` の 1 行）・24・25（F1 の分だけ）・26・27（`knownErrorCodes` の 1 行だけ）。テーブル 5 つ（`rate_limit` を含む）とマイグレーション、値の一覧、API の型（`ErrorCode` の `rate_limited` と、画面の `knownErrorCodes` の 1 行）、本文の大きさの上限（§2.4）、ID・続きの印・本文の読み取り・非表示を見られるか、`requireAdmin`、全 API の確認の UT と一覧（既存の 4 本の行） | UT-FT-001〜005・010〜015（既存の 4 本と `/api/admin/unknown`。UT-FT-014 は「使わない」行が既存の 4 本とちょうど一致することを確かめる書き方）・100・109。外部キーの `ON DELETE` が効くこと（C-F08。`rate_limit` の `CASCADE` も。`setRateLimit` は F3 で足すので、この UT では `rate_limit` の行を Drizzle の `insert` で直接入れる）。生成した SQL が §2.2 と一致（レビュー）。auth.md の UT がすべて通る。CI 成功、カバレッジ 100% | auth.md PR-6 |
| F2 | `feat/FR-021-shared-rules` | FR-010, FR-020〜024, FR-030, FR-043, NFR-002 | §2.1 #10〜16・27〜31・63。入力の規則（`shared/validation/`）、日付、SNS の URL、画面の API の関数（12 本）、文言（§4.8）と値の文言、`t` の置き換え、lint の禁止（HTML の差し込みと、JSX の文字の直書き）、E2E の API の偽物の共通の仕組み。共通の小さな判定（#64） | UT-FT-101〜108。CI 成功（lint の禁止が効く。既存の画面にも JSX の文字の直書きがないこと）、カバレッジ 100% | F1 |
| F3 | `feat/FR-020-spots-api` | FR-014, FR-020〜026, FR-032, NFR-002, U-12 | §2.1 #17・18・23（`/spots`）・24 に行を足す・25 に `setRateLimit`・`rateLimitCount`・`withAbortTrigger`・`beforeBatchDb` を足す・62・65。API-030〜034 と、変更履歴の行数の上限（§3.6） | UT-FT-006・007（変更履歴）・010〜014（釣り場の API の行）・019・020〜039。CI 成功、カバレッジ 100% | F1, F2 |
| F4 | `feat/FR-010-catches-api` | FR-010, FR-011, FR-013, FR-032, NFR-002 (2) | §2.1 #19・23（`/catches`）・24 に行を足す。API-020・021・023 | UT-FT-007（タイムライン・釣り場ごとの釣果）・010〜014（釣果の API の行）・040〜050。CI 成功、カバレッジ 100% | F1, F2（F3・F5 と並べて進める。F3 が作るファイルには頼らない） |
| F5 | `feat/FR-030-reports-admin-api` | FR-030, FR-032, NFR-002 (3)(4) | §2.1 #21〜23（`/reports`・`/admin`）・24 に行を足す。API-050・060・062・063（`requireAdmin` は F1 で入っている） | UT-FT-007（運営者の一覧）・010〜015（通報・運営者の API の行）・060〜066。CI 成功、カバレッジ 100% | F1, F2（F3・F4 と並べて進める。F3 が作るファイルには頼らない） |
| F6 | `feat/FR-013-timeline-screens` | FR-001, FR-010, FR-011, FR-013 | §2.1 #32〜40（`/`・`/catches/new`）。SCR-04・06・15、`HomePage` と、`src/api.ts` の `fetchHealth` とその UT を消す（P-F12。F2 から移した。auth.md §10.2 P-7 の宿題: 画面の API はすべて `request` を通し、401 で `/login`） | UT-FT-110〜115、E2E-FT-05。FR-001 の受入基準「ログイン後にタイムラインが表示される」を `App` の UT で（auth.md §9.1）。CI 成功、カバレッジ 100% | F2（実際に動かすのは F3・F4 のあと） |
| F7 | `feat/FR-014-map-screen` | FR-014, FR-020, FR-022, NFR-001, NFR-002, NFR-005, NFR-007 | `maplibre-gl` を入れる（**指示者の承認のあと**）。§2.1 #40（`/map`）・41〜48・60。SCR-05、HTTP ヘッダー、地図の E2E | UT-FT-120〜122、E2E-FT-01〜03・07〜09（出典・拡大・移動。CX-6 の承認の条件）。最初の画面のファイルに `maplibre-gl` が入っていない（ビルドの出力）。ライセンスの確認を PR の説明に書く（C-F01）。CI 成功、カバレッジ 100%（CX-6 は `MapCanvas.tsx` だけ） | F2、J-1 の承認（実際に動かすのは F3 のあと） |
| F8 | `feat/FR-021-spot-screens` | FR-020〜026 | §2.1 #40（`/spots/*`）・49〜52。SCR-07・08・09 | UT-FT-130〜133、E2E-FT-04。CI 成功、カバレッジ 100% | F2, F6（`CatchCard`・`usePagedList`・`LoadMore` を使う）。実際に動かすのは F3 のあと |
| F9 | `feat/FR-030-report-screens` | FR-030, FR-032, NFR-002 | §2.1 #35（変）・40（`/admin/reports`）・53〜56・61。SCR-10・14、通報のボタンと非表示の切り替えを SCR-04・07 につなぐ。UT の報告書 | UT-FT-140〜143。UT-FT-064・065 の残り（F3・F4 の API（API-020・021・023・030・032・034）で、非表示の間は出ないことの確かめ。§6.1 の注）を `worker/routes/admin.test.ts` に足して通る。`docs/test/ut-report-features.md` がある。CI 成功、カバレッジ 100% | F6, F8（実際に動かすのは F5 のあと） |
| F10 | `feat/FR-042-legal-pages` | FR-042, NFR-005 | §2.1 #57〜59。SCR-12・13 の本文 | UT-FT-150、E2E-FT-06。**文面を指示者が確認した記録**（`communication.md` §1 の形）。CI 成功、カバレッジ 100% | F2（JSX の文字の直書きを禁止する lint（#31）と、文言の仕組みを使うため。F2 のあとならいつでも）。文面は J-2 |

**12/29 の進め方の案**（PM が割り当てる）:

1. 朝: F1 → F2（F2 は F1 の型を使うので F1 のマージのあと。F1 は小さい）。並べて F10 の文面を指示者に確認してもらう（J-2）。J-1（`maplibre-gl`）の承認を頼む。
2. 昼: F3・F4・F5（API）と F6（画面）を 4 つ並べて進める。
3. 午後: F7（J-1 の承認のあと）・F8・F10（J-2 の文面の確認のあと。F2 はマージ済み）を並べて進める。F9 は F6・F8 のマージのあと。
4. 夕方: F9 と F10 のマージで、12/30 のステージングへのデプロイ（指示者の作業。マイグレーションの前の `d1 export`。HNS-032）に渡す。

**12/29 中に間に合わないとき**（PM が 12/29 の夕方の時点で決める）: **F9（SCR-10 の通報・SCR-14 の通報の一覧・非表示の切り替えの画面）を 12/30 の朝に回す**。理由: ① ほかのどの PR も F9 に頼らない（依存の最後）。② 3 名の限定公開で、通報と非表示は使う回数がいちばん少ない。③ API（F5）は 12/29 中に入るので、F9 は画面をつなぐだけで、12/30 の朝に入れても API の作りを変えない。そのときは、12/30 のステージングへのデプロイを F9 のマージのあと（12/30 の昼以降）にずらし、PM が指示者に伝える。F1〜F8・F10 は 12/30 に回さない（F1〜F8 は釣り場・釣果・地図の基本の機能、F10 は 12/31 の公開に要る規約のページ）。F9 も 12/30 の朝に間に合わないときは、12/31 の公開への影響を PM が指示者に伝える。

- **ぶつかりやすい所**: `worker/app.ts`（F1 が `requireAdmin` の 1 行を足し、F3〜F5 がそれぞれ 1 行足す）、`test/api-inventory.ts`（F1 が作り、F3〜F5 が行を足す。`worker/api-matrix.test.ts` は F1 のあと変えない）、`src/App.tsx`（F6〜F9 がルートを足す）。どれも隣り合う行を足すだけなので、あとからマージする PR が main を取り込んで直す（中身の判断は要らない）。`src/api.ts`・`src/i18n/messages.ts`・`shared/api.ts` は F1・F2 でまとめて入れるので、画面の PR どうしではぶつからない。
- **マイグレーションは F1 の 1 つだけ**にする（並べて進める PR がそれぞれマイグレーションを作ると、番号がぶつかるため）。あとの PR でテーブルを変えたくなったら、PM に相談する。
- どの PR も、本書と実装の差がないことをレビューで確かめる（phase-implement の出口条件）。要確認（§10.1）の結果で本書を直すときは、同じ PR に本書の改訂を入れる。
- J-1 の承認が 12/29 に間に合わないとき: F7 を除いて進める。地図の画面（FR-014）がないと、釣り場の登録（地図で位置を指定する FR-020）もできないので、12/31 の公開に影響する。PM が指示者に影響を伝える。

### 9.1 要件の追跡表（受入基準 → 確かめるテストと PR）

| 要件 ID | 受入基準（要件定義書） | 確かめるテスト | PR |
|---|---|---|---|
| FR-001 | ログイン後にタイムラインが表示される（auth.md §9.1 で本書に引き継いだもの） | UT-FT-111・115、U-05 の E2E | F6 |
| FR-010 | 必須項目が空・500 字超のときは投稿できず、理由が表示される。投稿はすぐタイムラインに出る | UT-FT-040〜043・105・113、U-05 の E2E | F2, F4, F6 |
| FR-011 | 他人の投稿は削除できない（API でも 403） | UT-FT-048〜050・112 | F4, F6 |
| FR-013 | 投稿が 50 件あるとき、最初の表示は 20 件で、下までスクロールすると次の 20 件が出る | UT-FT-044・110・111、E2E-FT-05 | F4, F6 |
| FR-014 | スマホで地図を拡大・移動でき、ピンから釣り場の詳細を開ける。出典の表示がある | UT-FT-120〜122、E2E-FT-01〜03（ピンから詳細）・07（出典の出し方）・08・09（拡大・移動）。本物の出典の文字と本物のスマホの指はステージング（§6.3 の注） | F7, U-05 |
| FR-020 | 登録した釣り場が地図に出る。料金・釣りの可否は「未確認」と表示される | UT-FT-020〜023・104・130・132、U-05 の E2E | F3, F7, F8 |
| FR-021 | 3 つの値から選べ、有料のときだけメモを入力できる | UT-FT-026・028・104・133 | F2, F3, F8 |
| FR-022 | 4 つの値から選べる。「禁止」の釣り場は地図のピンの色で区別できる | UT-FT-028・104・120・122・133 | F2, F3, F7, F8 |
| FR-023 | 未確認以外は情報源と確認日がないと保存できない。SNS は URL がないと保存できない。詳細で値の横に情報源と確認日が出る | UT-FT-026〜029・033・102・104・130・133 | F2, F3, F8 |
| FR-024 | 項目を 2 回変更すると、履歴に 2 行（変更前・変更後つき）が出る | UT-FT-006・026・030・031・033・034・036・131 | F3, F8 |
| U-12（基本設計の決定。要件ではない） | 変更履歴の行は 1 人 1 日 250 行まで。超える保存は全体を保存せず、429 と理由を出す | UT-FT-001（`rate_limit`）・019・036〜039・109・132・133 | F1, F3, F8 |
| FR-025 | すべての釣り場の詳細に注意書きが表示される | UT-FT-131 | F8 |
| FR-026 | SNS の値の横に「SNS の情報」と元の投稿へのリンク。押すと新しいタブで開く（E2E） | UT-FT-027・130、E2E-FT-04 | F3, F8 |
| FR-030 | 通報すると運営者が一覧で確認できる | UT-FT-060〜063・140・143 | F5, F9 |
| FR-032 | 非表示にした投稿は、運営者以外の画面にも API にも出ない | UT-FT-023・025・046・064〜066・141〜143、U-05 の E2E | F3〜F5, F9 |
| FR-042 | ログイン画面からリンクで開ける。文面は指示者が確認する | UT-FT-150、E2E-FT-06、J-2 の記録 | F10 |
| FR-043 | 画面の文言がコードに直接書かれていない（lint または UT で確認） | #31 の lint（`JSXText[value=/\S/]` の禁止。CI の lint で、F2 のあとのすべての画面の PR に効く）、UT-FT-108（値の文言がすべて辞書にある）。属性の文字はレビュー | F2（F6〜F10 は CI） |
| NFR-001 | タイムラインが 3 秒以内（LCP）。CPU 10ms | UT-FT-007、地図の `lazy`（F7 のビルドの確認）。LCP と CPU はステージング（FND-008・U-05） | F3〜F5, F7 |
| NFR-002 | (1) ログインなしで全 API が 401 (2) 他人の釣果の削除が 403 (3) 運営者の API が 403 (4) 運営者以外への応答に通報者の名前がない。入力はサーバーで検証 | (1) UT-FT-010・011 (2) UT-FT-049 (3) UT-FT-015 (4) UT-FT-062（運営者だけの API）・UT-FT-024・045（ほかの応答に名前・ID がない）。入力: UT-FT-021・028・041・061・066 | F3〜F5 |
| NFR-005 | 現在地を取らない。プライバシーポリシーに項目がある | `Permissions-Policy: geolocation=()`（F7。ステージングで確認）、位置情報の API を使うコードがない（レビュー）、UT-FT-150 | F7, F10 |
| NFR-006 | カバレッジ 100% | 各 PR の CI | F1〜F10 |
| NFR-007 | E2E をスマホの画面の大きさで実行して通る | E2E-FT-03 | F7 |

## 10. 要確認・未解決の一覧

### 10.1 要確認（PM・implementer が、入れた版の型定義と UT で確かめる。指示者の判断は不要）

| ID | 内容 | 本書の扱い |
|---|---|---|
| C-F01 | `maplibre-gl` の最新の安定版・ライセンス（BSD-3-Clause の認識）・依存するパッケージのライセンス・型定義が同じパッケージにあるか。設定の書き方: `attributionControl` を畳まない書き方（`{ compact: false }` の認識）、`map.on("load" / "error" / "click" / "touchstart" / "touchmove" / "touchend")`、`queryRenderedFeatures`、`getSource(...).setData`、`NavigationControl({ showCompass: false })`、部品の文字を日本語にする `locale`（拡大・縮小のボタンの名前。§4.8 の `mapZoomIn`・`mapZoomOut`）、CSS のパス（`maplibre-gl/dist/maplibre-gl.css`）、WebGL がないときに作成で例外を投げるか | §8。PR-F7 で入れた版で確かめ、PR の説明と本書に書く。書き方が違えば、同じ結果になる書き方に替える。**確かめた（PR-F7。入れた版 6.23.1）**: ① 版は指示者の承認の 6.23.1（固定）。② `package.json` の `license` は `BSD-3-Clause`。`LICENSE.txt` は MapLibre contributors の BSD-3-Clause で、同梱の第三者のコードとして mapbox-gl-js v1.13 以前（BSD-3-Clause、Mapbox）、glfx.js（MIT、Evan Wallace）、d3-color の一部（BSD-3-Clause、Mike Bostock）のライセンスの文が入っている。③ 一緒に入った依存 25 個のライセンスは、BSD-3-Clause 3・ISC 8・BSD-2-Clause 2・MIT 11・(MIT OR Apache-2.0) 1 で、どれも費用のかからない許可の広いライセンス（`node_modules` の各 `package.json` を読んで数えた）。④ 型定義は同じパッケージ（`dist/maplibre-gl.d.ts`。`exports` の `types`）。⑤ 書き方は型の確かめ（`pnpm typecheck`）で確かめた: `attributionControl: { compact: false }`、`map.on("load" / "error" / "styledata" / "click" / "touchstart" / "touchmove" / "touchend" / "touchcancel")`、`queryRenderedFeatures(四角, { layers })`、`getSource<GeoJSONSource>(id)?.setData(...)`、`NavigationControl({ showCompass: false })`、`locale` の鍵 `NavigationControl.ZoomIn`・`NavigationControl.ZoomOut`（あわせて `Map.Title` も `mapTitle` にした）、CSS は `maplibre-gl/dist/maplibre-gl.css`。⑥ WebGL2 がないとき、地図の作成（`new Map`）が例外を投げる（`dist/maplibre-gl.mjs` で `getContext("webgl2")` が空なら投げることを読んで確かめた）。⑦ 本書の想定になかったこと: Worker のファイルを `setWorkerUrl` で渡す必要がある（§2.1 #44 の ①・§4.7.3）。⑧ ビルドの最小化で、地図の画面のファイル（`MapPage-*.js`）から `maplibre-gl` のライセンスの注記（`@license` のコメント）が消える（Worker のファイルには残る）。BSD-3-Clause は配布物にライセンスの文を付ける条件があるので、扱いは §10.2 P-F16 |
| C-F02 | OpenFreeMap のスタイルの URL（`https://tiles.openfreemap.org/styles/liberty` の認識）と、スタイルが読みに行くホスト（タイル・文字・アイコン）がすべて `tiles.openfreemap.org` か | `src/map/config.ts`・§4.7.3 の CSP。PR-F7 で、OpenFreeMap の公式ページか、入れたあとにステージングのブラウザの通信の記録で確かめる。**PR-F7 では確かめられなかった**（作業の環境から `tiles.openfreemap.org` に接続できない）。ステージングで、ブラウザの通信の記録と CSP の違反の記録で確かめる（§6.3 の注の U-05 の確認項目） |
| C-F03 | CI の Playwright の Chromium（画面を出さない動かし方）で WebGL が使えるか | §6.3 の注。使えなければ起動のオプションを足し、それでもだめなら E2E-FT-01〜03・07〜09 をステージングに回す。**PR-F7 では確かめていない**（作業の環境に Playwright の Chromium がなく、E2E を動かしていない。型と lint だけ通した）。起動のオプションも足していない（確かめられない設定を入れないため）。CI で E2E-FT-01〜03・07〜09 が WebGL で落ちたら、この行の扱いのとおりにする |
| C-F04 | `@cloudflare/vite-plugin` の開発サーバーが `public/_headers` を付けるか。付けるとき、CSP（`script-src 'self'`）が開発用の埋め込みのスクリプトを止めないか | §4.7.3。止めるなら開発のときだけ付かない形を PM と決める。本番・ステージングで付くことはステージングで確かめる。PR-F7 でも未確認（開発サーバーを動かしていない）。**閉じた（PR-F7 のレビューの反映）: 開発サーバーでは付かない。CSP はステージングで確かめる**。入れた版 `@cloudflare/vite-plugin` 1.72.3 では、`_headers`・`_redirects` を開発サーバーで扱うのは実験的な設定 `experimental.headersAndRedirectsDevModeSupport` を有効にしたときだけで、既定では無効（`dist/index.d.mts` の `Experimental` の型と、`dist/index.mjs` の `getAssetsConfig` が、この設定がないときは `_headers` を読まずに返すことを読んで確かめた）。`vite.config.ts` はこの設定を使わないので、開発のときの埋め込みのスクリプトを CSP が止めることはない。本番・ステージングでは `dist/client/_headers` が付く（§6.3 の注の U-05 の確認項目） |
| C-F05 | D1 の `batch` が 1 つのトランザクションとして動く（途中の失敗で全部が戻り、batch の文の間にほかの要求の書き込みが入らない。同じ DB への batch は 1 本ずつ順に動く）こと。**本書の作りはこの前提に頼る**: 同時の編集の 409（§3.2）、変更履歴の行数の上限を同時の保存でも超えないこと（§3.6。各文の上限の条件が batch の中で同じ数を見る）、失敗のときに数え上げも戻ること。あわせて、UT のローカルの D1 で、テストの中から `CREATE TRIGGER`・`DROP TRIGGER` を実行でき、`RAISE(ABORT, …)` で batch の中の SQL を失敗させられること | §2.5・§3.2・§3.6。UT-FT-019（同時の保存で上限を超えない）・UT-FT-032（同時の編集の 409 と、履歴の行が 0 行）と UT-FT-036（batch が送られてから、トリガーで 2 つ目以降の SQL を失敗させたときに、1 つ目も残らない）で確かめる。トリガーが使えなければ、同じく「batch が送られてから D1 の中で失敗する」別の書き方（たとえば、テストの間だけ一時的に `NOT NULL` の列を足したテーブルに替える）を PM と決める。`prepare` で失敗させる書き方（`failingDb`）は batch が送られないので使わない。**確かめた（PR-F3。`worker/routes/spots.test.ts`）**: テストのローカルの D1 で `CREATE TRIGGER`・`DROP TRIGGER` を実行でき、`RAISE(ABORT, …)` で batch の 2 つ目以降の文を失敗させると、1 つ目の文も残らない（UT-FT-036 の ①〜③）。batch の直前にほかの要求の batch を確定させると、あとの batch の条件はその結果で判定される（UT-FT-019 ①②、UT-FT-032 ②）。3 本を `Promise.all` で同時に送っても 200 は 1 本だけ（UT-FT-019 ③） |
| C-F06 | SQLite の行の値の比べ方 `(created_at, id) < (?, ?)` で索引が使われるか | UT-FT-007 の `EXPLAIN QUERY PLAN`。使われなければ `created_at < ? OR (created_at = ? AND id < ?)` に替える。**確かめた（PR-F3。UT-FT-007 の変更履歴）**: `(changed_at, id) < (?, ?)` の続きの条件でも、`EXPLAIN QUERY PLAN` に `spot_change_spot_changed_idx` があり、`USE TEMP B-TREE` がない。行の値の比べ方のままでよい。**タイムライン・釣り場ごとの釣果も確かめた（PR-F4。`worker/routes/catches.test.ts` の UT-FT-007）**: 計画は `SEARCH catch_post USING INDEX catch_post_created_idx ((created_at,id)<(?,?))`・`SEARCH catch_post USING INDEX catch_post_spot_created_idx (spot_id=? AND (created_at,id)<(?,?))` で、`USE TEMP B-TREE` がない（メンバー・運営者、1 ページ目・続きの 8 通り）。行の値の比べ方のまま使う。**運営者の一覧（API-060）も確かめた（PR-F5。`worker/routes/admin.test.ts` の UT-FT-007）**: 1 ページ目は `SCAN report USING INDEX report_created_idx`、続きは `SEARCH report USING INDEX report_created_idx ((created_at,id)<(?,?))` で、結合（`spot`・`catch_post`・`user` 2 つ）はどれも主キーの索引の `SEARCH`、`USE TEMP B-TREE` はない |
| C-F07 | Hono 5.0.4 の `app.routes` に、`app.route()` で足した子のルートが `/api` を含む全体のパスで入るか（`routes: RouterRoute[]` があることは、2026-12-28 に別の作業ディレクトリの `node_modules/hono/dist/hono-base.d.ts` で確かめた） | UT-FT-010。**確かめた（PR-F1、コミット `3333d65`）**: `app.route("/me", meRoutes)` で足した子のルートが `/api/me`・`/api/me/onboarding` の全体のパスで `app.routes` に入り、UT-FT-010 で `API_INVENTORY` と一致した。F3〜F5 の `app.route()` も同じ形で入る |
| C-F08 | D1 が外部キーの制約を守らせること（`ON DELETE SET NULL`・`CASCADE` が効く） | §2.2。UT-FT-001 は定義だけを見るので、PR-F1 で `user` の行を消したときに `spot.created_by` が空、`catch_post` と `rate_limit` の行が消えることを UT に足す（FR-006 の手順の前提になるため）。**確かめた（PR-F1、コミット `3333d65`。`worker/db/schema.test.ts` の「UT-FT-001（C-F08）」）**: `user` の行を消すと、入力したメンバーなどの列が空になり、本人の `catch_post` と `rate_limit` の行が消え、ほかの人の行は残る。ない `user`・ない `spot` を指す行は入れられない。釣果のある釣り場は消せない（`spot_id` に `ON DELETE` を付けていないため。§2.2 のとおり） |
| C-F09 | `drizzle-kit generate --name features` でマイグレーションのファイルの名前を付けられるか | §2.2。**確かめた（PR-F1、コミット `3333d65`）**: `migrations/0002_features.sql` が生成され、`meta/_journal.json` の `tag` も `0002_features` になった |
| C-F10 | 地図の最初の中心とズーム（案: 緯度 10.35・経度 123.75・ズーム 8。セブ島の全体が見える認識） | `src/map/config.ts`。ステージングで指示者が目で確かめ、変えるときは値だけを直す |
| C-F11 | Playwright の Chromium で、CDP の `Input.dispatchTouchEvent` により 1 本指のドラッグと 2 本指のピンチを送れ、MapLibre がそれを移動・拡大として受けるか | §6.3 の E2E-FT-09。送れなければ ②③ を U-05 の確認項目に回し、①（拡大のボタン）は CI に残す。PR-F7 では未確認（C-F03 と同じ理由）。`e2e/map.spec.ts` の `swipe` で CDP の `Input.dispatchTouchEvent` を送る形にした |
| C-F12 | Workers Logs（`wrangler.jsonc` の `observability`）が記録する項目（IP アドレス・User-Agent が入るか）と、無料プランの保存の期間（3 日の認識） | 確かめた（2026-12-28、PM）。公式文書の Workers Logs の Limits（Maximum log retention period 7 days）と Observability の Pricing（Workers Free は Seven days of retention）で、無料プランも 7 日。§2.2・§4.9 を 7 日間に直した。IP アドレス・User-Agent が入るかは公式文書で読み取れないため、文は「含まれることがあります」のまま |
| C-F13 | 全角の英字のドメインの URL が、workerd とブラウザ（jsdom を含む）の `URL` で同じ形（`facebook.com`）に正規化されるか | §4.3・UT-FT-102。違えば、正規化の前に全角の英字を不可にするなど、画面とサーバーで同じ結果になる形にして本書を直す。**jsdom は確かめた（PR-F2。`shared/validation/sns-url.test.ts` は画面の UT の設定（jsdom）で動き、`https://ｆａｃｅｂｏｏｋ.com/x` が `https://facebook.com/x` になって通った）**。`shared/` の UT は workerd では動かないので、**workerd での確認は F3 の Worker の UT に足す**（UT-FT-027 に、全角の英字のドメインの URL を API-033 で保存すると `https://facebook.com/…` で保存される場合を足す）。**workerd も確かめた（PR-F3。UT-FT-027）**: API-033 で `https://ｆａｃｅｂｏｏｋ.com/groups/x` を送ると、`https://facebook.com/groups/x` で保存され、API-032 でも同じ値になった（jsdom と同じ結果。本書の直しは要らない） |
| C-F14 | SQLite（D1）の UPSERT を `INSERT ... SELECT ... WHERE ... ON CONFLICT (...) DO UPDATE` の形で書けること（`SELECT` に `WHERE` があれば、`ON CONFLICT` との読み違いが起きない認識）と、その文と `INSERT ... SELECT`・条件つきの `UPDATE` を Drizzle の `db.batch([...])` に並べられること（Drizzle で書けない文は、値を分けて渡す `sql` の書き方で書く）。各文の `meta.changes` を batch の結果から読めること | §3.6。UT-FT-019・036〜038 で確かめる。書けなければ、同じ結果（全部か何もないか、0 行で 429・409 を決める）になる書き方に替え、本書を改訂する。**確かめた（PR-F3）**: `INSERT ... SELECT ... WHERE ... ON CONFLICT (...) DO UPDATE` の形の数え上げは D1 で動く（UT-FT-039・037・038）。ただし drizzle-orm 0.45.4 の `db.batch([...])` は、`db.run(sql\`...\`)` の値つきの文を並べると `Cannot read properties of undefined (reading 'bind')` で失敗する（`SQLiteRaw` に `stmt` がない）。そのため、各文を `prepareStatement`（§2.1 #65）で D1 の文にして、D1 の `batch`（`env.DB.batch`）に直接並べる形に替えた（§2.5）。各文の `meta.changes` は D1 の結果から読める |

### 10.2 未解決の問題（PM の判断）

| # | 内容 | 本書の案 |
|---|---|---|
| P-F01 | 基本設計 §5.2 の索引との違い: `spot` の「非表示でないものの `created_at`」を作らない。`catch_post` の 2 つの索引を部分の索引（非表示でないもの）にせず、`id` を足す。`report` は (`created_at`, `id`) だけにし、`status`・`spot_id` の索引は FR-031 の PR で足す | 使う問い合わせに合わせた。`spot` の一覧は全部の行を読むので索引で減らず、書き込みが増えるだけ。運営者は非表示のものも同じ並びで見るので、部分の索引では使えない。`id` は同じ時刻の並びと続きの印のため。使わない索引は書き込みを増やすだけなので、使う PR で足す。基本設計の考え方（索引を使い、表全体を読まない）は変わらないので、`change-request` は出さない案。PM が違うと判断すれば基本設計の表に合わせる |
| P-F02 | 変更履歴の行数の上限（U-12 = A、1 人 1 日 250 行）を、FR-040 と一緒に後に回すか | **PM の判断（2026-12-28、版 0.2）: 後に回さない**。U-12 は指示者の決定（基本設計 版 1.0 の承認）で、CR-005 が後に回したのは FR-040 の回数の上限だけのため。`rate_limit`（基本設計 §5 の形、主キー `user_id`+`action`+`day`）を F1 で作り、`action` は `spot_change_rows` の 1 種類だけ使う。上限の仕組みは F3（釣り場の API）で作る（§3.6）。超えたときは、基本設計 §4.2・§7.5 のとおり 429 `rate_limited`（基本設計に記号があるので、`ErrorCode` に 1 つだけ足す。§4.5）。上限の確かめ方（版 0.3。再レビューの指摘）: batch の前に読む形は、同時に k 本の保存が来ると (k − 1) × 12 行まで超え、基本設計の「超える保存は全体を保存しない」に合わないので採らない。batch の各 `INSERT`・`UPDATE` に「今日の数 + n ≤ 250」の条件を付け、数え上げを batch の最後にする（§3.6）。`rate_limit` は最後の文でだけ変わるので、batch の中のどの文も同じ数で判定し、全部か何もないかになる。batch が 0 行のときだけ今日の数を読み、429 か 409 かを決める。C-F05（batch が 1 つのトランザクション）が前提 |
| P-F03 | SCR-14 の「対応状況の変更」（API-061）と API-060 の `status` の絞り込みは FR-031 なので作らない。通報はすべて「未対応」のまま | 運営者は非表示にすることで対応する。FR-030 の受入基準（運営者が一覧で確認できる）は満たす |
| P-F04 | 運営者の「非表示にする／表示に戻す」を、SCR-14 だけでなく SCR-04・SCR-07 にも出す（基本設計 §3.1 では SCR-14） | 通報のない投稿も非表示にでき、FR-032 を通報によらず確かめられるため。同じ API（API-062・063）を使い、増える部品は `VisibilityToggle` の 1 つだけ |
| P-F05 | 自由入力の「使えない文字」（§4.2.1）は、基本設計 §4.3 の規則にない | 表示名（auth.md P-6）と同じ考え方の、規則を狭める追加。複数行の項目では改行だけを許す。基本設計の変更としては扱わない案 |
| P-F06 | API-033 に `version` を足し、同時の編集を 409 にする（基本設計 §4.1 にない） | 変更履歴の「変更前」の値が正しいことを保つため。`conflict` は auth.md で足した記号 |
| P-F07 | 「未確認」のときの情報源など、入れられない項目に値があったら、黙って捨てずに 400 にする | 画面は欄を空にしてから送るので、通常は起きない。値が残っていることに気づかないまま保存されるのを避ける |
| P-F08 | D1 のエラーを、新しいルートでは受け止めず `app.onError` に任せる（`me.ts` はルートの中で受け止めて、決まった文とエラーの種類を出す） | 分岐を増やさず、ログに出すものを 1 か所で決めるため（§2.5）。ログからはどの API かが分からないが、基本設計 §7.4 の「パスの型」は Workers Logs の要求の記録で分かる認識 |
| P-F09 | 本文の大きさの上限を、API-021 で 8KB、API-033 で 16KB、API-050 で 4KB に広げる（§2.4） | auth.md §4.8 の「以後の機能」の行に従って決めた |
| P-F10 | SCR-07 は、保存した SNS の URL を表示の前にもう一度 `normalizeSnsUrl` に通し、通らない値はリンクにしない | DB を直接変えたときなどの二重の守り。保存の時点で確かめているので、通常は何も変わらない |
| P-F11 | 自分の投稿への通報と、同じ人の同じ対象への何度もの通報を止めない | 要件にない。回数の制限は FR-040 |
| P-F12 | `src/pages/HomePage.tsx` と `src/api.ts` の `fetchHealth` を消す（auth.md §10.2 P-7 の宿題） | 呼ぶ画面がなくなるため。`/api/health`・`/api/health/db`（API-090・091）は残す |
| P-F13 | 1 回の保存の変更履歴の行は同じ時刻で、並びが決まらない | 画面が、同じ時刻の行を項目の順に並べ直す。ページの境目で 1 回の保存が分かれることはありうる（50 件のうち、1 回の保存は最大 12 行） |
| P-F14 | 確認日・釣った日の年を 1900 以上にする（`Date.UTC` が 0〜99 年を 1900 年代として扱うため） | 規則を狭める追加。P-F05 と同じ扱い |
| P-F15 | テストの中の `login` ヘルパー（ログインして同意した状態にし、Cookie と `user.id` を返す）が、ルートの UT ごとに重なる（F4 のレビューの指摘、Minor） | **宿題**: F3・F5 のマージのあとで、`apps/web/test/auth-helpers.ts` の共通の関数にまとめる。今は直さない（並行する PR どうしで、同じファイルの取り合いにならないように） |
| P-F16 | ビルドの最小化で、画面のファイルからライセンスの注記のコメントが消える（PR-F7 で `maplibre-gl` の地図の画面のファイルを見て分かった。React など既存のパッケージも同じ扱いの認識）。`maplibre-gl` の BSD-3-Clause は、配布物（ブラウザに送るファイル）に著作権の表示とライセンスの文を付けることを条件にしている | **PM が決める**。案: ① Vite（rolldown）の出力の設定で、ライセンスのコメントを残す。② ビルドのときに、使っているパッケージのライセンスの文をまとめたファイルを出し、画面（利用規約のページなど）からリンクする。どちらも PR-F7 の範囲の外（ほかの画面のパッケージにも関わるため）。12/31 の公開の前に決める。**結論（PM の指示。PR-F7 のレビューの反映）**: パッケージを足さずに、次の 2 つを PR-F7 で入れた。① `vite.config.ts` の `build.rolldownOptions.output.comments.legal` を `true` にし、最小化してもライセンスの注記のコメント（`@license`・`/*!` など）を残す（Vite 8.4.5 は最小化のとき既定で `legal: false` にする）。React など既存のパッケージの注記も残る。② `vite.config.ts` の小さなプラグイン（`fisherman:maplibre-license`。画面の環境だけ）で、`node_modules/maplibre-gl/LICENSE.txt`（著作権の表示・条件・免責の全文。同梱の第三者のコードのライセンスの文も入っている）を、そのまま `dist/client/licenses/maplibre-gl.txt` に写す。地図の画面（SCR-05）に、そのファイルへのリンク（文言 `mapLicense`。パスは `src/map/config.ts` の `MAP_LICENSE_PATH`）を置き、画面からたどれるようにした。開発サーバーにはこのファイルがないので、リンクはビルドのあとで開ける。**確かめた**: `pnpm build` のあと、`dist/client/licenses/maplibre-gl.txt` が `node_modules/maplibre-gl/LICENSE.txt` と同じ（`diff` の差なし）。`dist/client/assets/MapPage-*.js` に `@license 3-Clause BSD. Full text of license: …/v6.23.1/LICENSE.txt` が 1 か所、`index-*.js` に `@license` が 23 か所（MIT 18・React 5）残る。ほかのパッケージのライセンスの文をまとめて出す ② の案（利用規約のページからのリンク）は、注記のコメントが残るので行わない |

### 10.3 指示者の判断が必要なこと

| ID | 内容 | 本書の案 |
|---|---|---|
| J-1 | **新しいパッケージ `maplibre-gl` を入れてよいか**（§8）。0 円の OSS（ライセンスは BSD-3-Clause の認識。入れたあと確かめて PR に書く）。版は入れる時点の最新の安定版を固定で。地図の画面（FR-014）と、地図で位置を選ぶ釣り場の登録（FR-020）に要る（ADR-0004 で MapLibre を使うことは承認済み。パッケージを入れることの承認） | 入れる。承認が出るまで PR-F7 を始めない。**承認済み（2026-12-28 14:27 マニラ時間）**: 指示者が自分のメッセージで、「地図の部品 maplibre-gl を作業用のパソコンに入れてよいですか？」に「入れてよい」と答えた。PR-F7 で 6.23.1 を固定の版で入れた（§8） |
| J-2 | **利用規約・プライバシーポリシーの文面**（§4.9 の案）。とくに次の 8 点: ① 退会・削除・問い合わせの連絡先を「招待を受けたときの連絡の方法」とする（リポジトリが公開なので、メールアドレスを文に書けない）、② 準拠法を日本の法律とし、裁判所を「運営者の住所地を管轄する地方裁判所」とする（運営者は日本在住。Q-021。住所を文に書かない書き方）、③ 地図を表示するときに OpenFreeMap へ IP アドレスなどが送られることを書く、④ 制定日を 2026-12-31 とする、⑤ 見える範囲（投稿と表示名は全メンバー、通報と通報した人の名前は運営者だけ）、⑥ 投稿の著作権は投稿した人に残し、本サービスの中での保存・表示だけを許可してもらう（退会後に残る釣り場の情報にも続く）、⑦ 釣りに行くときの安全は自己責任で、現地の規則を自分で確かめる、⑧ 退会後も釣り場・変更履歴・通報は名前なしで残り、Cloudflare の要求の記録が 7 日間残る（C-F12 で確かめた値） | 案のとおり。指示者が確認・修正した文だけを PR-F10 に入れ、確認の記録を PR に残す。**承認済み（2026-12-28 15:35 マニラ時間）**: 指示者がタスクのスレッドで、「PR #27 の利用規約とプライバシーポリシーの文面は、このままでよいですか？」に「同意した日時を足してよい」（選択肢の説明: プライバシーポリシーの 1 章に「利用規約に同意した日時」を足してからマージ）と答えた。§4.9 の文面（①〜⑧を含む）に、プライバシーポリシーの 1（取得する情報）へ「利用規約に同意した日時」（`user.terms_accepted_at`）を足したものが承認された。PR-F10 で、1 に足し、あわせて 3（使う目的）に「利用規約に同意したことの確認」、7（削除するもの）に「利用規約に同意した日時」を足して、1 と食い違わないようにした（§11 の 41） |
| ― | （参考。本書の判断ではない）ステージング・本番へのマイグレーションの適用（`0002_features.sql`）は、指示者が `d1 export` で書き出してから行う（HNS-032） | 12/30 のステージングのデプロイの手順に入れる |

## 11. レビュー記録

| # | 指摘 | 重要度 | 対応 | 確認者 |
|---|---|---|---|---|
| 1 | UT-FT-036: `failingDb` は `prepare` で例外を投げるので batch が送られず、C-F05（途中の失敗で全部が戻る）を試せない | Major | `withAbortTrigger`（`test/feature-helpers.ts`。#25）で、テストの間だけ `RAISE(ABORT)` のトリガーを作り、batch が送られてから D1 の中で失敗させる形に直した（API-031 の履歴の INSERT、API-033 の `spot` の UPDATE と最後の `rate_limit`）。C-F05 に、テストの D1 でトリガーが使えることの確認と、使えないときの扱いを足した | reviewer（2026-12-28、1 回目） |
| 2 | UT-FT-032: 「`version` 取得後に非表示」は API の SELECT で 404 になり、4 件目と同じなのに期待値が 409 | Major | batch の直前に非表示にする D1 の偽物（`beforeBatchDb`。#25）を使う場合を 409、要求の前に非表示にした場合を 404 に分けた。§3.2 に 404 と 409 の区別を書き、§2.6 の問い合わせの回数から、§3.2 にない「404・409 の区別の読み直し」を除いた（読み直しはしない） | reviewer（2026-12-28、1 回目） |
| 3 | §6.3: CX-6 の承認の条件（基本設計 §8）は E2E での出典の確認なのに、出典を E2E で確かめていない。拡大・移動の E2E もない | Major | `map-style.json` にラスターの `source` と `attribution` を入れ、タイルの偽物（`tile.png`）が `{z}/{x}/{y}` を記録する形にした（#47）。E2E-FT-07（出典が畳まれずに出る。パソコンとスマホ）・08（パソコンの拡大・移動）・09（スマホの拡大・移動。C-F11）を足し、§7・§9 F7・§9.1 FR-014 を直した。拡大のボタン（`NavigationControl`）を SCR-05 に足した | reviewer（2026-12-28、1 回目） |
| 4 | FR-043 の受入基準（画面の文言をコードに直接書かない）を lint で確かめていない | Major | #31 に `JSXText[value=/\S/]` を `no-restricted-syntax` で禁止する規則を足し（`apps/web/src/**/*.tsx`、テストを除く）、§9.1 に FR-043 の行を足した。属性の文字はレビューで確かめると書いた | reviewer（2026-12-28、1 回目） |
| 5 | §9: F4・F5 が F3 の作る `test/api-inventory.ts`・`worker/api-matrix.test.ts` に頼るのに、並べて進める形になっている | Major | 2 つを F1 で作る形に直した（既存の 4 本の行で UT-FT-010〜015 をすべて書き、F3〜F5 は一覧に行を足すだけ）。F1 で UT-FT-015 を確かめられるように、`requireAdmin`（#20）と `app.ts` の 1 行も F1 に移した。UT-FT-014 は「本書のテーブルを使わない API は、偽物の D1 でもふだんと同じ」も確かめる形にした（§2.1 #20・22〜24・26、§9） | reviewer（2026-12-28、1 回目） |
| 6 | U-12（変更履歴の行数の上限 1 人 1 日 250 行）は指示者の決定なので、FR-040 と一緒に後に回せない | Major | PM の判断（2026-12-28）のとおり、FR-040 の回数の上限は後に回したまま、U-12 だけを F3 で作る。`rate_limit`（主キー `user_id`+`action`+`day`）を F1 で作り、`action` は `spot_change_rows` だけ（§2.2）。超えたときは基本設計 §4.2・§7.5 のとおり 429 `rate_limited`（基本設計に記号があるので `ErrorCode` に 1 つ足す。§4.5）。仕組みを §3.6 に書き（#62 `worker/lib/rate-limit.ts`）、§1・§2.3・§2.6・§3.1・§3.2・§4.4・§4.7・§4.8・§5 を直した。P-F02 を書き直し、UT-FT-037〜039 を足し、UT-FT-020・026・032・036・132・133 に回数の確かめを足した | reviewer（2026-12-28、1 回目）、PM の判断（2026-12-28） |
| 7 | §4.9 プライバシーポリシーの 7: 退会後も釣り場・変更履歴・通報が名前なしで残ること（U-02）が書かれていない | Major | 7 に、削除するもの（メールアドレス・アカウント ID・表示名・釣果・ログインの情報）と、退会後も名前なし（「退会したメンバー」）で残るもの（釣り場・変更履歴・通報）を書いた。規約の 5（利用の許可）からも参照した | reviewer（2026-12-28、1 回目） |
| 8 | §2.6: 主キーが文字のテーブルの自動の索引が、書き込みの見積りにない | Minor | §2.2 に自動の索引を書き、§2.6 の書き込みの表に主キーの索引の 1 行を足して計算し直した（通常 735 行/日・0.7%、多め 3,690 行/日・3.7%、安全側 7.4%） | reviewer（2026-12-28、1 回目） |
| 9 | 運営者向けの `hidden` が「釣果か釣り場のどちらか」で、釣り場だけが非表示の釣果に「表示に戻す」を出しても何も変わらない | Minor | API-020 に `spotHidden` を足し、`hidden` は釣果そのものの状態にした。API-060 の `targetState` も対象そのものの状態にし、`spotHidden` を足した（§4.6.1・§4.6.5）。画面は `hidden` で切り替え、`spotHidden` は「釣り場が非表示」の印で示す（§4.7.2・§4.8 の `spotHiddenBadge`）。UT-FT-046・062・141・143 を直した | reviewer（2026-12-28、1 回目） |
| 10 | UT-FT-007: 索引の順に読む計画も `SCAN … USING INDEX` と出るので、「`SCAN` がない」では判定できない | Minor | 「索引の名前があり、かつ `USE TEMP B-TREE` がない」で判定すると直した | reviewer（2026-12-28、1 回目） |
| 11 | UT-FT-102: 日本語のドメイン（IDN）の URL がない | Minor | 日本語のドメイン（`xn--` の形になり不可）と、全角の英字のドメイン（`facebook.com` に正規化されて通る）の場合を足した。後者の動きを要確認 C-F13 に入れた | reviewer（2026-12-28、1 回目） |
| 12 | `wrangler.jsonc` の `observability`（Workers Logs）が有効なのに、「IP アドレス・ブラウザの情報を保存しない」と書いている | Minor | §2.2 とプライバシーポリシーの 2 に、D1 には保存しないが、Cloudflare の要求の記録が短い期間（3 日の認識）残ることを書いた。記録の項目と期間を要確認 C-F12 に入れ、J-2 の ⑧ にした | reviewer（2026-12-28、1 回目） |
| 13 | 規約の案に、見える範囲・投稿の利用の許可・釣行の安全・管轄の裁判所がない | Minor | 規約の案に 4（見える範囲。通報と通報した人の名前は運営者だけ）・5（著作権は投稿した人に残し、本サービスの中での保存・表示を許可してもらう）・7（安全は自己責任で、現地の規則を自分で確かめる）・11（運営者の住所地を管轄する地方裁判所）を足し、番号を振り直した。J-2 に ⑤〜⑦ を足した | reviewer（2026-12-28、1 回目） |
| 14 | E2E: 偽物を決めていない `/api/**` の要求が、本物のサーバーに届いて通ってしまう | Minor | E2E の API の偽物を `e2e/fixtures/mock-api.ts`（#63。F2）にまとめ、偽物を決めていない要求を記録して止め、テストの終わりに記録が 0 件であることを確かめる形にした（§6.3）。E2E-FT-06 は本物の Worker に送る例外と書いた | reviewer（2026-12-28、1 回目） |
| 15 | PR-6（`feat/FR-004-welcome`）でマージする予定の変更（知らないパスに `RequireOnboarding` を付けた。auth.md 版 0.13）と、本書のルーティングに矛盾がないか | ―（確認の依頼） | PR-6 の `src/App.tsx` と auth.md §4.6 を読んで確かめた。矛盾はない。本書の「`RequireOnboarding` をまとめて付ける」は、`MemberLayout` の下のパスのない枠のルートにし、その下に `/`・本書のルート・`*` を置き、`/welcome` だけを枠の外に残す形だと §4.7.1 に書いた（動きは PR-6 と同じで、UT-AU-119・124 は変えずに通る）。`RequireAdmin` の `notFound` が `*` と同じ見え方になることも書いた | PM（2026-12-28、確認の依頼） |
| 16 | §3.6「同時の保存」・§2.6・P-F02: batch の前に読んで判定する形では、同時に k 本の保存が来ると (k − 1) × 12 行まで超え、基本設計の「超える保存は全体を保存しない」（U-12 は指示者の決定）に合わない | Major | batch の前の読み込みをやめ、batch の各 `INSERT`・`UPDATE` に上限の条件 `withinLimitSql`（今日の数 + n ≤ 250）を付ける形にした。`rate_limit` は batch の最後の文でだけ変わるので、batch の中のどの文も同じ数で判定し、全部か何もないかになる。API-031 は最初の `INSERT` が 0 行なら 429、API-033 は `UPDATE` が 0 行のときだけ今日の数を 1 回読んで 429 か 409 かを決める（両方なら 429）。C-F05 に「本書の作りは batch が 1 つのトランザクションとして 1 本ずつ動くことに頼る」と書き、書き方の要確認を C-F14 に足した。同時の保存の UT-FT-019 を足し、問い合わせの回数（API-033 は最大 18 回のまま、API-031 は 5 回）・読み取りの行数（API-033 は 32 行、合計 4.3 万行/日・0.87%）・CPU の見積りを直した（§2.1 #62、§2.3・§2.5・§2.6・§3.1・§3.2・§3.6・§4.4、P-F02） | reviewer（2026-12-28、2 回目） |
| 17 | `shared/api.ts` の `ErrorCode` に F1 で `rate_limited` を足すと、`src/api.ts` の `knownErrorCodes`（`Record<ErrorCode, true>`）が型の確かめで失敗するのに、F2 に置いている | Minor | `knownErrorCodes` の 1 行と、その UT（UT-FT-109。429 の `rate_limited` が `ApiError` の `code` になる）を F1 に入れた（§2.1 #4・#27、§6.2、§9 F1、§9.1 U-12） | reviewer（2026-12-28、2 回目） |
| 18 | UT-FT-037: 「今日 245 の人が古い `version`（409）」は、変える項目の数によっては上限にも当たり 429 になる | Minor | 変える項目を 1 項目と書いた（245 + 1 で上限の内側なので 409）。あわせて、12 項目で古い `version` の場合（上限と `version` の両方に当たる → 429）を足した | reviewer（2026-12-28、2 回目） |
| 19 | §9: F1 が大きい（F3 だけが使う UT のヘルパーを含む）。F10 の依存に F2（lint・文言の仕組み）がない。12/29 中に間に合わないときの扱いがない | Minor | `withAbortTrigger`・`beforeBatchDb`・`setRateLimit` を F3 に移した（§2.1 #25。F1 の C-F08 の UT は `rate_limit` の行を直接入れる）。F10 の依存に F2 を書いた。12/29 中に間に合わないときは F9 を 12/30 の朝に回すと決め、理由（ほかの PR が頼らない・限定公開で使う回数が少ない・API は 12/29 に入る）と、ステージングへのデプロイをずらすことを書いた | reviewer（2026-12-28、2 回目） |
| 20 | UT-FT-014: F1 の時点で「本書のテーブルを使う API」の行が 0 件のとき、空の配列の `it.each` の書き方が決まっていない | Minor | 空のときは `it.each` を呼ばず、「使う行が 0 件である」ことを確かめる UT を 1 件作り、1 件以上なら `it.each` にする形に決めた（テストのファイルの中の分かれなので、F3〜F5 でファイルを変えずに切り替わる）。行の印の正しさは、印を間違えると期待値が合わず失敗することで確かめると書いた | reviewer（2026-12-28、2 回目） |
| 21 | UT-FT-014: F1 の「本書のテーブルを使う行が 0 件である」の UT は、`it.each` を呼ぶかの分かれの条件と同じことを見るだけで必ず通り、何も確かめていない | Minor | 分岐なしで常に、「使わない」行の ID の一覧が既存の 4 本（API-010・011・090・091）とちょうど一致することを確かめる形に替えた（§6.1 UT-FT-014・§9 F1）。F3〜F5 で足す API はどれも本書のテーブルを使うので、このファイルを変えずに通り続ける。PR-F1（コミット `3333d65`）の `worker/api-matrix.test.ts` は版 0.3 の書き方なので、F1 のブランチで直す（PM が implementer に頼む） | reviewer（2026-12-28、最終レビュー） |
| 22 | #25・UT-FT-019: `beforeBatchDb` の `hook` を何回呼ぶか、`hook` の中で送る要求 2 がどの D1 を使うかが書かれていない（要求 2 の batch でも `hook` が動くと、入れ子になって期待値が合わない） | Minor | `hook` は最初の `batch` で 1 回だけ呼び、2 回目からはそのまま本物の `batch` を呼ぶ、要求 2 は偽物ではなく本物の D1（`env`）で送る、と書いた（§2.1 #25・§6.1 UT-FT-019） | reviewer（2026-12-28、最終レビュー） |
| 23 | §9 の 12/29 の進め方に F10 がない（手順 1 で文面の確認を頼むだけ） | Minor | 手順 3（午後）に、J-2 の文面の確認のあと F10 を F7・F8 と並べて進めると書き、手順 4 を F9 と F10 のマージにした | reviewer（2026-12-28、最終レビュー） |
| 24 | PR-F1 の実装（ブランチ `feat/FR-020-features-schema`、コミット `3333d65`）で本書に足したものの書き戻し | ―（実装の結果） | テストのヘルパー `insertUser`・`userIdOf`・`featureRowsSnapshot`・`touchesFeatureTables`・`FEATURE_TABLES`（#25）、`test/api-inventory.ts` の列 `beforeOnboarding`・`body` と `isWrite`（#24）、型 `SpotInfoInput<S>`・`ReportTargetState`（#4）、`decodeCursor` が `{ at, id }` を返すこと（#7・UT-FT-004）、`shared/domain.test.ts`（#3・UT-FT-100。§9 F1 の完了条件にも足した）を書いた。要確認 C-F07・C-F08・C-F09 を確かめた結果を §10.1 に書いた | PM（2026-12-28、PR-F1 の結果） |
| 25 | PR-F1 のレビュー: UT-FT-013 は運営者用の書き込みの行もメンバーで呼ぶので、違う `Origin` の 403 が `requireAdmin` の 403 でも通り、`Origin` の確かめが抜けても見つからない。UT-FT-011 は `/api/admin/*` の知らないパスをログインなしで呼んでおらず、401 が `requireAdmin` より先に返る順番が固定されていない。UT-FT-014 は版 0.3 の書き方のまま | ―（実装の直し） | `worker/api-matrix.test.ts` を直した。UT-FT-013 は行の `admin` の印で運営者／メンバーを選んで呼ぶ（F1 では運営者用の行は 0 件。`PATCH /api/admin/unknown` を一時的に足して、運営者で 403・415・413 になることを手元で確かめた）。UT-FT-011 は `unknownAdminRows`（`GET`・`PATCH /api/admin/unknown`）を一覧に加え、書き込みの 4 通りでも呼ぶ。UT-FT-014 は版 0.4 のとおり、分岐なしで「使わない」行が既存の 4 本とちょうど一致することを確かめ、「使う」行が 1 件以上のときだけ `it.each` を呼ぶ。§6.1 の UT-FT-011・013 の行を実装に合わせて直した | PM（2026-12-28、PR-F1 のレビュー） |
| 26 | PR-F2 のレビュー（ブランチ `feat/FR-021-shared-rules`）: ① `fetchHealth` を F2 で消すと書いているが、`HomePage`（F6 で消す）が使っている。② `shared/validation/fields.ts` が §2.1 にない。③ C-F13 の workerd での確認の場所がない。④ lint がオブジェクトのプロパティの `innerHTML`・`outerHTML` と JSX の展開の `dangerouslySetInnerHTML` を止めない。⑤ `src/api.ts` のパスの ID が `..` だとパスが変わる。⑥ 変更履歴の項目の名前 `changeFishingNote` が §4.2.2 の項目の名前（釣りの可否の内容）と違う | Minor（6 件） | ① `fetchHealth` とその UT を消すのを F6 に移した（§2.1 #27・#38、UT-FT-107、§9 F2・F6）。② §2.1 に #64 を足した。③ C-F13 に jsdom で確かめた結果と、workerd では F3 の UT-FT-027 で確かめることを書き、UT-FT-027 に全角の英字のドメインの URL を足した。④ #31 の lint に `ObjectExpression > Property` の `key.name`・`key.value` で `innerHTML`・`outerHTML`・`dangerouslySetInnerHTML` を止める規則を足した（`Object.assign(el, { innerHTML })`・`{ "innerHTML": x }`・`{ ["outerHTML"]: x }`・`<div {...{ dangerouslySetInnerHTML }} />`・`const props = { dangerouslySetInnerHTML }` を一時ファイルで止まることを確かめた。分割代入 `const { textContent } = el` は止まらない）。⑤ パスの ID を `isUuidString` で確かめ、形が違えば送らずに 404 `not_found` の `ApiError`（失敗した Promise）にした（§2.1 #27、UT-FT-107）。⑥ 「釣りの可否の内容」に直した（§4.8） | PM（2026-12-28、PR-F2 のレビュー） |
| 27 | PR-F3 の実装（ブランチ `feat/FR-020-spots-api`）で分かったことと、設計からの変更 | ―（実装の結果） | ① drizzle-orm 0.45.4 の `db.batch` が `db.run(sql)` の値つきの文で失敗するので、D1 の `batch` に直接並べる形にし、文を作る `prepareStatement`（#65 `worker/lib/d1-statement.ts`）を足した。それに合わせて `countSpotChangeRows` は `db` を受けず、数え上げの文の `SQL` を返す形にした（#62・§2.5・C-F14）。② `diffSpotInfo` の比べる値の形と、それを作る 2 つの関数を #17 に、`spotChangesQuery`・`SPOT_CHANGES_PAGE_SIZE` を #18 に、`rateLimitCount` を #25 に書いた。③ API-033 の履歴の `changed_at` は、新しい `updated_at` と同じ値にした（§3.2）。④ API-033 の確かめる順番は、パスの ID の形（404。D1 を読まない。§2.3）を規則（400）より先にした（§4.4 の順番の前に、D1 を読まない確かめを置いた）。⑤ C-F05・C-F06・C-F13・C-F14 を確かめた結果を §10.1 に書いた。UT-FT-037 の「1 項目の古い `version`」は、料金が `free`・`sign`・確認日ありの釣り場の確認日の 1 項目だけを変える形にした（未確認から 1 項目だけは変えられないため） | implementer（2026-12-28、PR-F3） |
| 28 | PR-F3 のレビュー（ブランチ `feat/FR-020-spots-api`）: ① API-033 で `version` が 8.64e15 を超えると `new Date` が不正になり、D1 に `NaN` が渡る。② `spots.test.ts` の今日・昨日・明日をモジュールを読むときに 1 回だけ作っていて、フィリピン時間の 0 時をまたぐと落ちうる。③ UT-FT-036 ②③ が本文の `code` とログを確かめていない | Minor | ① §4.2.3 の `version` の規則に上限 `MAX_SPOT_VERSION`（8.64e15 − 1）を足した（`shared/validation/spot.ts`。超えると 400 `invalid_input`）。UT-FT-028 に `Number.MAX_SAFE_INTEGER`・8.64e15、UT-FT-029 に上限ちょうど（409）、UT-FT-104 に境界を足した。② 各テストの前（`beforeEach`）に作り直す形にした。③ ①と同じく `code` が `internal`、ログが `"unexpected error"` 1 回であることを確かめた | reviewer（2026-12-28、PR-F3） |
| 29 | PR-F4 の実装（ブランチ `feat/FR-010-catches-api`）で本書に足したもの | ―（実装の結果） | ① §2.5: Drizzle の `insert().select()` は、`sql` の値に `.as("列の名前")` の別名がないと型の確かめで失敗するので、別名を付けると書いた。② §4.6.1: API-020 の確かめる順番（`cursor` → `spotId` の形 → 釣り場）と、空のクエリの値の扱い（`?cursor=` は 400、`?spotId=` は 404）を決めた（本書に書いていなかった）。③ C-F06 を確かめた結果を書いた。④ UT でメンバーと運営者を同じテストでログインさせるため、`worker/routes/catches.test.ts` の中に Google の `sub` を分ける小さなヘルパー（`login`）を置いた（F3・F5 と同時に進めるので `test/` の共通のヘルパーは変えていない） | implementer（2026-12-28） |
| 30 | PR-F5 の実装（ブランチ `feat/FR-030-reports-admin-api`）で決めたこと・できなかったこと | ―（実装の結果） | ① API-062・063 の確かめる順番を「本文の規則（400）→ パスの ID の形（404）→ 更新」と決めて §4.6.6 に書いた（設計に順番がなかった）。② UT-FT-064・065 の、F3・F4 の API（API-020・021・023・030・032・034）での確かめは、F5 のブランチにそれらのルートがないので書けず、D1 の行・API-050・API-060 で確かめた。残りは F3・F4・F5 のマージのあとに足す（§6.1 の注。PM が割り当てる）。③ C-F06 を運営者の一覧で確かめた結果を §10.1 に書いた。④ `?cursor=`（空）も形の違う続きの印として 400 にした（§4.1 のとおり。画面は空を送らない） | implementer（2026-12-28、PR-F5） |
| 31 | PR-F5 のレビュー: UT-FT-064・065 の残り（F3・F4 の API で、非表示の間は出ないことの確かめ）を足す PR が決まっていない（§6.1 の注は「PM が割り当てる」だけ） | Minor | §9 の F9 の完了条件に足した（F9 は F3〜F5 のあとに動かすため）。§6.1 の注も F9 で足すと直した | reviewer（2026-12-28、PR-F5） |
| 32 | PR-F6 の実装（ブランチ `feat/FR-013-timeline-screens`）で決めたこと・本書に足したことの書き戻し。あわせて PR-F2 のレビューの Minor（lint がテンプレート文字列のキー `` { [`innerHTML`]: x } `` を止めない） | ―（実装の結果）、Minor 1 件 | ① `usePagedList` の形（`Page<T>`・`status`・`hasMore` の意味・読み込み中の 2 回目を送らない・読み直しの前の結果を捨てる）を #33 に書いた。② `LoadMore` は読めなかったときに自動で押さない（失敗の要求を繰り返さないため）と #34・§4.7.2 に書いた。③ 削除の文言の出し方（200・404 は一覧の `role="status"`、403・そのほかはカードの中）を #35・§4.7.2 に書いた。④ SCR-06 は非表示の釣り場を選択肢に入れない（§4.6.2 で運営者も投稿できないため）、API-030 の読み込み中と失敗の表示を §4.7.2 に書いた。⑤ SCR-15 のメニューは同意済みのメンバーだけに出すと #39・§4.7.2 に書いた。⑥ `HomePage` だけが使っていた文言 5 つも消したと #38 に書いた（E2E-AU-01 の「データの部品が出ない」の確かめは、タイムラインの見出しが出ないことに替えた）。⑦ lint に `key.quasis.0.value.raw` を見るセレクターを足した（#31。一時ファイルで `innerHTML`・`outerHTML`・`dangerouslySetInnerHTML` の 3 つが止まり、`textContent` と `` `inner${x}` ``（式を含むキー。静的には分からない）は止まらないことを確かめた）。どれも設計の動き（API・保存・権限）は変えない | implementer（2026-12-28、PR-F6） |
| 33 | PR-F6 のレビュー（ブランチ `feat/FR-013-timeline-screens`）: ① 削除でボタンがカードごと消え、フォーカスが body に落ちる。② 続けて 2 件消すと、同じ「削除しました。」が読み上げられないことがある。③ SCR-06 の数の欄に読めない値（「1e」など）を入れると、何も言わずに数なしで投稿される。④ 長い URL がスマホの幅からはみ出す（`CatchCard` と釣り場の名前）。⑤ `/catches/new?spotId=` からヘッダーで `/catches/new` に移ると前の値が残る。⑥ `LoginPage.test.tsx` の `health-status` がないことの確かめは、部品がなくなって必ず通る。⑦ §5 の API-021 の 400 の文言が §4.7.2 の `errorInvalidInput` と違う | Minor（7 件） | ① SCR-04 の `role="status"` の枠を `tabIndex=-1` にし、一覧から消したらフォーカスを移す（§4.7.2）。② 文言を、何回目かを `key` にした要素に入れて入れ替える（§4.7.2）。③ 数の欄の `validity.badInput` を見て、`NaN` として規則に渡し `fieldInvalidCount` を出す（§4.7.2）。④ `CatchCard` の全体に `overflow-wrap: anywhere`（釣り場の名前・本文に効く。§4.7.2）。⑤ `/catches/new` の画面に `useLocation().search` を `key` に付ける（§4.7.1）。⑥ ボタンとリンクがちょうど「Google でログイン」と 2 つのリンクだけで、一覧（`article`）がないことを確かめる形に替えた。⑦ §5 を SCR-06 は `errorInvalidInput` と直し、同じ食い違いのあった §4.2.4 の `spotId` の行も直した。UT は UT-FT-111〜113・115 に足した。どれも設計の動き（API・保存・権限）は変えない | implementer（2026-12-28、PR-F6 のレビュー） |
| 34 | PR-F8 の実装（ブランチ `feat/FR-021-spot-screens`）で決めたこと・設計からの変更 | ―（実装の結果） | ① SCR-08: 地図の画面（F7）は地図の部品の導入が承認待ちでまだないが、設計に地図なしで位置を選ぶ代わりがなかった（`lat`・`lng` がなければ文言と地図へのリンクだけ）。そのままでは釣り場を登録できないので、緯度・経度を入力欄にし、`?lat=&lng=` を初めの値にした（F7 は選んだ位置を `?lat=&lng=` で渡すだけでつながる。地図の部品は入れていない）。位置の欄の文言を 5 つ足した（§4.8）。UT-FT-132 を直した。`/spots/new` は `?lat=&lng=` を `key` にして作り直す（§4.7.1）。② SCR-09: 「`unknown` 以外にしたら確認日の初めの値を今日にする」は、確認日が空のときだけ今日にすると決めた（入っている日付は消さない）。メモ・内容を入れられない値にしたときは、メモ・内容を空にする（押せない欄に値が残ると `not_allowed` で保存できないため）。情報源の選択肢の初めの文言 `sourcePlaceholder` を足した。③ SCR-09 の `changed: 0` の「変更はありません」は、移るときの `state` に印を付け、SCR-07 が出す形にした（設計は「出してから移る」で、出し方が決まっていなかった）。SCR-07 は出したら履歴の印を消す（再読み込みや戻る操作でまた出さない）。④ SCR-07: この釣り場の釣果が 0 件のときの文言（設計になかった）は `timelineEmpty` を使う。変更履歴の値の一覧の文字への置き換えは、値の一覧にない記号（DB を直接変えたなど）をそのまま文字で出す。版の番号は変えない | implementer（2026-12-28、PR-F8） |
| 35 | PR-F9 の実装（ブランチ `feat/FR-030-report-screens`）で決めたこと・設計からの変更 | ―（実装の結果） | ① SCR-10: `ReportDialog`（#53）は「通報」のボタンと送れたときの `role="status"` の枠も持つ形にした（閉じたときに開いたボタンへフォーカスを戻すため）。ボタンは開閉を切り替え（`aria-expanded`）、枠は最初に開いたときに置き、開き直すと文言と入力を消す。規則に合わないときのフォーカスの先（理由 → メモ）、対象の形が違うときの `reportTargetGone`、5xx の `errorUnknown` を §4.7.2 に書いた。② `VisibilityToggle`（#54）は運営者でなければ何も描かない形にし、失敗の文言（404・403・そのほか）を §4.7.2 に書いた（設計は 5xx だけ）。③ SCR-07: 運営者が釣り場を切り替えたら、読み終えた釣果の `spotHidden` を釣り場の今の状態にそろえる（その釣り場の釣果だけの一覧なので、読み直さずに済む）。④ SCR-14: 1 行の表示の形を決め、文言を 2 つ（`adminReportMemo`・`adminCatchAuthor`）足した（§4.8）。対応状況は出さない（FR-031）。⑤ UT-FT-064・065 の残りを `worker/routes/admin.test.ts` に足した（§6.1 の注）。⑥ レビューの Minor（SCR-07 の行と本表の 34 の③に「出したら履歴の印を消す」がない）を直した。版の番号は変えない | implementer（2026-12-28、PR-F9） |
| 36 | PR-F9 のレビュー（ブランチ `feat/FR-030-report-screens`）: ① `ReportDialog` で、送っている間でも「通報」のボタンや Esc で囲みを閉じられ、失敗の文言が見えないまま消える（開き直した囲みも閉じる）。② 運営者が非表示の釣り場・釣果（`hidden`・`spotHidden`）を見ていても「通報」が出て、押すと 400。③ SCR-07・SCR-04 で釣り場の「通報」と各釣果の「通報」が同じ名前で並び、読み上げで何を通報するのか分からない。④ UT の報告書の件数を、直したあとの `pnpm test` に合わせる | Minor（4 件） | ① 送っている間は「通報」のボタンも押せなくし（`disabled`）、Esc でも閉じない（§4.7.2 の SCR-10）。② 非表示の釣り場、`hidden`・`spotHidden` の釣果には「通報」を出さない（§4.7.2 の表の下の 1 行）。③ 「通報」のボタンに `aria-describedby` で説明（`reportSpotHelp`「この釣り場を通報します。」・`reportCatchHelp`「この釣果を通報します。」。画面には出さない要素）を付けた（§4.7.2・§4.8）。④ `docs/test/ut-report-features.md` を版 0.2 にし、件数（画面・共通 752 件、合計 1,424 件）とカバレッジの分母を直した。UT は UT-FT-140・141 に足した（9 件）。API・保存・権限の動きは変えない。版の番号は変えない | implementer（2026-12-28、PR-F9 のレビュー） |
| 37 | PR-F7 の実装（ブランチ `feat/FR-014-map-screen`）で決めたこと・設計からの変更 | ―（実装の結果） | ① 指示者の承認（J-1。2026-12-28 14:27 マニラ時間、「入れてよい」）を §8・§10.3 に書き、`maplibre-gl@6.23.1` を固定の版で入れた。② `maplibre-gl` 6.23.1 は Worker を自分のファイルの隣から読むが、ビルドでは隣に置かれないので、`setWorkerUrl` で Vite が出した同じオリジンの Worker のファイルを渡す形にし、CSP の `worker-src` に `'self'` を足した（§2.1 #44・#46、§4.7.3）。③ `pointer.ts` に `touchCancel` を、`spot-features.ts` に `hitBox`・`PIN_HIT_PADDING`・source と layer の ID を足した（§2.1 #42・#43）。押した点ではなく周り 10px の四角でピンを探す（指でも押せるように）。④ `MapCanvas` の `onError` は、作成の例外とスタイルを読む前のエラーだけにした（タイル 1 枚のエラーで地図を消さない。§2.1 #44 の ②）。地図は回さない設定にした（方位のボタンがないため。④）。⑤ SCR-05 は API-030 を読み終えてから地図を出す。場所の確認の表示を出したら「ここに登録する」にフォーカスを移す（§2.1 #45）。⑥ `/map` の `lazy` の読み込み中の UT を `src/App.map.test.tsx` に分けた（UT-FT-115）。`public/_headers` の値の UT を `src/map/config.test.ts` に置いた（§2.1 #41）。⑦ E2E は、パソコンだけ・スマホだけのものをプロジェクトの名前で分け、地図の要求の偽物の書き漏れも失敗にした（§2.1 #47・#48）。この環境に Chromium がないので E2E は動かしていない（C-F03・C-F11）。⑧ C-F01 を確かめた結果と、C-F02〜04・11 が未確認であることを §10.1 に、ライセンスの注記が最小化で消えることを §10.2 P-F16 に書いた。版の番号は変えない | implementer（2026-12-28、PR-F7） |
| 38 | PR-F7 のレビュー（ブランチ `feat/FR-014-map-screen`）: ① `MapCanvas.tsx` の作成の `catch` が例外を捨てていて、原因を調べられない。② E2E-FT-01・03 が、移るまでクリック（タップ）し直す書き方なので、ピンを描く前のクリックでも通ってしまう。③ C-F04 が未確認のまま。④ P-F16（ライセンスの注記）が未決。⑤ `usePagedList.test.tsx` の UT-FT-110 の 2 件（IntersectionObserver があるとき）が、負荷のときに偶発的に落ちる | Minor | ① 作成の例外とスタイルを読む前の `error` を、`worker/app.ts` と同じ書き方（決まった文と例外）で `console.error` に出す（§2.1 #44 の ⑥）。② `MapCanvas` が `idle` のたびにピンの数を `data-rendered-spots` に書き（§2.1 #44 の ⑦）、E2E は `waitForPins` で 1 件を待ってから 1 回だけ押す形にした（この環境に Chromium がないので E2E は動かしていない。C-F03）。③ C-F04 を「開発サーバーでは付かない。CSP はステージングで確かめる」で閉じた（§10.1）。④ P-F16 の結論を §10.2 に書いた（注記のコメントを残す設定と、`LICENSE.txt` を `dist/client/licenses/` に写して地図の画面からリンクする）。⑤ 原因: `LoadMore` は IntersectionObserver を描画のあとの `useEffect` でつなぐが、テストは「もっと見る」が DOM に出たこと（`findByRole`。DOM の変化で解決する）だけを待っていた。React は `useEffect` を別のタスクで動かすので、負荷があると、つなぐ前に `FakeObserver.active()` を読み（1 件目の長さ 1 の確かめで失敗）、または `?.trigger` が何もせずに終わって「読み込めませんでした。」が出ない（2 件目）。つながるまで `waitFor` で待つ `activeObserver()` を足し、`?.` をやめた。CPU に負荷をかけて（`yes` を 8 本）直す前は 8 回中 2 回落ち、直したあとは 12 回すべて通った。版の番号は変えない | implementer（2026-12-28、PR-F7 のレビューの反映） |
| 39 | PR-F7 の再レビュー（ブランチ `feat/FR-014-map-screen`）: `MapCanvas.tsx` が `data-rendered-spots` に書くピンの数は `queryRenderedFeatures` の件数そのままで、MapLibre はタイルの中でしか重複を除かないため、タイルの境目にある釣り場（経度 123.75 など）を 2 件と数えうる（E2E の `waitForPins(page, 1)` が待ちきれず落ちるおそれ） | Major | `spot-features.ts`（#42）に、`properties.id` の重複を除いて数える純粋な関数 `countDistinctSpots(features)` を足し（id が文字でないものは数えない）、`MapCanvas` の `idle` はその数を書く形にした（§2.1 #44 の ⑦）。UT-FT-120 に、同じ id 2 件を 1 と数える・id のないもの・空の配列を足した。ピンを押したときの `spotIdFromFeatures` は先頭の 1 件の ID だけを使うので、同じ釣り場が 2 件返っても結果は変わらない（変更なし。id を読む処理は同じ関数を共有する）。版の番号は変えない | reviewer（2026-12-28、PR-F7 の再レビュー） |
| 40 | PR-F10 の実装（ブランチ `feat/FR-042-legal-pages`）で本書に足したものの書き戻し | ―（実装の結果） | `legal.ts` の型 `LegalDocument`・`LegalSection` と、節の見出しに §4.9 の番号を含めることを #57 に書いた。仮のページの文言 `comingSoon`（auth.md §4.7。PR-5）を使う画面がなくなったので `messages.ts` から消し、auth.md の UT-AU-126（`App.test.tsx`）の「準備中です。」の確かめを、本文の最初の節の見出しの確かめに替えた（#58）。文面は §4.9 の案のまま（言い回しを変えていない）で、指示者の確認（J-2）はまだ | implementer（2026-12-28） |
| 41 | 指示者の回答（J-2。2026-12-28 15:35 マニラ時間、「同意した日時を足してよい」）の反映 | ―（指示者の決定） | §4.9 と `src/i18n/legal.ts` のプライバシーポリシーの 1 に「利用規約に同意した日時」を足した（保存している列は `user.terms_accepted_at`。同意のときに API-011 で入れる）。1 と食い違わないように、3 に「利用規約に同意したことの確認」（同意の前は門番が使わせない、の確認に使うため）、7 の削除するものに「利用規約に同意した日時」（`user` の行と一緒に消えるため）を足した。保存の期間（7 の「退会を申し出るまで」）は変えない。UT-FT-150 に、1・3・7 にこの項目があることの確かめを足した。J-2 に承認を記録した。版の番号は変えない | implementer（2026-12-28） |
