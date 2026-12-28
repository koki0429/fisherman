# 詳細設計書: ログイン・許可アドレス・初回の同意・ログアウト

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-26 | Claude（設計担当） | 未承認 | 初版 |
| 0.2 | 2026-12-27 | Claude（設計担当） | 未承認 | レビュー（2026-12-27、1 回目）の指摘 11 件（Major 2・Minor 9）を反映（§11）。スキーマの UT（UT-AU-053）、ログの UT（UT-AU-054）、表示名の文字の制限（UT-AU-055・121）、要件の追跡表（§9.1）を追加 |
| 0.3 | 2026-12-27 | Claude（設計担当） | 未承認 | レビュー（2026-12-27、2 回目）の指摘 10 件（Major 3・Minor 7）を反映（§11 の 12〜21）。UT の PR の割り当てを直し（UT-AU-016・105・119 を移す）、UT-AU-056・057・122〜124 を追加。`/api/health/db` の 503 の形を `{status, code}` に決めた。表示名の不可の文字に U+061C を足し、文字列でないときの `reason` を `required` に決めた |
| 0.4 | 2026-12-27 | Claude（設計担当） | 未承認 | レビュー（2026-12-27、3 回目）の指摘 7 件（Major 1・Minor 6）を反映（§11 の 22〜28）。`write-origin.ts` を直接呼ぶ UT-AU-058（PR-3）と、`AuthProvider` の UT-AU-125（PR-5）を追加。`AuthProvider` は自分からは `/api/me` を読まないと決めた。`src/api.ts` の共通の関数 `request` と `handleApiError` の置き場所を決めた。PR-5 で既存の `main.test.tsx` を改める |
| 0.5 | 2026-12-27 | Claude（設計担当） | 未承認 | レビュー（2026-12-27、4 回目）の指摘 5 件（Major 1・Minor 4）を反映（§11 の 29〜33）。CI の E2E の前に `.dev.vars.example` を `.dev.vars` に写す手順（§2.1 #34・#38・#39）、予期しない例外を 500 `internal` にする `app.onError`（#15・§3.3・§5）と UT-AU-059（PR-4）、知らないパスの文言 `notFound`（§4.6・§4.7）を追加。UT-AU-118 の履歴の積み方と、UT の `BETTER_AUTH_URL` を https のダミーで上書きすること（#35）を決めた |
| 0.6 | 2026-12-27 | Claude（PM） | 未承認 | レビュー（2026-12-27、5 回目・6 回目）の指摘 6 件（Major 1・Minor 5）を反映（§11 の 34〜39）。6 回目で通過基準（Critical・Major 0 件）を満たした。UT-AU-059 の期待値を B-19 に合わせ、dev の手順にも `.dev.vars` の写しを足し、秘密の値の長さを C-02 に足した |
| 0.7 | 2026-12-28 | Claude（PM） | 未承認 | PR-2 のレビューの指摘 4 件（Major 1・Minor 3）を反映 |
| 0.8 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-3 で、入れた better-auth 1.7.32 の型定義と中身で C-02 を照合した結果を §10.1.1 に足した（書き方の違い・書き足し 4 点と、PM の判断が要る 2 点）。PR-3 のレビューの指摘 7 件（Major 1・Minor 6。PR-2 の残り 2 件を含む）を反映（§11 の 44〜50）: UT-AU-046 を 1.7.32 の動きに合わせ、B-04・B-05・B-07・B-15・§2.6 に照合の結果を反映し、P-4 を PR-4 のあとに回し、デプロイの前の `REPLACE_WITH_` の確認と、本文の大きさの上限を PR-4 で足すことを §9 に書き、B-19 の注と UT-AU-049 を直した |
| 0.9 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-4 で、§9 の注の「`/api/*` に共通の本文の大きさの上限」を決めた（本書に値がなかったため、PM の依頼の案のとおり 1KB）: §4.8 を足し、#40 `worker/middleware/body-limit.ts`・§3.3 の 4・§4.5（`invalid_input` に 413）・§5・UT-AU-060 に反映した。#11 に `Member`・`AppEnv` の型、#37 に UT 用のヘルパー 2 つを書き足した |
| 0.10 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-4 のレビューの指摘 5 件（Major 1・Minor 4）と、PR-3 のレビューの残り 2 件（Minor 2）を反映（§11 の 51〜57）: UT-AU-060 を `Content-Length` で判定する側と読みながら数える側に分け（API-001・003 も）、§3.2 の図に 413 を描き、§4.8 に `Content-Length` が正しくないときの注を足し、表示名で対になっていないサロゲートと見た目が空の名前を拒むことにした（§4.3・§10.2 P-6・UT-AU-055・102・121）。PR-4 の CPU 時間の実測の記録をステージングへのデプロイのあとに回し（§9）、デプロイの前の `REPLACE_WITH_` の確認を環境ごとにした（§9）。本文の「要確認 C-02」を §10.1.1 の照合の結果か参照に置き換え、§10.1.1 に必須の列の照合を足した |
| 0.11 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-5 で、入れた `react-router` の版（8.5.5。§8）を書いた。jsdom の `window.location.assign` は置き換えられない（設定を変えられない項目）ため、移る処理を #41 `src/navigation.ts` の `assignLocation` に分けた（§7）。#30 `App.tsx` に、門番の下の共通の枠（`RequireAuth` → `Header` → 中身）を書いた。§4.7 の文言のうち SCR-03 の分（`welcome*`・`displayName*`・`errorInvalidInput`・`errorUnknown`）は PR-6 で足す。PR-4 の修正（版 0.10）を取り込んだ。PR-5 のレビューの指摘 5 件（Minor 5）を反映（§11 の 58〜62）: `RequireAuth` が `/api/me` を読む頻度を「共通の枠が表示されるたびに 1 回」に直し（§4.6）、SCR-12・13（`/terms`・`/privacy`）を門番の外の公開のルートにして仮のページ（#42）を足し（§4.6・§4.7・§9。本物の文は FR-042 の PR）、SCR-01 の bfcache からの復元でボタンを押せる状態に戻し、読み込み中と「接続できません」を `main` と見出しで包んでエラーのあとにボタンへフォーカスを戻すことにした（§4.6。UT-AU-107・110・124・126・127）。`HomePage` の `fetchHealth` の宿題を §10.2 P-7 に書いた |
| 0.12 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-6 で SCR-03（`WelcomePage`）と `submitOnboarding`、§4.7 の SCR-03 の文言を入れた。PR-5 のレビューの残り（Minor 2）を反映: §4.3 に「向きを変える記号だけの名前は `required`」の注を足し、UT-AU-121 に ❤️（U+2764 U+FE0F）・「葛」+U+E0100 と、U+202E だけの値を足した。UT-AU-113 の「使えない文字」の値を、入力欄に入るタブ（`"太\t郎"`）に替えた（`type="text"` の入力欄は改行を取り除き、`"太\n郎"` は画面からは送れないため） |
| 0.13 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-6 のレビューの指摘を反映（§11 の 65〜70）: SCR-03 で 400・500・通信の失敗のあとに送信のボタンへフォーカスを戻し、失敗したときだけ文言をボタンの説明（`aria-describedby`）にした。SCR-01 のボタンと `RequireAuth` の再読み込みのボタンも同じ形にそろえた（§4.6。UT-AU-107・110・113）。PM の判断で、知らないパス（`*`）に `RequireOnboarding` を付けた（基本設計 SCR-03「済むまでほかの画面に進めない」。§4.6・UT-AU-119・124）。§4.6 の SCR-03 の 400 の文言を実装（`errorInvalidInput`）に合わせた。UT-AU-112 に、同意のチェックなしで表示名の欄で Enter を押しても送られない場合を足した。`RequireAuth` の `retried` が戻らない件（P-8）と SCR-12・13 の戻るリンク（P-9）を §10.2 に記録した |
| 0.14 | 2026-12-28 | Claude（実装担当） | 未承認 | features.md PR-F10（FR-042）で SCR-12・13 に本文を入れ、仮のページの文言 `comingSoon` を消したのに合わせた: §2.1 #42、§4.6 のルートの表の `/terms`・`/privacy` の行と SCR-12・13 の表示の行、§4.7 の `comingSoon`、UT-AU-126 の期待値（「準備中です。」→ 見出しと本文の最初の節の見出し。`App.test.tsx` の確かめ方）を直した |

- 対応要件: FR-001（Google ログイン）、FR-002（許可アドレスの制限）、FR-003（許可アドレスの管理。毎回のリクエストでの判定だけ）、FR-004（初回の同意と表示名）、FR-005（ログアウト）、NFR-002（認証の順番・Cookie・入力の検証）、NFR-005（保存しない個人情報）、HNS-043 (5)(6)
- 対応基本設計: `docs/design/basic-design.md` 版 1.0（承認済み）の §1.3・§1.4・§3.1〜3.2・§4.1〜4.3・§5・§6・§7.2・§8・§11（U-01 = A、U-06、U-10、C-02）、`docs/decisions/ADR-0003-authentication.md`
  - 画面: SCR-01（ログイン）、SCR-02（招待されていません）、SCR-03（はじめての設定）、SCR-15（共通のヘッダーのうちログアウト）
  - API: API-001〜003（Better Auth）、API-010・011（自分の情報・同意）、全 API に共通のミドルウェア（§4.2 の順番）、API-090・091 をログイン必須にする変更（§1.4 #1）
- 本書の作成時、設計担当はネットワークに接続していない。Better Auth などの書き方で公式文書と照合が要るものは「要確認」と書き、§10 にまとめた。**要確認の点は、実装の PR で、入れた版の公式文書と UT で確かめる。** UT の期待値（何が保存されないか、どこに移るか）は本書で決めた値を変えない。書き方が本書の想定と違ったときは、同じ結果になる別の書き方に替え、本書を改訂する。

## 1. 処理概要

1. メンバーは SCR-01 の「Google でログイン」を押す。画面は API-001 を呼び、Google のログイン画面に移る。Google に求める範囲は `openid` と `email` だけ（基本設計 §5.3）。
2. Google から API-002 に戻ると、Better Auth が認可コードを交換し、メールアドレスと「確認済みか」を受け取る。
3. **利用者を作る直前** と **セッションを作る直前** に、Better Auth のデータベースのフック（`databaseHooks`）で、メールが確認済みで、いまの許可アドレス（Cloudflare のシークレット `ALLOWED_EMAILS`。U-01 = A）にあるかを確かめる。なければ作らず、SCR-02 に移す。
4. 利用者・紐付け（account）・セッションを **作るときと更新するとき** に、保存の直前に本名・画像・OAuth のトークン・IP アドレス・ブラウザの情報を空にする（NFR-005）。2 回目以降のログインで紐付けを更新する機能も止める。
5. `/api/auth/*` 以外の API は、毎回のリクエストで ① セッション → ② 許可アドレス → ③ 書き込みの元（`Origin`・`Content-Type`）→ ④ 同意済みか、の順に確かめる（基本設計 §4.2）。
6. 同意前のメンバーは SCR-03 で、利用規約・プライバシーポリシーへの同意と表示名（1〜20 文字）を登録する（API-011）。済むまで、`/api/me` と `/api/me/onboarding` 以外の API は 403。
7. ログアウトは API-003。セッションの行と Cookie を消し、画面は持っているデータを消してから SCR-01 に移る。
8. ログインの途中の一時的な値（`verification`）の期限切れの行は、1 日 1 回の定時の処理（Cron Trigger）で消す（C-02 の「消し方は詳細設計で決める」への回答。§2.5）。

範囲外（別の詳細設計・手順書）:

- SCR-12・13 の文面（FR-042）
- 運営者の API の判定 ⑤ と本人の判定 ⑥（各機能の PR で入れる。§2.3 の注）
- 許可アドレスの追加・削除の手順と退会の手順（`operations` スキル。FR-003・FR-006）
- **同じメールアドレスで Google アカウントを作り直した人への対応**（`operations` スキルの手順書に入れる）: 作り直すと Google のアカウント ID が変わる。自動の紐付けをしない（B-09）ため、同じメールの `user` の行があっても新しいアカウントを紐付けられず、その人は **ずっと SCR-02 になる**。手順書には、見分け方（本人からの連絡と、`user` の行はあるのにログインできないこと）と直し方の案（運営者が古い `user`・`account`・`session` の行を消し、もう一度ログインしてもらう。表示名と同意はやり直しになる。投稿などの行の扱いは FR-006 の退会の手順に合わせる）を書く
- ログインした状態での E2E（`phase-integration-test`。U-05）。確認項目は §6.3 の注

## 2. モジュール構成（ファイル・関数）

### 2.1 作る・変えるファイル

「新」は新しく作るファイル、「変」は既存のファイルの変更。パスは `apps/web/` からの相対パス。

| # | ファイル | 新/変 | 役割 | 主な関数・値 | 対応要件 |
|---|---|---|---|---|---|
| 1 | `worker/db/schema.ts` | 変 | `user`・`session`・`account`・`verification` の Drizzle のスキーマを足す（§2.4）。`app_meta` は残す | `user`、`session`、`account`、`verification`、`appMeta` | FR-001, FR-004, NFR-005 |
| 2 | `migrations/0001_auth.sql` ほか `meta/` | 新 | `pnpm db:generate` で生成する（手で書かない） | ― | FR-001 |
| 3 | `worker/env.d.ts` | 変 | バインディングの型に `BETTER_AUTH_SECRET`・`BETTER_AUTH_URL`・`GOOGLE_CLIENT_ID`・`GOOGLE_CLIENT_SECRET`・`ALLOWED_EMAILS`・`ADMIN_EMAILS` を足す | ― | NFR-F05 |
| 4 | `worker/auth/allowlist.ts` | 新 | 許可アドレス・運営者のアドレスの読み取りと判定（純粋な関数） | `normalizeEmail(email)`、`parseEmailList(raw)`、`isAllowedEmail(env, email)`、`isAdminEmail(env, email)` | FR-002, FR-003, HNS-043 (5) |
| 5 | `worker/auth/hooks.ts` | 新 | Better Auth のデータベースのフックの中身（保存しない項目を空にする、許可アドレスで止める） | `stripUserProfile(data)`、`stripAccountTokens(data)`、`stripSessionClient(data)`、`createDatabaseHooks(env, db)` | NFR-005, FR-002 |
| 6 | `worker/auth/log.ts` | 新 | Better Auth のログをメールアドレスなしで出す | `sanitizeLogMessage(message)`、`authLogger` | HNS-043 (6) |
| 7 | `worker/auth/config.ts` | 新 | Better Auth の設定を作る（§2.2）。同じ `env` には同じものを返す（作り直しの CPU 時間を減らす） | `createAuth(env)`、`getAuth(env)`（`WeakMap<Env, Auth>` で 1 つにする） | FR-001, FR-005, NFR-005 |
| 8 | `worker/auth/routes.ts` | 新 | `/api/auth/*` の受け口。3 本だけを Better Auth に渡し、ほかは 404。書き込みの元の確認。API-001 の本文を決まった値に置き換える | `authRoutes`（Hono） | FR-001, FR-002, FR-005, NFR-002, NFR-005 |
| 9 | `worker/middleware/no-store.ts` | 新 | すべての API の応答に `Cache-Control: no-store` を付ける | `noStore` | FR-005 |
| 10 | `worker/middleware/write-origin.ts` | 新 | GET・HEAD 以外の要求の `Origin` と `Content-Type` の確認（§4.2）。`/api/auth/*` とそれ以外の両方で使う | `isJsonContentType(value)`、`checkWriteOrigin`（ミドルウェア）。PR-3 の時点では `/api/auth/*` の書き込みの 2 本にしか付かず、GET・HEAD を通す分岐と `Content-Type` なしの分岐が通らないので、**PR-3 で UT-AU-058 が 2 つを直接呼んで 100% にする** | NFR-002 |
| 11 | `worker/middleware/session.ts` | 新 | ① セッション（401）→ ② 許可アドレス（401）。セッションの利用者を `c.var.member` に入れる。`getSession` が返す `Set-Cookie`（期限の延長・期限切れの Cookie の削除）を応答に引き継ぐ | `requireMember`、型 `Member`（`id`・`email`・`displayName`・`termsAcceptedAt`）・`AppEnv`（`/api/auth/*` 以外の Hono の型） | FR-002, FR-003, NFR-002 |
| 12 | `worker/middleware/onboarding.ts` | 新 | ④ 同意前なら、`GET /api/me` と `POST /api/me/onboarding` 以外は 403 | `requireOnboarded` | FR-004 |
| 13 | `worker/routes/me.ts` | 新 | API-010・API-011 | `meRoutes`（Hono） | FR-004, FR-032（運営者か） |
| 14 | `worker/scheduled.ts` | 新 | `verification` の期限切れの行を消す定時の処理 | `deleteExpiredVerifications(db, now)`、`scheduled` | C-02, NFR-004 |
| 15 | `worker/errors.ts` | 新 | エラーの応答を 1 か所で作る。**PR-4** で、予期しない例外（① の `getSession` が D1 のエラーで投げた例外など）を受ける `handleUnexpectedError` を足す: 500 で `{ "status": "error", "code": "internal" }`（基本設計 §4.2 の形）を返し、ログは `console.error("unexpected error")` の決まった文 1 つだけ（例外の本文・スタック・要求の URL・メールアドレスなどは出さない）。`app.ts`（#16）で `app.onError` に登録する | `errorResponse(c, status, code)`（PR-3）、`handleUnexpectedError(err, c)`（PR-4） | §4.2（エラーの形）, HNS-043 (6) |
| 16 | `worker/app.ts` | 変 | ミドルウェアの順番（§3.3）とルートの登録。PR-3 では `noStore` と `/api/auth` の登録だけ。PR-4 で、404 の形を `{ status: "error", code: "not_found" }` に、`/api/health/db` の 503 の形を `{ status: "error", code: "internal" }`（`errorResponse`。基本設計 §4.2 のエラーの形）に改め、`app.onError(handleUnexpectedError)`（#15）を登録する | `app` | FR-002, NFR-002 |
| 17 | `worker/index.ts` | 変 | `scheduled` を足す | `default { fetch, scheduled }` | C-02 |
| 18 | `shared/api.ts` | 変 | `ErrorCode`、`ErrorResponse`、`MeResponse`、`OnboardingRequest`、`OnboardingResponse` の型。`DbHealthResponse` の失敗の側を `ErrorResponse` に替える（PR-4）。`ErrorCode`・`ErrorResponse` は `errors.ts`（#15）が使うので PR-3 で、ほかは PR-4 で足す | ― | FR-004, §4.2 |
| 19 | `shared/text.ts` | 新 | 見た目の文字数と UTF-8 のバイト数（§4.3 の共通の数え方。ほかの入力の規則でも使う） | `countGraphemes(text)`、`utf8ByteLength(text)` | NFR-002 |
| 20 | `shared/validation/display-name.ts` | 新 | 表示名の規則（画面とサーバーで同じものを使う） | `DISPLAY_NAME_MAX = 20`、`validateDisplayName(input)` | FR-004 |
| 21 | `shared/auth.ts` | 新 | ログインの戻り先の決まった値 | `AUTH_CALLBACK_PATH = "/"`、`AUTH_ERROR_PATH = "/not-invited"`、`GOOGLE_AUTH_ORIGIN = "https://accounts.google.com"` | FR-001, FR-002 |
| 22 | `src/api.ts` | 変 | API の呼び出し。新しい 4 本（`fetchMe`・`submitOnboarding`・`startGoogleSignIn`・`signOut`）は、どれも内部の共通の関数 `request(path, init)` を通す。`request` は 2xx 以外で `ApiError`（`status` と `code`。本文が JSON でない・`code` がないときは `code: "unknown"`）を投げ、通信の失敗はそのまま例外にする。2xx 以外の扱いを 4 本で別々に書かない | `request`（内部）、`ApiError`、`fetchMe`、`submitOnboarding`、`startGoogleSignIn`、`signOut`、`fetchHealth`（既存。変えない） | FR-001, FR-004, FR-005 |
| 23 | `src/auth/AuthProvider.tsx` | 新 | ログインの状態（未確認／読み込み中／ログインなし／同意前／メンバー／接続できない）を持つ。**自分からは `/api/me` を読まない**（全体を包むので、表示のときに読むと SCR-02 の「API を呼ばない」と食い違うため）。読むのは、`RequireAuth`・SCR-01 が `refresh()` を呼んだときだけ。初めの状態は「未確認」。`refresh()`、`clear()`、画面の API の後からのエラーを扱う `handleApiError(error)`（§4.6） | `AuthProvider`、`useAuth`（`{ state, refresh, clear, handleApiError }` を返す） | FR-002, FR-005 |
| 24 | `src/auth/RequireAuth.tsx` | 新 | 画面の門番。ログインなし → SCR-01、同意前 → SCR-03 | `RequireAuth`、`RequireOnboarding` | FR-002, FR-004 |
| 25 | `src/pages/LoginPage.tsx` | 新 | SCR-01 | ― | FR-001, FR-042（リンクだけ） |
| 26 | `src/pages/NotInvitedPage.tsx` | 新 | SCR-02 | ― | FR-002 |
| 27 | `src/pages/WelcomePage.tsx` | 新 | SCR-03 | ― | FR-004 |
| 28 | `src/pages/HomePage.tsx` | 新 | SCR-04 の仮の画面（FR-013 の PR で置き換える）。いまの `App.tsx` の「API の状態」の表示を移す | ― | ― |
| 29 | `src/components/Header.tsx` | 新 | SCR-15。この範囲ではアプリ名とログアウトのボタンだけ（ほかのメニューは各機能の PR で足す） | ― | FR-005 |
| 30 | `src/App.tsx` | 変 | ルーティング（§4.6）。`AuthProvider` で全体を包む。知らないパス（`*`）で文言 `notFound`（§4.7）を出す小さな部品も、別のファイルにせず **この中に置く**（PR-5）。門番の下の共通の枠（`RequireAuth` の中に `Header` と中身。`/` と `*` が子のルート）もこの中に置く（PR-5）。SCR-12・13（`/terms`・`/privacy`。#42）は門番の外に置く（PR-5） | `App` | FR-001〜005 |
| 31 | `src/main.tsx` | 変 | `BrowserRouter` で `App` を包む。**PR-5 で既存の `main.test.tsx` を改める**: いまの UT は `./api` の `fetchHealth` だけを偽物にして `health-status` を待つので、PR-5 で `/` が門番の下になると失敗する。改めた UT は `./api` の `fetchMe` を 401 の `ApiError` を投げる偽物にし、`#root` に SCR-01（「Google でログイン」）が描かれるのを待つ（UT-AU-124）。`#root` がないときに例外を投げる分岐の UT は残す | ― | ― |
| 32 | `src/i18n/messages.ts` | 変 | 画面の文言とエラーの `code` の文言を足す（§4.7） | ― | FR-043 |
| 33 | `wrangler.jsonc` | 変 | 環境ごとの `vars`（`GOOGLE_CLIENT_ID`・`BETTER_AUTH_URL`）と、`triggers.crons`（§2.5）。シークレットは書かない | ― | §6.5, C-02 |
| 34 | `.dev.vars.example` | 変 | ローカル用の見本。`BETTER_AUTH_SECRET`・`GOOGLE_CLIENT_SECRET`・`ALLOWED_EMAILS`・`ADMIN_EMAILS` を **コメントにせず値を入れて** 書く（`cp` するだけで開発サーバーと CI の E2E（#38・#39）が動くように）。秘密の 2 つの値は、**明らかにダミーと分かり、gitleaks に引っかからない形**（同じ文字の繰り返しなどの乱雑さのない値。例: `x` を 32 個。長さは 32 文字以上。better-auth 1.7.32 は短い値も拒否せず、32 文字未満か乱雑さが低いと warn を出すだけ（§10.1.1 の「秘密の値」））にし、本物の秘密情報は入れない。gitleaks の除外の設定（allowlist）は足さない。アドレスは `member@example.com`・`admin@example.com` だけ。`GOOGLE_CLIENT_ID`・`BETTER_AUTH_URL` は `wrangler.jsonc`（#33）にあるので書かない。PR-3 で改め、PR-3 の CI のシークレットスキャンが成功することで確かめる | ― | NFR-F05, HNS-043 (5) |
| 35 | `vitest.worker.config.ts` | 変 | テスト用のバインディング（ダミーの秘密の値と `@example.com` の許可アドレス）を miniflare に渡す。**`BETTER_AUTH_URL` も https のダミー（例: `https://app.example.test`。`.test` は実在しない予約済みの名前）で上書きする**（`wrangler.jsonc` のローカル用の値は `http://localhost:5173` で、そのままでは UT-AU-014 の `Secure`・`__Secure-` の確認が失敗するため）。`http:` の場合は UT-AU-051 が別の `env` のオブジェクトで確かめる。UT の要求の `Origin` は、この値の origin を使う | ― | NFR-002 |
| 36 | `vitest.client.config.ts` | 変 | テストの対象に `shared/**/*.test.ts` を足す（いまは `src/` のテストしか動かず、`shared/` を 100% にできないため）。カバレッジの `exclude` に `shared/**/*.test.ts` を足す（CX-1）。**PR-3** で入れる（PR-3 の `shared/auth.ts` を UT-AU-122 で 100% にするため。PR-4 の `shared/` の UT もこれで動く） | ― | NFR-006 |
| 37 | `test/auth-helpers.ts` | 新 | Worker の UT 用: Google の偽物（トークンの交換の応答）、ログインの一連の操作、行数の数え上げ、決まった SQL だけを失敗させる D1 の偽物（CX-1） | `mockGoogle(options)`、`signIn(env, email, options)`、`countRows(table)`、`failingDb(db, match)`（`match(sql)` が true の SQL だけ例外を投げ、ほかは本物の D1 に渡す。ログインの確認は本物の D1 で通るので、ログインした状態で D1 のエラーの分岐を通せる）。PR-4 で `signInOnboarded(env, email)`（ログインして、表示名と同意の日時を D1 に直接入れる）と `apiRequest(env, path, options)`（Cookie と、書き込みなら正しい `Origin`・`Content-Type` を付けて呼ぶ）を足す | ― |
| 38 | `e2e/smoke.spec.ts`、`docker-compose.yml` の healthcheck、`playwright.config.ts` | 変 | 基本設計 §1.4 #2 のとおり、`/api/health` ではなく `/` の 200 で確かめる。**PR-4**（`/api/health` を 401 にする PR）で、既存の E2E「loads the page and shows a healthy API」を「`/` が 200」と「`/api/health` が 401」（E2E-AU-02）に改め、既存の E2E「the DB health endpoint answers from local D1」も「`/api/health/db` が 401」（E2E-AU-02）に改める（どちらも、そのままでは PR-4 で失敗するため）。healthcheck と `playwright.config.ts` の `webServer.url`（開発サーバーの起動を待つ URL。いまは `/api/health`）も PR-4 で `/` に替える。**E2E は `.dev.vars` を前提にする**: PR-4 から `/api/health` が ① の `getSession` を通り、`BETTER_AUTH_SECRET`・`GOOGLE_CLIENT_SECRET` が未設定だと 401 ではなく 500 になって E2E-AU-02 が失敗するため、E2E の前に `cp .dev.vars.example .dev.vars`（`apps/web/` で）を行う。CI では #39 の手順に入れ、ローカルでは CLAUDE.md の「コマンド」の dev と E2E の行に書き足す（PR-4 からは `.dev.vars` なしの dev で `/api/*` がすべて 500 になるため）（どちらも PR-4）。`.dev.vars` 自体はコミットしない（`.gitignore` の既存の除外のまま。CI で作ったものもジョブの中だけで使い捨てる）。「ログインしていないと SCR-01 に移る」（E2E-AU-01）と SCR-02 の文言（E2E-AU-03）は、画面を作る **PR-5** で足す | ― | FR-002 |
| 39 | `/.github/workflows/ci.yml`（リポジトリの直下からのパス） | 変 | **PR-4** で、`e2e` のジョブの `pnpm test:e2e` の前に、`.dev.vars.example` を `.dev.vars` に写す手順（`cp apps/web/.dev.vars.example apps/web/.dev.vars`）を足す（#38）。GitHub のシークレットは使わない（値はダミーで足りるため）。`quality` のジョブは変えない（Worker の UT は #35 のバインディングで動く） | ― | FR-002, NFR-F05 |
| 40 | `worker/middleware/body-limit.ts` | 新 | 要求の本文の大きさの上限（§4.8）。Hono の `bodyLimit`（`hono/body-limit`。新しいパッケージではない）に、上限と 413 の応答を渡す。`app.ts`（§3.3 の 4）と `routes.ts`（API-001・003）で使う（PR-4） | `MAX_REQUEST_BODY_BYTES = 1024`、`limitBody` | NFR-002 |
| 41 | `src/navigation.ts` | 新 | ほかのサイト（Google のログイン画面）に移る `window.location.assign` を 1 つの関数にする。jsdom の `location.assign` は `vi.spyOn` で置き換えられないため、`src/api.ts` の UT はこのファイルを偽物にし、このファイルの UT は同じページの中の移動（`#` だけの URL）で確かめる（PR-5） | `assignLocation(url)` | FR-001 |
| 42 | `src/pages/LegalPages.tsx` | 新 | SCR-12 利用規約・SCR-13 プライバシーポリシー（API を呼ばない公開のページ）。SCR-01 のリンク（§4.6）の行き先がないままにしないため、PR-5 で仮のページ（見出しと「準備中です。」だけ）として置いた。FR-042 の PR（features.md PR-F10・§2.1 #58）で、本文（`src/i18n/legal.ts`。features.md §4.9）を表示する形に置き換えた | `TermsPage`、`PrivacyPage` | FR-042 |

- テストのファイル（`*.test.ts`・`*.test.tsx`）は、上の各ファイルの隣に置く（既存のやり方と同じ）。
- 運営者の判定のミドルウェア（基本設計 §4.2 の ⑤）は、運営者の API（FR-030〜032）の PR で `worker/middleware/admin.ts` として作る。判定に使う `isAdminEmail` は本書の範囲で作る（API-010 の「運営者か」に使うため）。

### 2.2 Better Auth の設定（`worker/auth/config.ts`）

設定の項目名は Better Auth の版で変わることがある（C-02。入れた better-auth 1.7.32 で照合した結果は §10.1.1）。下の表の「決めること」が満たせれば、項目名は入れた版のものに合わせてよい。

| # | 決めること | 設定（想定の項目名） | 理由・対応 |
|---|---|---|---|
| B-01 | アプリの URL と秘密の鍵 | `baseURL: env.BETTER_AUTH_URL`、`secret: env.BETTER_AUTH_SECRET`、`basePath: "/api/auth"` | §6.5 |
| B-02 | 信用する送り元 | `trustedOrigins: [new URL(env.BETTER_AUTH_URL).origin]` | 戻り先の URL を自分のサイトに限る。Better Auth 自身の送り元の確認も残す（二重の守り） |
| B-03 | DB | `database: drizzleAdapter(drizzle(env.DB), { provider: "sqlite", schema })` | ADR-0002 |
| B-04 | ログインの方法は Google だけ | `socialProviders: { google: { ... } }` だけを書く。`emailAndPassword: { enabled: false }` を明示する。`google.disableIdTokenSignIn: true` で ID トークンでのログインも閉じる（§2.6） | FR-001, Q-006 |
| B-05 | Google に求める範囲は `openid`・`email` だけ | `google.disableDefaultScope: true`、`google.scope: ["openid", "email"]`、`google.includeGrantedScopes: false` | Better Auth の Google の既定の範囲には `profile`（本名・画像）が入っている（1.7.32 で確かめた。§10.1.1）ので、既定を外して 2 つだけにする。既定で付く `include_granted_scopes=true`（前に許可した範囲を合わせて求める）も外す（範囲を広げない側。2026-12-28 PM が採用）。基本設計 §5.3・ADR-0003 |
| B-06 | 毎回アカウントを選ばせる | `google.prompt: "select_account"` | 家族で 1 台の端末を使う人などが、違う Google アカウントでログインしないように |
| B-07 | Google のプロフィールから本名・画像を受け取っても使わない | `google.mapProfileToUser: () => ({ name: "", image: undefined })`、`google.overrideUserInfoOnSignIn: false` | NFR-005。範囲を絞っても、念のため。ログインのたびに利用者の情報を Google の値で上書きする機能も止める。1.7.32 の型では `image` に `null` を返せないので `undefined` を返す（Google の `picture` を上書きして消す。列は NULL。フックでも null にする。§10.1.1） |
| B-08 | 2 回目以降のログインで紐付け（account）のトークンを書き換えない | `account.updateAccountOnSignIn: false` | 基本設計 §5.3「ログインのたびに紐付けの行を更新する設定があれば止める」。フック（B-12）でも空にする（二重の守り） |
| B-09 | 別のログイン方法との自動の紐付けをしない | `account.accountLinking: { enabled: false }` | ログインの方法は Google だけなので不要。紐付けの道を減らす。副作用: 同じメールで Google アカウントを作り直した人はログインできなくなる（§1 の範囲外。手順書で対応） |
| B-10 | 名前と同意日を Better Auth の利用者に持たせる | `user.additionalFields: { displayName: { type: "string", required: false, input: false }, termsAcceptedAt: { type: "date", required: false, input: false } }` | `getSession` の結果に入り、④ の同意の確認で D1 をもう一度読まずに済む。`input: false` で、Better Auth の API からは書けないようにする（書くのは API-011 だけ） |
| B-11 | セッション | `session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } }` | 有効期限 7 日、1 日ごとに延長。Cookie に情報を入れて読み込みを減らす機能は使わない（毎回 D1 を読み、削除がすぐ効く）。§6.3 |
| B-12 | 保存の直前に空にする・許可アドレスで止める | `databaseHooks: createDatabaseHooks(env, db)`（§2.3） | NFR-005, FR-002 |
| B-13 | IP アドレスを取らない | `advanced.ipAddress: { disableIpTracking: true }` | NFR-005。フック（B-12）でも空にする |
| B-14 | Cookie | `advanced.useSecureCookies`: `BETTER_AUTH_URL` が `https:` のとき true（`__Secure-` が付く）。`advanced.defaultCookieAttributes: { httpOnly: true, sameSite: "lax" }`、`advanced.cookiePrefix: "fisherman"` | §6.3。ローカル（`http://localhost:5173`）では Secure を付けられないため、URL で切り替える |
| B-15 | ID は UUID | `advanced.database.generateId: "uuid"`（中で `crypto.randomUUID()` を使う。関数は書かない。§10.1.1） | 基本設計 §5.1 |
| B-16 | エラーのときの戻り先 | `onAPIError: { errorURL: AUTH_ERROR_PATH }`（`/not-invited`） | 戻り先の指定のない呼び出しでも、Better Auth の既定のエラーの画面（`/api/auth/error`。§2.6 で 404 にしている）に移らないように |
| B-17 | Better Auth の回数の制限 | `rateLimit: { enabled: false }` | 標準はメモリに数えるので、Worker では効きが不確か。D1 に数える設定は、ログインしていない書き込みが増えるので使わない。API-001 の bot 対策は U-10 = 受け入れ |
| B-18 | 利用状況の送信 | `telemetry: { enabled: false }` | 外部への送信をしない |
| B-19 | ログ | `logger: authLogger`（`level: "error"`、出す前に `sanitizeLogMessage` でメールアドレスの形の文字を `<email>` に置き換え、200 文字で切る。置き換えの決め方は表の下の注） | HNS-043 (6)。基本設計 §7.4 |
| B-20 | 使わない機能 | 利用者の削除・メールの変更・パスワードの機能は既定のまま無効。プラグインは 1 つも入れない | `/api/auth/*` の外からの道は §2.6 で 3 本に限る |

- **ログの置き換えの決め方（B-19・`sanitizeLogMessage`）**: 文を空白で区切り（区切りの空白はそのまま残す）、各区切りのうち `@` か、URL に符号化された `%40` を含むものを **丸ごと** `<email>` にする。アドレスの前後の記号（`(`・`,`・`?email=` など）も一緒に消えるが、消し残すより多めに消す側に倒す。正規表現での置き換え（`/\S*@\S*/gu`）は、空白も `@` もない長い文で処理時間が長さの 2 乗に増える（10 万文字で約 11 秒）ため使わず、区切って調べる線形の処理にする。置き換えてから 200 文字で切り、文字数は Unicode の **符号位置** で数える（サロゲートペアの途中で切らない）。`%40` は数字だけなので大文字・小文字の違いはなく、そのまま探す（アドレスの部分が大文字でも小文字でも、区切りごと `<email>` になる）。
- `getAuth(env)` は、同じ `env` のオブジェクトには同じ設定を返す（`WeakMap`）。テストでは `{ ...env, ALLOWED_EMAILS: "..." }` のように別のオブジェクトを渡すと、別の設定になる。
- `ALLOWED_EMAILS`・`ADMIN_EMAILS` は、設定を作るときではなく、**判定のたびに** `env` から読む（シークレットを変えたら新しい版として反映される。FR-003）。

### 2.3 データベースのフック（`worker/auth/hooks.ts`）

| フック | 処理 | 止めたとき |
|---|---|---|
| `user.create.before` | ① `data.emailVerified !== true` なら止める。② `isAllowedEmail(env, data.email)` でなければ止める。③ `stripUserProfile`: `name = ""`、`image = null` にして返す | `false` を返す（利用者を作らない。`account`・`session` も作られない） |
| `user.update.before` | `stripUserProfile`（`data` に `name`・`image` があれば `""`・`null` にする。ほかの項目はそのまま） | 止めない |
| `account.create.before` | `stripAccountTokens`: `accessToken`・`refreshToken`・`idToken`・`accessTokenExpiresAt`・`refreshTokenExpiresAt`・`scope`・`password` を `null` にする。`accountId`・`providerId`・`userId` はそのまま | 止めない（利用者を作る前に許可アドレスで止めているため） |
| `account.update.before` | `stripAccountTokens`（`data` に入っている項目だけを `null` にする） | 止めない |
| `session.create.before` | ① `stripSessionClient`: `ipAddress = null`、`userAgent = null`。② `data.userId` の利用者を D1 から読み（`email`・`email_verified` の 2 列、1 回）、確認済みで、`isAllowedEmail` に当たるときだけ返す | `false` を返す（セッションを作らない。許可から外した人の 2 回目のログイン） |
| `session.update.before` | `stripSessionClient`（期限の延長のときも空のまま） | 止めない |

- 止めたとき Better Auth は、ログインの戻り先（`errorCallbackURL` = `/not-invited`）に `?error=<理由>` を付けて移す（better-auth 1.7.32 で確かめた。利用者を止めたときは `error=unable_to_create_user`、セッションを止めたときは `error=unable_to_create_session`。500 にならない。§10.1.1 の「フックの引数と戻り値」）。画面は `error` の値を表示に使わない（§4.6 SCR-02）。UT で「`Location` の行き先が `/not-invited`」と「行が増えないこと」を確かめる。Better Auth の版で、`false` を返すと 500 になるなど、移らないと分かったときは、フックで Better Auth のエラー（`APIError`）を投げる方式に替える（結果は同じにする）。
- メールアドレスの比べ方は、`normalizeEmail`（前後の空白を取り、小文字にする）をかけた値どうしの **完全な一致**（§6.1）。
- 値を空にする関数（`stripUserProfile`・`stripAccountTokens`・`stripSessionClient`）は、作るときも更新のときも、**`data` に入っている項目だけ** を空にする（入っていない項目は足さない）。作るときに項目がなくても、DB の既定が空（`NULL`・`""`）なので、保存される結果は同じになる。
- `account.update.before` と `user.update.before` は止めない。止めると、許可されたメンバーの通常の更新（セッションの延長など）まで失敗するおそれがあるため。許可から外した人のログインは `session.create.before` で止まり、更新されても中身は空になる。

### 2.4 D1 のテーブルとマイグレーション

列名は D1 では `snake_case`、Drizzle のスキーマのプロパティ名は Better Auth が読む `camelCase`（例: `emailVerified: integer("email_verified", { mode: "boolean" })`）。日時は `integer(..., { mode: "timestamp_ms" })`（UNIX 時刻のミリ秒。基本設計 §5.1）。

基本設計 §5.1 の ER 図は主な列を示したもの。Better Auth が `account`・`verification` に必須とする列（トークンの有効期限・`scope`・`password`・`created_at` など）も足す（C-02。better-auth 1.7.32 の表の定義と 1 列ずつ照合した結果は §10.1.1 の「必須の列」）。足した列のうち値を持ちうるものは、すべて「常に空」にする。

**`user`**

| 列 | 型 | NULL | 既定 | 中身 |
|---|---|---|---|---|
| `id` | text | 不可 | ― | 主キー。UUID |
| `name` | text | 不可 | `''` | Better Auth の必須の列。**常に空文字** |
| `email` | text | 不可 | ― | 一意。ログインの判定に使う |
| `email_verified` | integer（真偽） | 不可 | `false` | Google が確認済みとしたか |
| `image` | text | 可 | ― | **常に空** |
| `display_name` | text | 可 | ― | 表示名。同意前は空 |
| `terms_accepted_at` | integer（ms） | 可 | ― | 同意した日時。同意前は空 |
| `created_at`・`updated_at` | integer（ms） | 不可 | ― | |

索引: `email` の一意の索引。

**`session`**

| 列 | 型 | NULL | 中身 |
|---|---|---|---|
| `id` | text | 不可 | 主キー |
| `token` | text | 不可 | 一意。Cookie のセッション ID |
| `user_id` | text | 不可 | `user.id` への外部キー（`ON DELETE CASCADE`） |
| `expires_at` | integer（ms） | 不可 | 有効期限 |
| `ip_address`・`user_agent` | text | 可 | **常に空** |
| `created_at`・`updated_at` | integer（ms） | 不可 | |

索引: `token` の一意の索引、`user_id` の索引。

**`account`**

| 列 | 型 | NULL | 中身 |
|---|---|---|---|
| `id` | text | 不可 | 主キー |
| `account_id` | text | 不可 | Google のアカウント ID |
| `provider_id` | text | 不可 | `google` |
| `user_id` | text | 不可 | `user.id` への外部キー（`ON DELETE CASCADE`） |
| `access_token`・`refresh_token`・`id_token` | text | 可 | **常に空** |
| `access_token_expires_at`・`refresh_token_expires_at` | integer（ms） | 可 | **常に空** |
| `scope`・`password` | text | 可 | **常に空** |
| `created_at`・`updated_at` | integer（ms） | 不可 | |

索引: `provider_id` + `account_id` の一意の索引、`user_id` の索引。

**`verification`**

| 列 | 型 | NULL | 中身 |
|---|---|---|---|
| `id` | text | 不可 | 主キー |
| `identifier` | text | 不可 | ログインの途中の一時的な値（state） |
| `value` | text | 不可 | 同上（PKCE の値と戻り先） |
| `expires_at` | integer（ms） | 不可 | 有効期限 |
| `created_at`・`updated_at` | integer（ms） | 可 | |

索引: `identifier` の索引。`expires_at` には索引を付けない（API-001 のたびに索引の書き込みが 1 行増えるため。表は小さく、1 日 1 回の削除で表全体を読んでも少ない）。

- マイグレーション: スキーマを変えたあと `pnpm db:generate` で `migrations/0001_auth.sql` を生成する。生成した SQL に、上の列・NULL・一意・外部キー・索引がすべてあることを、PR のレビューで確かめる。UT の前に `test/apply-migrations.ts` で毎回当たる（CX-5）。
- 保存する個人情報は、メールアドレス・Google のアカウント ID・表示名・セッション ID と有効期限だけ（NFR-005）。上の「常に空」の列以外に、個人情報の列はない。

### 2.5 期限切れの `verification` の削除（`worker/scheduled.ts`。C-02）

- Better Auth は、戻り（API-002）で state を読んだときに使い終わった行を消す（成功でも失敗でも。better-auth 1.7.32 で確かめた。§10.1.1 の「`verification`」・UT-AU-022）。ログインを途中でやめたときと、bot が API-001 だけを呼んだときの行は残りうるため、**Better Auth の動きによらず、自分の定時の処理で消す**。
- `wrangler.jsonc` の `triggers.crons` に `"0 19 * * *"`（UTC 19:00 = マニラ 3:00。1 日 1 回）を足す。`triggers` は `env.staging`・`env.production` に引き継がれるので、最上位にだけ書く（2026-12-28 確認。wrangler 4.176.2 の設定の読み込みで `triggers` が引き継がれる項目として扱われている。C-11 の前半）。
- 処理: `DELETE FROM verification WHERE expires_at < :now`（Drizzle の `lt`）。`expires_at` がちょうど今の行は消さない（境界）。消した行数だけをログに出さず、エラーのときだけ「`verification cleanup failed`」と出す（行の中身は出さない）。
- 無料枠への影響: 消した行の分だけ書き込みに数える。1 日に作られる行の数を超えないので、§7.5 の見積りの内側。Cron Trigger の無料プランの上限（アカウントあたりの数）は要確認 C-11（後半は未確認のまま）。

### 2.6 `/api/auth/*` の受け口（`worker/auth/routes.ts`）

外から Better Auth に届くのは、次の 3 本だけ（基本設計 §6.1）。メソッドとパスの組が完全に一致しないものは、ログインしているかによらず 404（`code: "not_found"`）。

| API ID | メソッドとパス | 処理 |
|---|---|---|
| API-001 | `POST /api/auth/sign-in/social` | 書き込みの元の確認（§4.1）→ 本文を JSON として読み、オブジェクトで `provider === "google"` のときだけ通す（ほかは 400 `invalid_input`）→ **本文を決まった値に置き換えて** Better Auth に渡す: `{ "provider": "google", "callbackURL": "/", "errorCallbackURL": "/not-invited" }`。送られてきた `scopes`・`idToken`・`loginHint`・`requestSignUp`・`callbackURL` などは渡さない |
| API-002 | `GET /api/auth/callback/google` | そのまま Better Auth に渡す |
| API-003 | `POST /api/auth/sign-out` | 書き込みの元の確認（§4.1）→ そのまま Better Auth に渡す |

- API-001 の本文を置き換える理由: 送り手が `scopes` に `profile` を足すと本名を求められる、`idToken` を送ると Google の画面を通らない別のログインの道になる、などを、Better Auth の設定によらず塞ぐため（NFR-005・FR-002）。あわせて Better Auth の側でも `google.disableIdTokenSignIn: true` で ID トークンでのログインを閉じる（二重の守り。§2.2 の B-04 の `socialProviders.google` に書く。§10.1.1。2026-12-28 PM が採用）。
- 404 にする例（UT で確かめる）: `GET /api/auth/get-session`、`POST /api/auth/update-user`、`POST /api/auth/sign-up/email`、`POST /api/auth/sign-in/email`、`POST /api/auth/delete-user`、`GET /api/auth/list-sessions`、`GET /api/auth/error`、`GET /api/auth/ok`、`GET /api/auth/sign-in/social`、`POST /api/auth/callback/google`、`GET /api/auth/callback/github`。
- `/api/auth/*` の 404 は、`/api/auth` の下の最後に「ほかのすべて」を受ける処理を置いて返す（Hono の親の 404 まで落ちると、§3.3 の ① で 401 になってしまうため）。

## 3. 処理フロー

### 3.1 ログイン（1 回目・2 回目・許可していない・許可から外した）

```mermaid
sequenceDiagram
  actor U as メンバー
  participant P as 画面（SCR-01）
  participant R as authRoutes
  participant BA as Better Auth
  participant H as databaseHooks
  participant G as Google
  participant D as D1
  U->>P: 「Google でログイン」
  P->>R: POST /api/auth/sign-in/social {provider:"google"}
  R->>R: Origin・Content-Type の確認（403・415）
  R->>BA: 決まった本文に置き換えて渡す
  BA->>D: verification に 1 行
  BA-->>P: { url: Google の URL }
  P->>P: url の送り先が https://accounts.google.com か確かめる
  P->>G: 移る（範囲 openid email、select_account）
  G-->>R: GET /api/auth/callback/google?code&state
  R->>BA: そのまま渡す
  BA->>D: state を確かめ、verification の行を消す
  BA->>G: 認可コードの交換（メール・確認済みかを受け取る）
  alt 利用者がまだない（1 回目）
    BA->>H: user.create.before
    alt 確認済み・許可アドレスにある
      H-->>BA: name="" image=null にした値
      BA->>D: user を作る
      BA->>H: account.create.before（トークンを空に）
      BA->>D: account を作る
    else それ以外
      H-->>BA: false
      BA-->>U: /not-invited へ（行は増えない）
    end
  else 利用者がある（2 回目以降）
    Note over BA: updateAccountOnSignIn=false で account を書き換えない（書き換えても H で空）
  end
  BA->>H: session.create.before（IP・UA を空に、user を読んで許可アドレスを確認）
  alt 許可アドレスにある
    BA->>D: session を作る
    BA-->>U: Cookie を付けて / へ
  else 許可から外した
    H-->>BA: false
    BA-->>U: /not-invited へ（session は増えない）
  end
  U->>P: / を開く → GET /api/me → 同意前なら /welcome、済みなら SCR-04
```

### 3.2 `/api/auth/*` 以外の API の確認の順番（基本設計 §4.2）

```mermaid
flowchart TD
  A[要求] --> NS[no-store を付ける]
  NS --> IS{/api/auth/* か}
  IS -->|はい| AR[§2.6 authRoutes]
  IS -->|いいえ| S1{① セッションがある<br>（getSession）}
  S1 -->|ない・期限切れ・偽物| E401[401 unauthorized]
  S1 -->|ある| S2{② メールが確認済みで<br>いまの許可アドレスにある}
  S2 -->|ない| E401
  S2 -->|ある| S3{③ GET・HEAD 以外か}
  S3 -->|はい| O1{Origin が BETTER_AUTH_URL の origin と完全に一致}
  O1 -->|いいえ・なし| E403[403 forbidden]
  O1 -->|はい| O2{Content-Type が application/json}
  O2 -->|いいえ| E415[415 invalid_input]
  O2 -->|はい| BL{本文が 1024 バイト以下か<br>（limitBody。§4.8）}
  BL -->|超える| E413[413 invalid_input]
  BL -->|以下・本文なし| S4
  S3 -->|いいえ| S4{④ 同意済みか}
  S4 -->|まだ、かつ GET /api/me・POST /api/me/onboarding 以外| E403B[403 onboarding_required]
  S4 -->|済み、またはその 2 本| RT[各 API の処理。⑤ 運営者・⑥ 本人の確認は各機能の PR]
  RT --> NF[ルートがなければ 404 not_found]
```

### 3.3 Hono での登録の順番（`worker/app.ts`）

1. `app.use("*", noStore)`
2. `app.route("/auth", authRoutes)`（§2.6。最後に 404 を返すので、下の 3〜5 に落ちない）
3. `app.use("*", requireMember)`（① ②）
4. `app.use("*", checkWriteOrigin)`（③）→ `app.use("*", limitBody)`（本文の大きさ。§4.8。PR-4）
5. `app.use("*", requireOnboarded)`（④）
6. `app.route("/me", meRoutes)`、既存の `/health`・`/health/db`、以降の機能の API
7. `app.notFound(...)` → 404 `not_found`
8. `app.onError(handleUnexpectedError)`（§2.1 #15。PR-4）→ 500 `internal`。① の `getSession` が D1 のエラーで例外を投げたときなど、各ルートで受け止めていない例外はすべてここに来る。`noStore`（1）は例外のときの応答にも付ける

- ① の `getSession` は、期限の延長が起きると新しい `Set-Cookie` を返す。それを応答に引き継ぐ（Better Auth の `getSession` の `returnHeaders: true`。better-auth 1.7.32 で確かめた。§10.1.1 の「`getSession`」）。
- 「ログインしていない要求は、ルートがなくても 401」になる（例: `GET /api/does-not-exist` は、ログインなしで 401、ログインして同意済みで 404）。
- **既存の UT の改め方（PR-4）**: PR-4 で ①〜④ を入れると、既存の `worker/app.test.ts` の UT（`/api/health` の 200、`/api/health/db` の 0 行・2 行・503、「unknown API routes returns a JSON 404」）はログインなしでは 401 になり失敗する。PR-4 でこれらを **ログインして同意した状態の UT**（UT-AU-057）に改める。503 の分岐は、`failingDb`（§2.1 #37）で `app_meta` を読む SQL だけを失敗させて通す（DB 全体を壊すと ① の確認が先に失敗するため）。503 の本文は、基本設計 §4.2 のエラーの形に合わせて `{ "status": "error", "code": "internal" }` にする（いまの `{ status, message }` はやめる。HTTP の番号は 503 のまま）。404 の本文も `{ "status": "error", "code": "not_found" }` にする。`worker/index.test.ts` の UT は UT-AU-052 に改める。
- 許可から外した人の残っているセッションの行は、① ② で 401 にするだけで消さない（書き込みを増やさない。FR-006 の手順書で消す）。

### 3.4 初回の同意（SCR-03 → API-011）

```mermaid
sequenceDiagram
  actor U as メンバー
  participant P as 画面（SCR-03）
  participant A as API-011
  participant D as D1
  U->>P: 同意にチェック、表示名を入力
  P->>P: validateDisplayName（shared）。だめなら理由を表示して送らない
  P->>A: POST /api/me/onboarding {acceptTerms:true, displayName}
  A->>A: ①〜③（§3.2）、本文の検証（shared の同じ規則）
  alt 既に同意済み
    A-->>P: 409 conflict
  else 正しい
    A->>D: UPDATE user SET display_name, terms_accepted_at（WHERE id = 本人 AND terms_accepted_at IS NULL）
    A-->>P: 200 { status:"ok" }
    P->>P: refresh() で /api/me を読み直し、/ へ
  end
```

### 3.5 ログアウト（SCR-15 → API-003）

1. ヘッダーの「ログアウト」を押す → `signOut()`（`POST /api/auth/sign-out`、本文 `{}`、`Content-Type: application/json`）。
2. 成功したら `AuthProvider.clear()` で画面の中のログインの状態と、持っているデータを消し、`navigate("/login", { replace: true })`。
3. 応答が **4xx のとき**（セッションの期限切れなどで、サーバーにもうセッションがない）は **成功として扱い**、2 と同じく状態を消して `/login` に移す（ログアウトしたい人を、押しても進まない画面に残さないため）。画面の送る要求は自分のサイトからの JSON なので、§4.1 の 403・415 は起きない想定。万一起きてセッションが残っていても、SCR-01 は `/api/me` が 200 なら `/` に移す（§4.6）ので、ログアウトできていないことは画面で分かる。
4. 失敗したら（通信の失敗・5xx）、画面に「ログアウトできませんでした。もう一度お試しください」と出し、画面を移らない（セッションが残っているのに、ログアウトしたと思わせないため）。
5. 戻るボタンで `/` に戻ると、`RequireAuth` が `/api/me` を読み直し、401 なので SCR-01 に移る。データは表示しない（FR-005）。

## 4. 入出力仕様・バリデーション

### 4.1 書き込みの元の確認（`checkWriteOrigin`。§4.2 の行のとおり）

| 確認 | 規則 | だめなとき |
|---|---|---|
| 対象 | GET・HEAD 以外のすべての要求（`/api/auth/*` を含む）。本文のない DELETE も対象 | ― |
| `Origin` | `Origin` ヘッダーの値が、`new URL(env.BETTER_AUTH_URL).origin` と **文字列として完全に一致** | ない、`null`、違う（`https://app.example.evil.test`、末尾の `/` つき、ポートつき、`http:` など）→ 403 `forbidden` |
| `Content-Type` | `;` より前を取り出し、前後の空白を取って小文字にした値が `application/json` と完全に一致 | ない、`text/plain`、`application/x-www-form-urlencoded`、`multipart/form-data`、`application/jsonp`、`application/json-patch+json` → 415 `invalid_input` |

`/api/auth/*` 以外では、§3.2 のとおり ① ② のあとに行う。`/api/auth/*` では、**§2.6 の 3 本のどれかに一致したあとで最初に** 行う（3 本のうち書き込みの 2 本だけ。基本設計 §4.2 のとおり、3 本に一致しないものの 404 の判定が先）。

- `checkWriteOrigin` の中の順番: ① メソッドが GET・HEAD なら何も確かめずに次に渡す → ② `Origin` → ③ `Content-Type`（`isJsonContentType`）。`isJsonContentType` は `string | undefined` を受け、`undefined`（ヘッダーなし）は false。
- 全体の登録（§3.3 の 4）は PR-4 で入る。PR-3 の時点では書き込みの 2 本にしか付かず、①の GET・HEAD の分岐と `Content-Type` なしの分岐が通らないため、PR-3 で UT-AU-058 が `isJsonContentType` と `checkWriteOrigin` を直接呼んで確かめる（§7）。

### 4.2 API-010 `GET /api/me`

応答 200（`MeResponse`）:

```json
{ "status": "ok", "displayName": "太郎", "onboarded": true, "isAdmin": false }
```

- `displayName`: 同意前は `null`。
- `onboarded`: `display_name` と `terms_accepted_at` の両方があるとき `true`。
- `isAdmin`: `isAdminEmail(env, email)`。運営者は `ADMIN_EMAILS` **と** `ALLOWED_EMAILS` の両方にあるとき（許可アドレスから外せば運営者でもなくなる）。
- メールアドレス・Google のアカウント ID・利用者の ID は応答に入れない（画面で使わないため）。

### 4.3 API-011 `POST /api/me/onboarding`

要求（`OnboardingRequest`）:

```json
{ "acceptTerms": true, "displayName": "太郎" }
```

| 項目 | 規則 | だめなとき |
|---|---|---|
| 本文 | JSON のオブジェクト。読めない JSON・配列・`null` は不可。知らない項目は無視する | 400 `invalid_input` |
| `acceptTerms` | 真偽値の `true` だけ（`"true"`・`1` は不可） | 400 `invalid_input` |
| `displayName` | `validateDisplayName`: 文字列であること（数値・`null`・項目なし・オブジェクトなど、文字列でなければ `required`）→ `trim()`（全角の空白も取れる）→ **見た目が空でない**（下の注。空白と幅のない文字だけなら `required`）→ **使えない文字がない**（下の注）→ 見た目の文字数（`Intl.Segmenter` の書記素）が 20 以下 → UTF-8 で 60 バイト以下（文字数の上限の 3 倍。§4.3） | 400 `invalid_input` |
| 状態 | まだ同意していないこと | 409 `conflict` |

- 応答 200: `{ "status": "ok" }`。保存するのは `trim()` 後の表示名と、今の日時（ms）。
- 保存は `WHERE id = :本人 AND terms_accepted_at IS NULL` で 1 行だけ。0 行なら 409（同時に 2 回送られたとき）。
- 使えない文字（PM の決定、2026-12-27）: `trim()` のあとの表示名に、次のどれかが 1 つでもあれば不可。
  - 制御文字（Unicode の一般カテゴリー Cc。U+0000〜001F、U+007F〜009F。途中の改行・タブを含む）
  - 文字の向きを変える記号: U+202A〜202E、U+2066〜2069、U+200E・U+200F、U+061C（ALM）（投稿の一覧などで、表示名のあとの文字の並びを入れ替えて見せることができるため）
  - 対になっていないサロゲート（U+D800〜DFFF が 1 つだけで現れるもの。2026-12-28 PM の決定）。正しい UTF-8 にならず、保存や表示で別の文字（U+FFFD）に化けるため。JSON の `"\ud83d"` のような書き方で送られうる。対になったもの（絵文字など）は使える
  - ZWJ（U+200D）は不可にしない（絵文字の家族などの組み立てに使うため）。上にない記号（U+200B・U+2028 など）も、名前の中に見える文字があれば不可にしない（見た目が空の名前は次の注で止める）
  - 判定は正規表現 `/[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u` の 1 つにまとめる（分岐を増やさない）。`u` フラグの下では、対になったサロゲートは 1 つの文字として読まれ、対になっていないものだけが `\p{Cs}` に当たる
- 見た目が空の名前（2026-12-28 PM の決定）: `trim()` のあとの表示名から、空白（`\p{White_Space}`）と、幅がなく表示されない文字（`\p{Default_Ignorable_Code_Point}`。ZWJ・U+200B・U+200C・U+2060・U+FEFF・異体字セレクター・ハングルの埋め字 U+3164 など）を取り除いて空になるなら、`required`（空と同じ扱い。画面の文言も `displayNameRequired`）。取り除くのは判定のときだけで、保存するのは `trim()` のあとの値のまま（絵文字の中の ZWJ も残る）。判定は空文字の判定と 1 つにまとめる（`value.replace(…, "") === ""`。分岐を増やさない）。見える形の空白に似た記号（点字の空白 U+2800 など）は、本書の範囲では止めない
  - 注: 文字の向きを変える記号（U+202A〜202E など）は `\p{Default_Ignorable_Code_Point}` にも入るので、それ **だけ** の名前（`"\u202E"` だけなど）は、見た目が空の判定が先に当たって `invalid_char` ではなく `required` になる（見える文字と一緒なら `invalid_char`。UT-AU-121）
  - 基本設計 §4.3 の表示名の規則（1〜20 文字、前後の空白を取る）への追加。基本設計の変更としては扱わない（§10.2 P-6）
- `validateDisplayName` の戻り値: `{ ok: true, value: string } | { ok: false, reason: "required" | "invalid_char" | "too_long" | "too_many_bytes" }`。確かめる順番は上の表のとおり（`required` → `invalid_char` → `too_long` → `too_many_bytes`）。`required` になるのは、文字列でないとき（JSON の数値 `123`・`null`・項目なし（`undefined`）など）と、`trim()` のあとが空か、見た目が空のとき。画面は常に文字列を渡すので、文字列でない場合はサーバーで送られてきたときだけ起きる（UT-AU-102 で確かめる）。画面は `reason` で文言を出し分ける。サーバーは `reason` を応答に入れず `invalid_input` だけを返す（§4.2 のエラーの形）。

### 4.4 API-001〜003 の応答（Better Auth）

| API | 正常 | 異常 |
|---|---|---|
| API-001 | 200 `{ "url": "https://accounts.google.com/...", "redirect": true }`（better-auth 1.7.32 の形。`Location` ヘッダーも付く。§10.1.1 の「API-001 の応答」）。`verification` に 1 行 | 403・415（§4.1）、400（本文が JSON でない、`provider` が `google` でない） |
| API-002 | 302。成功は `Location: /`（`Set-Cookie` にセッション）。失敗（許可していない、確認済みでない、state の誤り、Google の失敗）は `Location: /not-invited?error=...` | ― |
| API-003 | 200。`session` の行を消し、Cookie を消す `Set-Cookie` | 403・415（§4.1） |

### 4.5 エラーの `code`（`shared/api.ts` の `ErrorCode`）

本書の範囲で使うもの: `unauthorized`（401）、`forbidden`（403）、`onboarding_required`（403）、`not_found`（404）、`conflict`（409）、`invalid_input`（400・415）、`internal`（500、API-091 の 503。§5）。`invalid_input` は本文の大きさの上限を超えたとき（413。§4.8）にも使う。応答の形は `{ "status": "error", "code": "<code>" }`（基本設計 §4.2）。`onboarding_required` は §4.2 の例にない記号で、画面が SCR-03 に移すために足す。

### 4.6 画面

ルーティング（`react-router`。§8）:

| パス | 画面 | 門番 |
|---|---|---|
| `/login` | SCR-01 | なし（公開）。表示のときに `refresh()` を呼び、ログイン済み（`/api/me` が 200）なら `/` に移る |
| `/not-invited` | SCR-02 | なし（公開）。API を呼ばない（`refresh()` も呼ばない） |
| `/terms` | SCR-12（#42。本文は features.md PR-F10） | なし（公開）。`RequireAuth` の外に置く。API を呼ばない（`refresh()` も呼ばない）。ログインしていない人も SCR-01 のリンクから読める |
| `/privacy` | SCR-13（#42。本文は features.md PR-F10） | なし（公開）。`/terms` と同じ |
| `/welcome` | SCR-03 | `RequireAuth`（ログインなし → `/login`）。同意済みなら `/` に移る |
| `/` | SCR-04（仮） | `RequireAuth` + `RequireOnboarding`（同意前 → `/welcome`） |
| `*`（知らないパス） | 文言 `notFound`（§4.7）だけを出す。画面の ID はない。部品は `src/App.tsx` の中に置く（§2.1 #30。PR-5） | `RequireAuth` + `RequireOnboarding`（ログインなし → `/login`、同意前 → `/welcome`）。基本設計 SCR-03 の「済むまでほかの画面に進めない」に合わせ、同意前の人には知らないパスでも文言を出さず SCR-03 に移す（PR-6 の PM の判断。PR-5 では `/welcome` のルートがなく、付けると同意前の人が `/welcome` → `*` → `/welcome` と移り続けるため、`RequireAuth` だけにしていた） |
| そのほか | 各機能の PR で足す。どれも `RequireAuth` + `RequireOnboarding` の下に置く | |

`AuthProvider` の動き: 全体を包むが、**自分からは `/api/me` を読まない**（初めの状態は「未確認」）。`/api/me` を読むのは、`RequireAuth` と SCR-01 が表示のときに `refresh()` を呼んだときだけ。だから、門番のない SCR-02（`/not-invited`）を開いても API は 1 本も呼ばれない。

`RequireAuth` の動き: 共通の枠（`App.tsx` の門番の下の枠。#30）が表示されるたびに `refresh()` を 1 回呼ぶ（子のルートの切り替え、たとえば `/` から知らないパスへの移動では読み直さない）。`/api/me` を読み終えるまでは「読み込み中」だけを出す（「未確認」のときも同じ。データも画面の部品も出さない）。401 → `/login`（`replace`）。通信の失敗・5xx → 「接続できません。もう一度お試しください」と再読み込みのボタン（押すと `refresh()`）。「読み込み中」と「接続できません」の表示は、どちらも `main` の中にアプリ名の見出し（`h1`）と一緒に出す（枠の `Header`・`main` を出す前なので、画面の目印がなくならないように）。再読み込みのボタンを押してまた接続できなかったときは、出し直したボタンにフォーカスを戻す（読み込み中はボタンが消えてフォーカスが外れるため。最初の表示ではフォーカスを動かさない）。「接続できません」の文言には `id` を付け、再読み込みのボタンの説明（`aria-describedby`）にする（ボタンは接続できなかったときだけ出るので、いつも付ける。PR-6）。ほかの API が後から 401 を返したときも、`AuthProvider.clear()` → `/login`、`onboarding_required` なら `/welcome` に移る。この処理は `useAuth()` が返す `handleApiError(error)`（`src/auth/AuthProvider.tsx`。§2.1 #23）にまとめ、各画面は API のエラーをこれに渡す（ほかのエラーはそのまま投げ直し、各画面が出す）。

| 画面 | 表示 | 操作 |
|---|---|---|
| SCR-01 ログイン | アプリ名、「Google でログイン」のボタン、利用規約（`/terms`）とプライバシーポリシー（`/privacy`）へのリンク。データは 1 件も出さない | ボタン → `startGoogleSignIn()`。押したあとは、終わるまでボタンを押せなくする。応答の `url` の送り先（`origin`）が `https://accounts.google.com` でなければ移らず、エラーを出す（よそのサイトに移されないように）。失敗したら「ログインを始められませんでした」を出し、押せる状態に戻ったボタンにフォーカスを戻す。失敗したときだけ、この文言（`id` を付ける）をボタンの説明（`aria-describedby`）にする（PR-6）。Google の画面からブラウザの戻るボタンで戻り、ページが bfcache から復元されたとき（`pageshow` の `event.persisted` が true）は、ボタンを押せる状態に戻す（押せないまま残らないように） |
| SCR-02 招待されていません | 「招待されていません」と「招待されたメールアドレスの Google アカウントでログインしてください。うまくいかないときは、時間をおいてもう一度お試しください。」。ログイン画面へのリンク | URL の `error` の値は表示しない（Better Auth の内部の理由を見せない。許可していない理由も区別しない） |
| SCR-03 はじめての設定 | 説明、利用規約・プライバシーポリシーへのリンク（新しいタブ、`rel="noopener noreferrer"`。入力中の表示名を失わないように）、「利用規約とプライバシーポリシーに同意します」のチェック、表示名の入力（「1〜20 文字。投稿に表示されます。Google の名前は使いません」）、「はじめる」のボタン | チェックが入るまでボタンを押せない。押したら `validateDisplayName` で確かめ、だめなら理由（必須・使えない文字・20 文字まで・長すぎる文字）を入力欄の下に出す。成功したら `refresh()` → `/`。400 → 送信のボタンの下に `errorInvalidInput`（「入力の内容を確かめて、もう一度お試しください。」。入力欄の規則の文言ではなく、入力欄の `aria-invalid` も付けない）、409 → `refresh()` → `/`、401・`onboarding_required` → `handleApiError`、そのほか（500・通信の失敗など）→ `errorUnknown`。400 とそのほかの失敗のあとは、押せる状態に戻ったボタンにフォーカスを戻し、失敗したときだけ文言（`id` を付ける）をボタンの説明（`aria-describedby`）にする（送っている間はボタンを押せなくするため。PR-6）。同意のチェックがない間は、表示名の欄で Enter を押しても送られない（押せないボタンしかないため） |
| SCR-12 利用規約・SCR-13 プライバシーポリシー | 見出し（`termsTitle`・`privacyTitle`）と本文（制定日、各節の見出しと段落、ログイン画面に戻るリンク。features.md §4.7.2・§4.9。PR-F10 で仮のページの「準備中です。」を置き換えた） | なし |
| SCR-15 ヘッダー（この範囲） | アプリ名、「ログアウト」のボタン | §3.5 |

- 入力欄の `maxLength` は使わない（ブラウザは見た目の文字ではなく UTF-16 の単位で数えるため、規則と食い違う）。
- 画面の文言はすべて `src/i18n/messages.ts`（§4.7）。表示名は React の文字の表示だけで出す。

### 4.7 足す文言（`src/i18n/messages.ts`。日本語だけ。§1.4 #3 の変更のあと）

`loginTitle`、`loginWithGoogle`、`loginStartFailed`、`termsLink`、`privacyLink`、`notInvitedTitle`、`notInvitedBody`、`backToLogin`、`welcomeTitle`、`welcomeLead`、`agreeTerms`、`displayNameLabel`、`displayNameHelp`、`displayNameRequired`、`displayNameInvalidChar`（「改行や、文字の向きを変える記号などは使えません」）、`displayNameTooLong`、`displayNameTooManyBytes`、`welcomeSubmit`、`logout`、`logoutFailed`、`loading`、`connectionError`、`retry`、`errorInvalidInput`、`errorUnknown`、`notFound`（「ページが見つかりません」。知らないパスで出す。§4.6。PR-5）、`termsTitle`（「利用規約」）・`privacyTitle`（「プライバシーポリシー」）（SCR-12・13 の見出し。§4.6。PR-5。PR-5 で足した仮のページの文言 `comingSoon`（「準備中です。」）は、features.md PR-F10 で使わなくなったので消した。本文の文言は features.md §4.8・§4.9）。

### 4.8 要求の本文の大きさの上限（`worker/middleware/body-limit.ts`。PR-4。§9 の注）

| 項目 | 決めたこと |
|---|---|
| 上限 | **1KB（1024 バイト）まで**。ちょうど 1024 バイトは通し、1025 バイトから止める（2026-12-28 PM の依頼の案。本書に値がなかったため。いまの本文は API-001 が `{"provider":"google"}`、API-011 が表示名 60 バイトまでで、どちらも十分に小さい） |
| 超えたとき | **413 `invalid_input`**（§4.2 のエラーの形。`ErrorCode` は増やさない）。保存しない。ログは出さない |
| 数え方 | Hono の `bodyLimit`: `Content-Length` があればその値で、中身を読まずに止める。`Content-Length` がない（`Transfer-Encoding` つきなど）ときは、読みながら数えて超えたら止める |
| 対象 | GET・HEAD 以外の要求で、本文があるもの。`/api/auth/*` では API-001・003 の 2 本（`routes.ts` で `checkWriteOrigin` のすぐあと）。それ以外の API では、§3.3 の 4 の `checkWriteOrigin` のすぐあと（① ② ③ のあと、④ の前）。API-002（GET）には付けない |
| 順番の理由 | ログインしていない要求は、本文が大きくても 401 にする（NFR-002 (1)。§3.2）。`/api/auth/*` では、3 本に一致しないものの 404 が先（§2.6） |
| 以後の機能 | 1KB を超える本文が要る API（投稿の本文など）を足す PR で、その API の上限を詳細設計で決め、この共通の上限との関係（その API だけ広げるなど）を書く |

- 注（`Content-Length` が正しくないとき）: `bodyLimit` は `Content-Length` があればその値だけを見て、本文を読まない。そのため、**`Content-Length` が嘘（実際の本文より小さい値）のときや、数値でないとき（`parseInt` が `NaN` になり、上限との比べ方が「超えない」になる）は、この判定を通る**（UT の中で `Request` を直接作って渡すと、そのまま通ることを 2026-12-28 に確かめた。UT には残していない）。本番では HTTP の仕組みで実害がない: HTTP/1.1 では、`Content-Length` が数値として正しくない要求はサーバーが 400 で断る決まりで、本文の長さは `Content-Length` の値で決まる（RFC 9112 §6.3）。そのため Worker に届く本文は `Content-Length` の値の分までで、値が 1024 以下なら届く本文も 1024 バイト以下になる。HTTP/2・3 でも、`Content-Length` と実際の本文の長さが違う要求は不正な要求として扱われる（RFC 9113 §8.1.1、RFC 9114 §4.1.2）。この注は HTTP の仕様からの判断で、本番で試したものではない
- UT（UT-AU-060）は、2 つの数え方を分けて確かめる: `Content-Length` を明示した要求（1 つ目の判定）と、ストリームの本文で `Content-Length` のない要求（読みながら数える側）。`app.request` に文字列の本文を渡すと `Content-Length` が付かず、読みながら数える側に入るため

## 5. エラー処理

| 場面 | 応答・画面 | 保存 | ログ |
|---|---|---|---|
| ログインなし・偽物の Cookie・期限切れ | 401 `unauthorized` → SCR-01 | しない | 出さない（正常の範囲） |
| 許可から外した人のセッション | 401 `unauthorized` → SCR-01 | しない（行も消さない） | 出さない |
| 書き込みの元が違う | 403 `forbidden`／415 `invalid_input` | しない | 出さない |
| 本文が 1KB を超える（§4.8） | 413 `invalid_input` | しない | 出さない |
| 同意前 | 403 `onboarding_required` → SCR-03 | しない | 出さない |
| `/api/auth/*` の 3 本以外 | 404 `not_found` | しない | 出さない |
| 許可していない・確認済みでないアドレスでのログイン | `/not-invited` へ移る（SCR-02） | `user`・`account`・`session` を作らない | Better Auth のログはメールを `<email>` に置き換える（B-19） |
| state の誤り・Google のエラー・Google との通信の失敗 | `/not-invited` へ移る | 作らない | 同上 |
| API-011 の入力の誤り | 400 `invalid_input` | しない | 出さない |
| API-011 の二重送信 | 409 `conflict` | 1 回目だけ | 出さない |
| D1 のエラー（me・onboarding） | 500。応答は `{ status: "error", code: "internal" }`（中身を出さない） | しない | `"me route failed"` などの決まった文と、エラーの種類だけ。メール・表示名は出さない |
| D1 のエラー（API-091 `/api/health/db`） | 503。応答は `{ status: "error", code: "internal" }`（基本設計 §4.2 の形。中身を出さない） | しない | 既存のとおり `"DB health check failed"` とエラー |
| ① の `getSession` が D1 のエラーで例外を投げた、ほか各ルートで受け止めていない例外 | 500。`app.onError` の `handleUnexpectedError`（§2.1 #15・§3.3 の 8）が `{ status: "error", code: "internal" }` を返す（`Cache-Control: no-store` つき） | しない | 決まった文 `"unexpected error"` だけ。例外の本文・スタック・要求の URL・メールアドレスは出さない（UT-AU-059） |
| 定時の削除の失敗 | ― | ― | `"verification cleanup failed"` |
| 画面: 通信の失敗 | 「接続できません」と再読み込み | ― | ― |

- `internal` も §4.5 の `ErrorCode` に入れる。
- 秘密の値（`BETTER_AUTH_SECRET` など）が未設定のとき: `ALLOWED_EMAILS` が空か未設定なら **だれも許可しない**（閉じた側に倒す）。`BETTER_AUTH_SECRET`・`GOOGLE_CLIENT_SECRET` が未設定なら、Better Auth がエラーにする（`/api/auth/*` 以外では §3.3 の 8 で 500 `internal`。ログインできないだけで、データは出ない）。ローカルの dev と E2E、CI の E2E では、これを避けるため `.dev.vars.example` を `.dev.vars` に写す（§2.1 #34・#38・#39）。

## 6. テスト観点（UT で確認する正常系・異常系・境界値）

- Worker の UT は `@cloudflare/vitest-plugin` の workerd の中で、本物のローカルの D1（マイグレーション済み）に対して行う。Google への通信（トークンの交換。ID トークンの署名の確認で公開鍵を取りに行く版なら、それも）は `vi.spyOn(globalThis, "fetch")` で偽物に置き換え、想定外の宛先への通信はテストを失敗させる（`test/auth-helpers.ts` の `mockGoogle`）。ID トークンの作り方: better-auth 1.7.32 は戻りで ID トークンの署名を確かめないので、偽物は署名なしの JWT でよい（公開鍵の取得は起きない。§10.1.1 の「ID トークンの署名」）。
- ログインの UT は、`POST /api/auth/sign-in/social` → 応答の Google の URL から `state` を取る → `GET /api/auth/callback/google?code=...&state=...`（Cookie を引き継ぐ）の順で、本物と同じ道を通す（`signIn` ヘルパー）。
- テスト用の許可アドレスは `member@example.com`・`admin@example.com`（運営者）など `@example.com` だけ（HNS-043 (5)）。
- 「空」の確認は、D1 の行を直接 `SELECT` して確かめる（応答だけで判定しない）。
- 期待値を検証しない UT は作らない（phase-implement スキル）。

### 6.1 Worker の UT

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-AU-001 | allowlist | 正常 | `parseEmailList(" A@Example.com , b@example.com ,,")` | `["a@example.com", "b@example.com"]` | FR-002, FR-003 |
| UT-AU-002 | allowlist | 境界 | `ALLOWED_EMAILS` が未設定・空文字・`" , "` | だれも許可しない（`isAllowedEmail` が常に false） | FR-002 |
| UT-AU-003 | allowlist | 異常 | `xa@example.com`、`a@example.com.evil.test`、`a@example.co` を `a@example.com` だけの一覧で判定 | すべて false（完全な一致だけ） | FR-002 |
| UT-AU-004 | allowlist | 境界 | `" A@EXAMPLE.COM "` を `a@example.com` の一覧で判定 | true（小文字・空白の除去） | FR-002 |
| UT-AU-005 | allowlist | 正常・異常 | `isAdminEmail`: ADMIN と ALLOWED の両方にある／ADMIN だけにある／ALLOWED だけにある | true／false／false | FR-002, FR-032 |
| UT-AU-006 | hooks | 正常 | `user.create.before`: 確認済み・許可アドレス・`name` と `image` に値あり | `name: ""`、`image: null` にした値を返す。`email` はそのまま | NFR-005 |
| UT-AU-007 | hooks | 異常 | `user.create.before`: 許可していないアドレス／`emailVerified: false`／`emailVerified` がない | `false` | FR-002, NFR-005 |
| UT-AU-008 | hooks | 正常 | `user.update.before`: `name`・`image` を含む更新／含まない更新 | 含むときは空にする。含まないときは項目を足さずそのまま返す | NFR-005 |
| UT-AU-009 | hooks | 正常 | `account.create.before`・`update.before`: トークン 3 種・有効期限 2 種・`scope`・`password` に値あり | すべて `null`。`accountId`・`providerId`・`userId` はそのまま | NFR-005 |
| UT-AU-010 | hooks | 正常・異常・境界 | `session.create.before`: 許可された利用者／許可から外した利用者／確認済みでない利用者／存在しない `userId` | 1 つめだけ `ipAddress`・`userAgent` を `null` にした値、ほかは `false` | FR-002, FR-003, NFR-005 |
| UT-AU-011 | hooks | 正常 | `session.update.before`: `ipAddress`・`userAgent` に値あり | `null` にする | NFR-005 |
| UT-AU-012 | ログイン | 正常 | API-001 の応答の Google の URL | 送り先が `https://accounts.google.com`、`scope` が `openid email` だけ（`profile` がない）、`prompt=select_account`。`verification` が 1 行増える | FR-001, NFR-005 |
| UT-AU-013 | ログイン | 正常 | 許可アドレスでの 1 回目のログイン（要求に `CF-Connecting-IP`・`X-Forwarded-For`・`User-Agent` を付け、Google の偽物は名前・画像・トークン 3 種を返す） | 302 で `Location: /`。`user`・`account`・`session` が 1 行ずつ。`user.name = ''`、`user.image` は空、`account` のトークン・有効期限・`scope` は空、`session.ip_address`・`user_agent` は空。ID は UUID の形。`session.expires_at` は今から 7 日後（±1 分） | FR-001, NFR-005（基本設計 §5.3 受入基準 1） |
| UT-AU-014 | ログイン | 正常 | UT-AU-013 の `Set-Cookie` | `HttpOnly`・`Secure`・`SameSite=Lax`、名前が `__Secure-` で始まる（テストの `BETTER_AUTH_URL` は https のダミーで上書きする。§2.1 #35） | NFR-002 |
| UT-AU-015 | ログイン | 正常 | **2 回目のログイン**（同じ Google アカウント。偽物は 1 回目と違う新しいトークンを返す） | `user`・`account` は 1 行のまま、`session` は 2 行。UT-AU-013 と同じ列がすべて空のまま。新しい `session` の行も空 | FR-001, NFR-005（受入基準 2） |
| UT-AU-016 | セッション | 正常 | 期限の延長: `session` の行の `expires_at` を「今 + 6 日 − 1 分」に書き換えてから、IP・UA を付けて `GET /api/me` | 200。`expires_at` が今から 7 日後に延びる。`ip_address`・`user_agent` は空のまま。応答に新しい `Set-Cookie` がある（`/api/me`・`requireMember`・`Set-Cookie` の引き継ぎが入る **PR-4** で行う） | FR-001, NFR-005（受入基準 3） |
| UT-AU-017 | ログイン | 異常 | 許可していないアドレスでの 1 回目のログイン | 302 で `Location` のパスが `/not-invited`。`user`・`account`・`session` の行数が変わらない | FR-002, NFR-005（受入基準 4） |
| UT-AU-018 | ログイン | 異常 | 許可アドレスだが、Google が `email_verified: false` を返す | UT-AU-017 と同じ | FR-002 |
| UT-AU-019 | ログイン | 異常 | **許可から外した人の 2 回目のログイン**: 許可した状態で 1 回目 → `ALLOWED_EMAILS` から外した `env` で 2 回目（偽物は新しいトークンを返す） | 302 で `/not-invited`。`session` の行数が 1 回目のあとと同じ。`account` のトークンは空のまま | FR-002, FR-003, NFR-005（受入基準 5） |
| UT-AU-020 | ログイン | 境界 | Google が `A@Example.COM` を返し、許可アドレスは `a@example.com` | ログインできる | FR-002 |
| UT-AU-021 | ログイン | 異常 | 戻りの `state` が違う／ない、Google のトークンの交換が 500 を返す、Google が `error=access_denied` で戻す | どれも `/not-invited` へ。`user`・`account`・`session` は増えない | FR-001, FR-002 |
| UT-AU-022 | ログイン | 正常 | ログインが成功したあとの `verification` | 使い終わった行が残っていない（Better Auth の動き。残る版なら UT-AU-047 の削除で消えることを確かめ、本書を直す） | C-02 |
| UT-AU-023 | authRoutes | 異常 | §2.6 の 404 の例のすべてを、ログインなしとログインした状態の両方で送る | すべて 404 `not_found`。`POST /api/auth/update-user`（`{"name":"本名","image":"https://..."}`）のあと `user.name`・`image` は空のまま | FR-002, NFR-005 |
| UT-AU-024 | authRoutes | 異常 | API-001 に、`Origin` なし／違う `Origin`／`text/plain` | 403／403／415。`verification` の行数が変わらない | NFR-002 |
| UT-AU-025 | authRoutes | 異常 | API-001 の本文が JSON でない／`provider: "github"`／配列 | 400 `invalid_input`。`verification` が増えない | FR-001 |
| UT-AU-026 | authRoutes | 正常 | API-001 に `scopes: ["profile"]`、`callbackURL: "https://evil.test/"`、`idToken: {...}` を付けて送る | Google の URL の `scope` は `openid email` だけ。ログインのあとの戻り先は `/`。ID トークンでのログインは起きない（`session` が増えない） | NFR-005, FR-002 |
| UT-AU-027 | 共通 | 異常 | ログインなしで、登録されているすべての API（`app.routes` から `/api/auth/*` 以外を列挙。今は `GET /api/health`・`GET /api/health/db`・`GET /api/me`・`POST /api/me/onboarding`）と、ない API（`GET /api/does-not-exist`） | すべて 401 `unauthorized`。**以後の機能の PR で API を足すと、この UT が自動で対象に含める** | FR-002, NFR-002 (1) |
| UT-AU-028 | 共通 | 異常 | ログインなしで、`POST /api/me/onboarding` を `Origin` なし／違う `Origin`／`text/plain` で送る | すべて 401（403・415 ではない）。保存されない | NFR-002 (1)（§4.2 の順番） |
| UT-AU-029 | 共通 | 異常 | 偽物の Cookie／署名の違う Cookie／`expires_at` が過去のセッション | 401 | FR-002 |
| UT-AU-030 | 共通 | 異常 | 許可から外した人の、残っているセッションでの `GET /api/me` | 401（次のリクエストから拒否） | FR-003 |
| UT-AU-031 | 共通 | 異常 | ログインした状態で、`POST /api/me/onboarding` を `Origin` なし／違う `Origin`（`https://<自分>.evil.test`、末尾 `/` つき、`http:`、`null`） | 403 `forbidden`。保存されない | NFR-002 |
| UT-AU-032 | 共通 | 異常・境界 | ログインした状態で、`Content-Type` が なし／`text/plain`／`application/x-www-form-urlencoded`／`multipart/form-data`／`application/jsonp`／`application/json-patch+json` | 415 `invalid_input`。保存されない | NFR-002 |
| UT-AU-033 | 共通 | 正常・境界 | `Content-Type` が `application/json`／`application/json; charset=utf-8`／`Application/JSON`／` application/json ;charset=UTF-8` | 通る（同意が保存される） | NFR-002 |
| UT-AU-034 | 共通 | 異常 | ログインして同意済みで、本文のない `DELETE /api/does-not-exist`（`Content-Type` なし）／JSON つき | 415／404 | NFR-002 |
| UT-AU-035 | 共通 | 正常 | 200・401・403・404・415 の応答と、API-001〜003 の応答 | すべて `Cache-Control: no-store` | FR-005 |
| UT-AU-036 | 同意 | 異常 | 同意前に `GET /api/health`・`GET /api/health/db` | 403 `onboarding_required` | FR-004 |
| UT-AU-037 | 同意 | 正常 | 同意前に `GET /api/me` | 200 `{ displayName: null, onboarded: false, isAdmin: false }`。メール・ID・本名の項目がない | FR-004, NFR-005 |
| UT-AU-038 | 同意 | 正常 | `POST /api/me/onboarding {acceptTerms:true, displayName:" 太郎 "}` | 200。`display_name = '太郎'`、`terms_accepted_at` は今（±1 分）。そのあと `GET /api/health` が 200、`GET /api/me` が `onboarded: true` | FR-004 |
| UT-AU-039 | 同意 | 異常 | `acceptTerms` が `false`／ない／`"true"`／`1` | 400 `invalid_input`。行が変わらない | FR-004 |
| UT-AU-040 | 同意 | 境界 | 表示名: `""`／`"　 "`（全角と半角の空白だけ）／1 文字／20 文字（半角）／21 文字／日本語 20 文字（60 バイト）／絵文字の家族（👨‍👩‍👧、1 文字 18 バイト）を 3 個／4 個／JSON の数値 `123`（文字列の `"123"` ではない）／`null`／ない | 400／400／200／200／400／200／200（54 バイト）／400（72 バイト）／400／400／400 | FR-004, NFR-002 |
| UT-AU-041 | 同意 | 異常 | 本文が JSON でない／配列／`null` | 400 `invalid_input` | NFR-002 |
| UT-AU-042 | 同意 | 異常 | 同意済みでもう一度送る | 409 `conflict`。表示名と日時が変わらない | FR-004 |
| UT-AU-043 | me | 正常 | `admin@example.com` の `GET /api/me`／`member@example.com` | `isAdmin: true`／`false` | FR-032 |
| UT-AU-044 | 同意 | 異常 | D1 のエラー: ログインした同意前の利用者で、表示名を保存する SQL（`UPDATE` で `display_name` を含むもの）だけが失敗する DB（`failingDb`）を渡して `POST /api/me/onboarding`（DB 全体を壊すと ① で先に失敗するため） | 500 `internal`。ログにメール・表示名がない | HNS-043 (6) |
| UT-AU-045 | ログアウト | 正常 | ログインした状態で API-003 | 200。その `session` の行が消える。Cookie を消す `Set-Cookie`（同じ Cookie での `GET /api/me` が 401 になることは、`/api/me` が入る PR-4 の UT-AU-056 で確かめる） | FR-005 |
| UT-AU-046 | ログアウト | 異常・境界 | API-003 を `Origin` なし（403、`session` が残る）／ログインなしで呼ぶ（500 にならず、行は変わらない）／期限切れのセッションで呼ぶ（同じ利用者で `session` を 2 行作り、1 行だけを期限切れにして、その Cookie で呼ぶ） | 左のとおり。期限切れのセッションでは、**その Cookie の `session` の行だけが消え、`user`・`account`・ほかの `session` は変わらない**（better-auth 1.7.32 の動き。§10.1.1。2026-12-28 PM 判断）。ログインなし・期限切れの応答は 200（1.7.32 で確かめた。画面は 2xx・4xx をどちらも成功として扱う。§3.5 の 3、UT-AU-117） | FR-005, NFR-002 |
| UT-AU-047 | 定時の削除 | 正常・境界 | `verification` に、期限が 過去／ちょうど今／未来 の 3 行を入れて `deleteExpiredVerifications(db, now)` | 過去の 1 行だけ消える | C-02 |
| UT-AU-048 | 定時の削除 | 正常・異常 | `worker/index.ts` の `scheduled` を呼ぶ／D1 のエラー | 期限切れが消える／例外を外に投げず `verification cleanup failed` だけをログに出す | C-02 |
| UT-AU-049 | ログ | 正常・境界 | `sanitizeLogMessage("user A.b+c@example.com not allowed")`、200 文字を超える文、`%40` を含む区切り（アドレスの部分が小文字・大文字）、空白も `@` もない 10 万文字の文 | メールが `<email>` に置き換わる（`%40` を含む区切りも）。区切りの空白は残る。200 文字で切れる（符号位置で数える）。10 万文字でも 1000ms 以内に終わる（長さの 2 乗の処理なら約 11 秒かかるので検出できる） | HNS-043 (6) |
| UT-AU-050 | ログ | 異常 | UT-AU-017・019 の実行中の `console.log`・`info`・`warn`・`error` の呼び出しをすべて記録 | どの引数にもテストのメールアドレスが含まれない | HNS-043 (6) |
| UT-AU-051 | 設定 | 正常 | `getAuth(env)` を同じ `env` で 2 回／別の `env` で呼ぶ | 同じもの／別のもの。`BETTER_AUTH_URL` が `http:` のとき Cookie に `Secure` と `__Secure-` が付かない | NFR-002 |
| UT-AU-052 | 入口 | 正常 | `worker/index.ts` の `fetch` で、ログインなしの `/api/health` | 401（既存の「routes /api requests」の UT を改める） | FR-002 |
| UT-AU-053 | スキーマ | 正常 | `worker/db/schema.ts` の 4 つのテーブルごとに `getTableConfig`（`drizzle-orm/sqlite-core`）を呼び、外部キー・一意・索引を §2.4 の表と照合する。外部キーは各要素の `reference()` を呼んで参照先と `onDelete` を取り出す | `session.user_id`・`account.user_id` → `user.id`（`cascade`）。一意: `user.email`、`session.token`、`account` の `provider_id` + `account_id`。索引: `session.user_id`、`account.user_id`、`verification.identifier`。`verification.expires_at` に索引がない。§2.4 にない外部キー・一意・索引がない | FR-001, NFR-005（§7 の関数のカバレッジ） |
| UT-AU-054 | ログ | 正常・異常 | `authLogger` を Better Auth を通さずに直接呼ぶ: `level` が `error` で、メッセージにメールアドレスがあり、追加の引数（メールを含むオブジェクト・`Error`）がある／`level` が `warn`・`info`・`debug` | `error` のときだけ `console.error` が 1 回呼ばれ、引数は `sanitizeLogMessage` 後の文 1 つだけ（メールが `<email>`、追加の引数は出さない）／ほかの `level` では `console` のどの関数も呼ばれない | HNS-043 (6) |
| UT-AU-055 | 同意 | 異常・境界 | API-011 の表示名: `"太\u0000郎"`／`"太\n郎"`／`"太\t郎"`／`"a\u007Fb"`／`"a\u009Fb"`／`"\u202Eabc"`／`"a\u202Ab"`／`"a\u2066b"`／`"a\u2069b"`／`"a\u200Eb"`／`"a\u200Fb"`／`"a\u061Cb"`／`"太\uD83D郎"`（対になっていないサロゲート）／`"\u200D\u200B"`（見た目が空）／`"a\u2029b"`（範囲の外）／`"a\u2065b"`（範囲の外）／`" 太郎\n"`（前後だけ）／👨‍👩‍👧（ZWJ を含む）／`"太\u200B郎"`（幅のない文字を含むが見える文字もある） | 400 `invalid_input`（行が変わらない）を 14 個／200 を 5 個（`" 太郎\n"` は `trim()` で `太郎` として保存。各値は別の利用者で送る） | FR-004, NFR-002 |
| UT-AU-056 | ログアウト | 正常 | UT-AU-045 と同じ手順でログアウトしたあと、同じ Cookie で `GET /api/me` | 401 `unauthorized` | FR-005 |
| UT-AU-057 | health | 正常・異常 | 既存の `worker/app.test.ts` の UT を、ログインして同意した状態に改める（§3.3）: `GET /api/health`／`GET /api/health/db`（`app_meta` が 0 行・2 行）／`app_meta` を読む SQL だけが失敗する DB（`failingDb`）で `GET /api/health/db`／`GET /api/does-not-exist` | 200 `{status:"ok"}`／200 `{status:"ok", appMetaRows: 0}`・`appMetaRows: 2`／503 `{status:"error", code:"internal"}`（エラーの中身が本文にない。`console.error` が `"DB health check failed"` とエラーで 1 回）／404 `{status:"error", code:"not_found"}` | NFR-002, FR-002 |
| UT-AU-058 | write-origin | 正常・異常・境界 | **直接呼ぶ**（PR-3。§4.1）: `isJsonContentType` に `undefined`／`""`／`"application/json"`／`"application/json; charset=utf-8"`／`" Application/JSON ;charset=UTF-8"`／`"text/plain"`／`"application/jsonp"`／`"application/json-patch+json"`。`checkWriteOrigin` だけを登録したテスト用の小さな Hono のアプリ（テストのファイルの中で作る。CX-1）に、`GET`・`HEAD`（`Origin`・`Content-Type` なし）／`POST` で `Origin: null`／`POST` で正しい `Origin`・`Content-Type` なし／`POST` で正しい `Origin`・`application/json` | false／false／true／true／true／false／false／false。`GET`・`HEAD` はそのまま次に渡る（200）／403 `forbidden`／415 `invalid_input`／次に渡る（200） | NFR-002 |
| UT-AU-060 | 本文の大きさ | 正常・異常・境界 | 2 つの数え方（§4.8）を分けて試す: `Content-Length` を明示した要求（1 つ目の判定）と、ストリームの本文で `Content-Length` のない要求（読みながら数える。2 回に分けて流す）。それぞれで、ログインした同意前の利用者の API-011 に、ちょうど 1024 バイトの正しい本文／1025 バイト。API-001（ログインなし）・API-003（ログインした状態）にも 1024 バイト／1025 バイト。ログインなしで 1025 バイトの API-011（PR-4） | API-011: 200（保存される）／413 `invalid_input`（保存されない）。API-001: 200 で `verification` が 1 行／413 `invalid_input` で増えない。API-003: 200 で `session` が消える／413 `invalid_input` で残る。ログインなしの API-011 は 401（① ② が先）。要求を作るときに `Content-Length` があること・ないことも確かめる | NFR-002 |
| UT-AU-059 | errors（`app.onError`） | 異常 | ログインして同意した利用者で、`session` を読む SQL（`session` の表を読むもの）だけが失敗する DB（`failingDb`。投げる例外の文はテスト用の決まった文で、テストのメールアドレスを含める）を `env` に渡して `GET /api/me`（ログインは本物の D1 で済ませておく）。PR-4 | 500 `{status:"error", code:"internal"}`、`Cache-Control: no-store`。本文に例外の文がない。`"unexpected error"` の `console.error` が 1 回。どの `console.error` の呼び出しの引数にも、例外の文とメールアドレスがない。ここで「例外の文」は、置き換える前の例外の文そのもの（Better Auth が中で記録し、`authLogger`（#6）がメールアドレスを `<email>` に置き換えて 200 文字で切った文は可。B-19・UT-AU-054・C-02）。`user`・`session` の行が変わらない | HNS-043 (6), NFR-002 |

### 6.2 画面・共通（`shared/`）の UT

| ID | 対象 | 種別 | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|---|---|
| UT-AU-101 | `shared/text.ts` | 正常・境界 | `countGraphemes`: `""`、`"abc"`、`"釣り"`、`"👨‍👩‍👧"`、`"か"` + U+3099（濁点の結合文字）／`utf8ByteLength`: 同じ値 | 0・3・2・1・1／0・3・6・18・6 | NFR-002 |
| UT-AU-102 | `display-name.ts` | 正常・異常・境界 | UT-AU-040 と同じ値の表 | 同じ結果。`reason` は、`""`・空白だけ・JSON の数値 `123`・`null`・ない（`undefined`）→ `required`、21 文字 → `too_long`、72 バイト → `too_many_bytes`。`value` は `trim()` 後 | FR-004 |
| UT-AU-121 | `display-name.ts` | 異常・境界 | UT-AU-055 と同じ値の表（U+061C を含む）。加えて、使えない文字があり 21 文字を超える値（`"\u202E"` + 半角 25 文字）。対になっていないサロゲート（上位だけ・下位だけ・それだけ・上位と下位の順が逆）と、対になったもの（🎣）。見た目が空の値（ZWJ だけ、U+200B だけ、U+200C・U+2060・U+FEFF だけ、空白と ZWJ と U+200B だけ、異体字セレクターだけ、ハングルの埋め字だけ、U+202E だけ）。異体字セレクター付きの文字（❤️ = U+2764 U+FE0F、「葛」+ U+E0100） | 同じ結果。不可のものは `reason: "invalid_char"`（21 文字を超えていても `invalid_char` が先）。対になっていないサロゲートは `invalid_char`、対になったものは使える。見た目が空の値は `required`（U+202E だけも `required`。§4.3 の注）。異体字セレクター付きの文字は使える | FR-004 |
| UT-AU-122 | `shared/auth.ts` | 正常 | 3 つの決まった値 | `AUTH_CALLBACK_PATH` が `"/"`、`AUTH_ERROR_PATH` が `"/not-invited"`（どちらも `/` で始まり `//` で始まらない、自分のサイトの中のパス）。`GOOGLE_AUTH_ORIGIN` が `"https://accounts.google.com"` で、`new URL(値).origin` と一致する | FR-001, FR-002 |
| UT-AU-103 | `src/api.ts` | 正常 | `fetchMe`: 200 | `MeResponse` を返す。`/api/me` を呼ぶ | FR-004 |
| UT-AU-104 | `src/api.ts` | 異常 | `fetchMe`（共通の関数 `request` の 2xx 以外の分岐をここで通す。§2.1 #22）: 401 `{code:"unauthorized"}`／500 で本文が JSON でない／通信の失敗 | `ApiError(401,"unauthorized")`／`ApiError(500,"unknown")`／例外 | FR-002 |
| UT-AU-105 | `src/api.ts` | 正常 | `submitOnboarding` | `POST /api/me/onboarding`、`Content-Type: application/json`、本文 `{acceptTerms, displayName}` | FR-004 |
| UT-AU-123 | `src/api.ts` | 正常・異常 | `signOut`: 200／401 `{code:"unauthorized"}`／500 で本文が JSON でない | 200: `POST /api/auth/sign-out`、`Content-Type: application/json`、本文 `{}` を送り、例外なし／`ApiError(401,"unauthorized")`／`ApiError(500,"unknown")`（4xx を成功として扱うのは画面。UT-AU-117） | FR-005 |
| UT-AU-106 | `src/api.ts` | 正常・異常 | `startGoogleSignIn`: 応答の `url` が `https://accounts.google.com/o/oauth2/...`／`https://evil.test/`／`javascript:...`／`url` がない／応答が 400 `{code:"invalid_input"}`／500 で本文が JSON でない | 1 つめだけ `window.location.assign` を呼ぶ。2〜4 つめは例外で、移らない。400 → `ApiError(400,"invalid_input")`、500 → `ApiError(500,"unknown")` で、移らない。送る本文は `{provider:"google"}` | FR-001, NFR-002 |
| UT-AU-107 | `RequireAuth` | 正常・異常 | 表示すると `refresh()` が呼ばれ、`/api/me` を 1 回読む。その応答が 読み込み中／401／同意前／同意済み／通信の失敗（再読み込みのボタンを押すともう一度読む） | 読み込み中の表示だけ／`/login`／`/welcome`／中身を表示／「接続できません」と再読み込み。読み込み中と「接続できません」は `main` の中にアプリ名の見出しと出る。最初の「接続できません」ではボタンにフォーカスを動かさず、再読み込みのあとにまた接続できなかったら（読み直している間はボタンが消える）ボタンにフォーカスが戻る。再読み込みのボタンの説明が「接続できません。もう一度お試しください。」（PR-6） | FR-002, FR-004 |
| UT-AU-108 | `handleApiError`（`AuthProvider.tsx`） | 異常 | 画面の API が後から 401／`onboarding_required`／ほかの `ApiError`（500 など）・`ApiError` でない例外を返す | ログインの状態を消して `/login`／`/welcome`／状態を変えず、移らず、そのまま投げ直す | FR-002, FR-003, FR-004 |
| UT-AU-109 | SCR-01 | 正常 | ボタン、規約・ポリシーへのリンクの `href`、押すと `startGoogleSignIn` が 1 回だけ呼ばれ、押せなくなる | 左のとおり。データの部品がない | FR-001 |
| UT-AU-110 | SCR-01 | 異常・正常 | `startGoogleSignIn` の失敗／表示のときの `refresh()` で既にログイン済み（`/api/me` が 200） | 「ログインを始められませんでした」、ボタンが押せる状態に戻り、フォーカスがボタンに戻る（押せない間に外れた状態から）。失敗したときだけ、ボタンの説明がその文言になる（PR-6）／`/` に移る | FR-001 |
| UT-AU-111 | SCR-02 | 正常 | `App`（`AuthProvider` で全体を包んだ状態）で `/not-invited?error=unable_to_create_session` を開く | 決まった文言とログイン画面へのリンク。`error` の値が画面にない。`fetch` が 1 回も呼ばれない（`AuthProvider` も `/api/me` を読まない） | FR-002 |
| UT-AU-112 | SCR-03 | 正常 | チェックなしではボタンを押せない → チェックして表示名を入れて送る／チェックなしで表示名の欄で Enter を押す → チェックして Enter を押す（PR-6） | `submitOnboarding({acceptTerms:true, displayName})` → `refresh()` → `/`／チェックなしでは送らない（文言も出ない）。チェックしたあとの Enter では送る | FR-004 |
| UT-AU-113 | SCR-03 | 異常・境界 | 空・使えない文字（`"太\t郎"`・`"a\u202Eb"`。`type="text"` の入力欄は改行を取り除くので、改行の代わりに同じ制御文字のタブで試す）・21 文字・長すぎる文字で送る／サーバーが 400／409 | それぞれの文言（`displayNameRequired`・`displayNameInvalidChar`・`displayNameTooLong`・`displayNameTooManyBytes`）を出し、送らない／`errorInvalidInput`。ボタンが押せる状態に戻り、フォーカスがボタンに戻り（押せない間に外れた状態から）、ボタンの説明がその文言になる（500・通信の失敗の `errorUnknown` も同じ。PR-6）／`/` に移る | FR-004 |
| UT-AU-114 | SCR-03 | 正常 | 規約・ポリシーのリンク | `target="_blank"`、`rel="noopener noreferrer"` | FR-004 |
| UT-AU-115 | SCR-03 | 正常 | 同意済みで `/welcome` を開く | `/` に移る | FR-004 |
| UT-AU-116 | SCR-15 | 正常 | 「ログアウト」→ `signOut` 成功 | ログインの状態とデータが消え、`/login` に移る（`replace`） | FR-005 |
| UT-AU-117 | SCR-15 | 異常・境界 | `signOut` が 通信の失敗／500／401／400（セッション切れなど 4xx） | 通信の失敗・500: 「ログアウトできませんでした」。ログインの状態は残り、画面は移らない／401・400: 成功と同じく、ログインの状態とデータが消え、`/login` に移る（`replace`）。§3.5 の 3・4 | FR-005 |
| UT-AU-118 | 戻るボタン | 正常 | `MemoryRouter` を `initialEntries: ["/", "/"]`・`initialIndex: 1` で開く（戻り先の `/` を先に積む。ログアウトの `navigate("/login", { replace: true })` は今の `/` を置き換えるので、`/` だけの履歴では戻って `/` にならないため）。最初の `/api/me` は 200 の同意済み → ログアウト（今の項目が `/login` に置き換わる）→ `navigate(-1)` で履歴を戻って `/`（このときの `/api/me` は 401） | `/login` に移り、前の画面のデータ（仮の画面の表示）が出ない | FR-005 |
| UT-AU-124 | `App`・`main.tsx` | 正常・異常 | PR-5 の時点のルート（`/login`・`/not-invited`・`/`）／知らないパス／`main.tsx` の描画（既存の `main.test.tsx` を改める。§2.1 #31: `./api` の `fetchMe` を 401 の `ApiError` を投げる偽物にする）／`#root` がない（既存の UT を残す） | それぞれの画面・門番。知らないパスは `RequireAuth` の下で文言 `notFound`（§4.7。ログインなしなら `/login`。PR-6 から、同意前なら `/welcome`。UT-AU-119）。`main.tsx` は `BrowserRouter` の下に `App` を描き、`#root` に SCR-01（「Google でログイン」）が出る／`Root element #root was not found` の例外 | FR-001, FR-002, FR-005 |
| UT-AU-126 | `App`（SCR-12・13） | 正常 | ログインしていない状態で `/terms`・`/privacy` を開く／SCR-01 の「利用規約」のリンクを押す | 見出し（h1）と本文の最初の節の見出し（h2。「1. この規約について」・「1. 取得する情報」）が出て、`main` がある（本文のすべては features.md の UT-FT-150）。`fetch` が 1 回も呼ばれず、`/login` に移らず、ヘッダー（ログアウト）が出ない／`/terms` に移る | FR-042 |
| UT-AU-127 | SCR-01 | 正常・境界 | ボタンを押して押せなくなったあと、`pageshow` を `persisted: false`／`persisted: true` で起こす。画面を外す | `false` では押せないまま、`true` で押せる状態に戻る（`startGoogleSignIn` は 1 回のまま）／外すと `pageshow` の受け取りをやめる（`removeEventListener` に同じ関数） | FR-001 |
| UT-AU-125 | `AuthProvider` | 正常・異常 | `AuthProvider` だけを描いて `useAuth()` を読む部品を置く／`refresh()` で `/api/me` が 200 同意前・200 同意済み・401・500・通信の失敗／メンバーの状態で `clear()` | 描いただけでは `fetch` が呼ばれず、状態は「未確認」／それぞれ「同意前」「メンバー」「ログインなし」「接続できない」「接続できない」（読んでいる間は「読み込み中」）／「ログインなし」になり、持っているデータ（`displayName` など）が消える | FR-002, FR-005 |
| UT-AU-119 | `App` | 正常 | PR-6 で `/welcome` を足したあとの、ルートの表（§4.6）のすべてのパス | それぞれの画面・門番（`/welcome` は `RequireAuth` の下の SCR-03） | FR-001〜005 |
| UT-AU-120 | `HomePage`（仮） | 正常・異常 | 既存の `App.test.tsx` の「API の状態」の UT を移す | 既存と同じ | ― |

### 6.3 E2E（ログインなしで確かめられる範囲だけ。ログインした状態は U-05 で決める）

| ID | 内容 | 期待する結果 | 要件 ID |
|---|---|---|---|
| E2E-AU-01 | `/` を開く | `/login` に移り、「Google でログイン」が見える。データの部品がない | FR-002 |
| E2E-AU-02 | `GET /api/health`・`/api/health/db` | 401 | FR-002 |
| E2E-AU-03 | `/not-invited` を開く | 決まった文言 | FR-002 |

- E2E-AU-02 は PR-4 で、既存の E2E を改めて作る。E2E-AU-01・03 は PR-5 で足す（§2.1 #38）。どれも `.dev.vars.example` を `.dev.vars` に写してから動かす（CI は §2.1 #39。写さないと秘密の値が未設定で 500 になる）。
- ログインした状態の E2E（U-05、`phase-integration-test`）の確認項目に、次の 2 つを入れる:
  1. **実際のブラウザの戻るボタン**（FR-005 の受入基準「ログアウト後、戻るボタンでもデータが表示されない」）: ログイン → SCR-04 でデータが見える → ログアウト → ブラウザの戻るボタン → SCR-04 のデータが見えず SCR-01 に移る。UT-AU-118（`MemoryRouter` の履歴）だけでは足りない（ブラウザの戻る・進むのキャッシュ（bfcache）や `Cache-Control: no-store` の効きは jsdom で確かめられない）ため。
  2. **ログイン後 `GET /api/health/db` が 200**（基本設計 §1.4 #2「DB の確認は E2E でログインしてから行う」）。PR-4 で既存の E2E を `/api/health/db` が 401（E2E-AU-02）に改めたので、D1 につながることの E2E での確認は、ここで行う。

## 7. カバレッジを 100% にする方法

- 対象: `worker/**/*.ts`（Worker の設定）と `src/**/*.{ts,tsx}`・`shared/**/*.ts`（画面の設定）。行・分岐・関数・文がすべて 100%。
- 対象外にするのは、基本設計 §8 で承認された種類だけ:
  - CX-1: `*.test.ts(x)`、`test/**`（`test/auth-helpers.ts` を含む）、`src/test-setup.ts`、`e2e/**`。画面の設定に `shared/**/*.test.ts` を足す（テストのファイルなので CX-1）
  - CX-2: `worker/env.d.ts`、`test/env.d.ts`
  - CX-3: `wrangler.jsonc`、`vitest.*.config.ts`、`drizzle.config.ts`、`playwright.config.ts`
  - CX-4: `migrations/meta/*.json`
  - CX-5: `migrations/0001_auth.sql`
  - CX-6 は本書の範囲では使わない（地図がない）
- **対象外にしない**: `worker/auth/*`（認証の設定。基本設計 §8 で明記）、`worker/db/schema.ts`、`worker/index.ts`、`worker/scheduled.ts`、`src/main.tsx`、`src/auth/*`、`src/pages/*`。`istanbul ignore` は使わない。
  - `worker/index.ts` は中身が import と `export default { … }` だけなので、計測の印を付けても数える文・関数・分岐が 0 個になり、カバレッジの表に出ない（2026-12-28 確認。除外の設定ではない）。つなぎ込みは UT-AU-048 で確かめる。処理を足せば表に出る。
- 書き方の工夫（100% にできない分岐を作らない）:
  - 判定はすべて引数で受ける小さな関数に分ける（`isAllowedEmail(env, email)`、`isJsonContentType(value)`、`stripAccountTokens(data)` など）。フックの中身も `createDatabaseHooks(env, db)` が返す関数として、Better Auth を通さずに直接 UT できるようにする（UT-AU-006〜011）。Better Auth を通す UT（UT-AU-013〜022）は、つなぎ目が実際に効くことを確かめる。
  - 「起きないはずの場合」のための分岐（たとえば型の上で `null` かもしれない値）は、書くなら関数の引数で作れるようにして UT で通す。作れないものは書かない。
  - **`worker/db/schema.ts` の遅れて呼ばれる関数**: 外部キーの `references(() => user.id)` と、索引・一意を書く `(t) => [...]` は、Drizzle の中でマイグレーションの生成やスキーマの読み取りのときに初めて呼ばれる。UT でテーブルを使うだけでは呼ばれず、関数のカバレッジが 100% にならない。そこで UT-AU-053 で、テーブルごとに `getTableConfig` を呼んで（外部キーは `reference()` も呼ぶ）これらの関数を通し、同時に §2.4 の外部キー・一意・索引と照合する。照合するので、期待値を検証しない UT にはならない（`getTableConfig` の戻り値の形は要確認 C-14）
  - **`authLogger`**: Better Auth は `level: "error"` の設定のもとで、エラーのときにしかロガーを呼ばない。ログインの UT だけでは `level` の分岐の一部と、追加の引数を捨てる処理が通らないため、UT-AU-054 で `authLogger` を直接呼んで、`level` のすべての分岐を通す。`authLogger.log(level, message, ...args)` は、`level` が `error` のときだけ `console.error(sanitizeLogMessage(message))` を 1 回呼び、追加の引数は出さない（メールアドレスを含むオブジェクトが渡されうるため。HNS-043 (6)）。ほかの `level` では何もしない。`sanitizeLogMessage` の分岐（`@` を含む／`%40` を含む／どちらも含まない区切り）は UT-AU-049 で通す。200 文字は Unicode の符号位置で数える（`Array.from` で分けて切る。UT-AU-049 の絵文字の場合）
  - **`worker/middleware/write-origin.ts`**: PR-3 では `/api/auth/*` の書き込みの 2 本（POST）にしか付かないので、GET・HEAD を通す分岐と `Content-Type` なしの分岐が、全体に登録する PR-4 まで通らない。PR-3 で UT-AU-058 が `isJsonContentType`・`checkWriteOrigin` を直接呼んで通す（PR-4 の UT-AU-031〜034 は、全体の順番の中で効くことを確かめる）
  - **`worker/errors.ts` の `handleUnexpectedError`**: ルートが受け止めていない例外のときにしか呼ばれないので、UT-AU-059 で `failingDb` を使って ① の `getSession` を失敗させて通す（PR-4）
  - **`src/api.ts`**: 2xx 以外の扱いは共通の関数 `request` の 1 か所だけに書き（§2.1 #22）、UT-AU-104 で通す。加えて、`startGoogleSignIn`・`signOut` が 4xx・5xx を受けたときも UT-AU-106・123 で確かめる
  - **`src/auth/AuthProvider.tsx`**: 状態の分かれ方と `clear()` は UT-AU-125、`handleApiError` は UT-AU-108 で通す
  - `getAuth` の「1 つにまとめる」の分岐は UT-AU-051 で、`BETTER_AUTH_URL` が `http:`／`https:` の分岐は UT-AU-014・051 で通す。
  - `worker/index.ts` の `scheduled` は、`cloudflare:test` の `createScheduledController` などで呼ぶ（要確認 C-12）。呼べないときは `scheduled` の中身を `worker/scheduled.ts` の関数にし、`index.ts` は渡すだけにして、`index.ts` の UT で関数が呼ばれることを確かめる。
  - 画面の `window.location.assign` は `vi.spyOn` で置き換える（jsdom は画面の移動をしない）。**PR-5 の結果**: jsdom の `location.assign` は設定を変えられない項目で `vi.spyOn` が失敗するため、#41 `src/navigation.ts` の `assignLocation` に分け、`src/api.ts` の UT では `vi.mock` でこれを偽物にする。
- それでも 100% にできない箇所が出たら、implementer が `docs/test/coverage-exceptions.md` に起票し、指示者の許可が出るまで除外の設定を入れない（phase-implement スキル）。

## 8. 新しく必要なパッケージ（入れない。実装の PR で入れる）

| パッケージ（npm の名前） | 入れる先 | 版 | 用途 | 費用・ライセンス |
|---|---|---|---|---|
| `better-auth` | `apps/web` の `dependencies` | 1.7.32（PR-3 で入れ、`pnpm-lock.yaml` で固定した。§2.2・§2.3・§2.4 の書き方を照合した結果は §10.1.1） | 認証。Drizzle のアダプター（`better-auth/adapters/drizzle`）も同じパッケージから使える（1.7.32 では `@better-auth/drizzle-adapter` を中で読み込む） | 0 円。OSS（`package.json` の `license` は MIT） |
| `react-router` | `apps/web` の `dependencies` | 入れる時点の最新の安定版（要確認。v7 以降の認識）。**PR-5 で 8.5.5 を固定の版（`^` なし）で入れた**（2026-12-28 の `latest`。MIT。`BrowserRouter`・`MemoryRouter`・`Routes`・`Navigate` の宣言的な書き方を使う） | 画面の切り替えを URL と合わせる（基本設計 §3.2・ADR-0001）。地図の画面の遅延読み込み（§7.1）にも使う | 0 円。OSS（MIT の認識。要確認） |

- 入れないもの: `@better-auth/cli`（スキーマは手で書き、§2.4 と UT で照合する）、Better Auth の画面用のクライアント（`better-auth/react` などは使わず、`src/api.ts` から 2 本の `fetch` で呼ぶ。部品を少なくし、UT しやすくする）、JWT のライブラリ（テストの ID トークンは、必要なら WebCrypto で作る）、Hono の CSRF のミドルウェア（基本設計 §4.2 のとおり使わない）。
- どちらもサービスではなく、0 円のライブラリなので、`service-research` スキルの対象外。Worker の大きさ（圧縮後 3MB。要確認 C-06）に収まるかは、PR-3 のビルドで確かめる。

## 9. 実装を小さな PR に分ける順番（1 PR = 1 タスク）

| 順 | PR（ブランチ名の案） | 対応する要件 ID | 作業範囲 | 完了条件 | 依存 |
|---|---|---|---|---|---|
| 0 | （前提。本書の範囲外）`chore/Q-019-ja-only` | FR-043, Q-019 | 基本設計 §1.4 #3: 言語を日本語だけにし、切り替えを外す | CI 成功、カバレッジ 100% | ― |
| 1 | `feat/FR-001-auth-schema` | FR-001, FR-004, NFR-005, C-02 | §2.1 #1・2・14・17・33（`triggers` だけ）。テーブル 4 つとマイグレーション、期限切れの `verification` の定時の削除 | UT-AU-047・048・**053**（`getTableConfig` で外部キー・一意・索引を §2.4 と照合。`schema.ts` の関数のカバレッジ 100% もこれで満たす）。生成した SQL が §2.4 と一致（レビュー）。CI 成功、カバレッジ 100% | ― |
| 2 | `feat/FR-002-allowlist-hooks` | FR-002, FR-003, NFR-005, HNS-043 (5)(6) | §2.1 #3〜6。許可アドレスの判定、フックの中身（純粋な関数）、ログの置き換え。`better-auth` をまだ入れない（型は自前で最小限に書く） | UT-AU-001〜011・049・054。CI 成功、カバレッジ 100% | 1 |
| 3 | `feat/FR-001-better-auth` | FR-001, FR-002, FR-005, NFR-002, NFR-005 | `better-auth` を入れる。§2.1 #7・8・9・10・15・16（`noStore` と `/api/auth` の部分）・18（`ErrorCode`・`ErrorResponse` だけ）・21・33（`vars`）・34・35・36（`shared/**/*.test.ts` を画面の UT の対象に足す）・37。Google の偽物。**本書の C-02 をこの PR で照合し、結果を本書に反映する**（結果は §10.1.1）。FND-008 の CPU 時間の実測: ログインの戻り（API-002。Google は偽物）と API-001 をローカルで測り、記録する（Better Auth を入れて最初に重くなる処理のため） | UT-AU-012〜015・017〜026・035（auth の分）・045（行と `Set-Cookie` まで）・046・050・051・**058**（`write-origin.ts` を直接呼ぶ。GET・HEAD・`Content-Type` なし・`Origin: null`）・122。CPU 時間の実測の記録。CI 成功、カバレッジ 100% | 2 |
| 4 | `feat/FR-002-auth-middleware` | FR-002, FR-003, FR-004, NFR-002 | §2.1 #11・12・15（`handleUnexpectedError`）・16（全体の順番、404 と 503 の形、`app.onError`）・18（残りと `DbHealthResponse`）・19・20・13（API-010・011）・39（CI の E2E の前に `.dev.vars` を作る）・40（本文の大きさの上限。§4.8）。`/api/health`・`/api/health/db` をログイン必須に。既存の `worker/app.test.ts`（health の 200・行数・503、404）をログインして同意した状態の UT（UT-AU-057）に、`worker/index.test.ts` を UT-AU-052 に改める（§3.3）。既存の E2E 2 本を E2E-AU-02 と「`/` が 200」に改め、docker の healthcheck と `playwright.config.ts` の `webServer.url` を `/` に替える（#38）。dev と E2E の前に `.dev.vars.example` を `.dev.vars` に写す手順を CI（#39）と CLAUDE.md に足す（`.dev.vars` はコミットしない）。FND-008 の CPU 時間の実測（ログインの確認と D1 を含む API、**ログインの戻り（API-002）**）は、この PR ではせず、最初のステージングへのデプロイのあとに回す（下の注。2026-12-28 PM 判断）。`/api/*` に共通の本文の大きさの上限（API-001 を含む）を本書に足し、UT で確かめる（§9 の注。2026-12-28 PM 判断） | UT-AU-016・027〜044・052・055〜057・**059**（`app.onError`）・**060**（本文の大きさ）・101・102・121、E2E-AU-02 と「`/` が 200」（CI で `.dev.vars` を写してから動かす）。CI（E2E を含む）成功、カバレッジ 100%（CPU 時間の実測の記録は完了条件から外し、ステージングへのデプロイのあとに回す。下の注） | 3 |
| 5 | `feat/FR-001-login-screens` | FR-001, FR-002, FR-005 | `react-router` を入れる。§2.1 #22（共通の関数 `request`・me・sign-in・sign-out）・23〜26・28〜32。SCR-01・02・15（ログアウト）と門番。既存の `main.test.tsx` を改める（#31。`fetchHealth` だけの偽物では失敗するため）。知らないパスの文言 `notFound`（§4.6・§4.7）の部品は #30 `App.tsx` の中に置く。この時点では `/welcome` のルートがなく、同意前の人は知らないパスの `notFound` の文言になる（PR-6 で SCR-03 を足す。指示者にデプロイを頼むのは PR-6 のあと） | UT-AU-103・104・106〜111・116〜118・120・123〜127、E2E-AU-01（ログインしていないと SCR-01 に移る）・03。CI 成功、カバレッジ 100% | 4（0 が先にマージされていること） |
| 6 | `feat/FR-004-welcome` | FR-004 | §2.1 #22（onboarding）・27・30（`/welcome` のルートを `RequireAuth` の下に足す。UT-AU-119 の前提）・32。SCR-03。`docs/test/ut-report-auth.md`（テンプレートから。CI の URL・コミット・カバレッジの値） | UT-AU-105・112〜115・119。CI 成功、カバレッジ 100%。UT の報告書がある | 5 |

- **SCR-12・13 の文（PR-5 の注）**: PR-5 では、SCR-01 のリンクの行き先として `/terms`・`/privacy` に仮のページ（#42。見出しと「準備中です。」だけ）を置く。本物の利用規約・プライバシーポリシーの文は、別の PR（FR-042）で `LegalPages.tsx` の中身を置き換えて入れる（本書の範囲外。§1）。
- どの PR も、`docs/design/detailed/auth.md` と実装の差がないことをレビューで確かめる（phase-implement の出口条件）。PR-3 で要確認の結果に合わせて本書を直すときは、同じ PR に本書の改訂を入れる。
- 本番・ステージングで実際にログインできるのは、指示者が Google の OAuth の戻り先（3 つ）とシークレット（`BETTER_AUTH_SECRET`・`GOOGLE_CLIENT_SECRET`・`ALLOWED_EMAILS`・`ADMIN_EMAILS`）を設定し、デプロイしたあと（§6.5・ADR-0007）。AI はシークレットを入れない。
- `wrangler.jsonc` の `BETTER_AUTH_URL` に書くステージング・本番の URL は、指示者の workers.dev のサブドメインが入る。リポジトリは公開なので、URL が公開されることを PR-3 の説明に書く（URL を知っていても許可アドレス以外は何も見られない。要件定義書の前提）。
- **デプロイの前の確認（PR-3 の注）**: デプロイする環境の `vars`（`BETTER_AUTH_URL`・`GOOGLE_CLIENT_ID` など）と `d1_databases` の `database_id` に、仮の値の `REPLACE_WITH_` が 1 つでも残っていたら、**デプロイを止める**。残ったままデプロイすると、Google の戻り先や D1 が別の値になり、ログインできない・別の DB を指すため。**確かめるのは、デプロイする環境の範囲だけ**にする（ステージングを先に出すときは、本番の範囲に `REPLACE_WITH_` が残っていてよい。ファイル全体を `grep` すると、出さない環境の仮の値でも止まってしまう）。
  - 手順: ① `apps/web/wrangler.jsonc` を開き、出す環境の範囲（ステージングなら `"env"` の中の `"staging": {` から、それに対応する閉じ括弧 `},` まで。本番なら `"production": {` から）を見つける。② その範囲の中だけを `REPLACE_WITH_` で探し、1 つもないことを確かめる。③ あれば、その値を置き換えてからデプロイする。最上位の `vars`・`d1_databases` はローカル用なので、ここでは見ない
  - 例（ステージング）: `sed -n '/"staging": {/,/^    },/p' apps/web/wrangler.jsonc | grep -n REPLACE_WITH_` で何も出なければよい（本番は `"staging"` を `"production"` に替える）。この例は、いまの `wrangler.jsonc` の字下げ（環境の閉じ括弧が空白 4 つと `},`）を前提にする。字下げを変えたら、範囲の取り方も直す
  - デプロイの手順を書く PR（FND-011）で、この確認を手順に入れる。
- **本文の大きさの上限（PR-4 で設計に足す）**: API-001（`routes.ts`）は本文を JSON として読むときに大きさの上限がない。この PR ではコードを変えず、PR-4 で `/api/*` に共通の本文の大きさの上限（値と、超えたときの応答）を本書に足し、UT で確かめる（2026-12-28 PM 判断）。**結果（PR-4）**: 1KB まで、超えたら 413 `invalid_input` と決め、§4.8 に書いた（UT-AU-060）。
- **CPU 時間の実測（PR-4 の分。2026-12-28 PM 判断）**: PR-4 の作業範囲と完了条件にあった FND-008 の CPU 時間の実測の記録（ログインの確認と D1 を含む API、ログインの戻り（API-002））は、PR-4 では行わず、**最初のステージングへのデプロイのあとに回す**。`docs/project/status.md` の日程（12/24 の行の「CPU 時間の実測と使用量の監視（簡易版）は、最初のステージングへのデプロイの後に回す」）と合わせた。PR-4 のマージの条件には入れない。

### 9.1 要件の追跡表（受入基準 → 確かめるテストと PR）

| 要件 ID | 受入基準（要件定義書） | 確かめるテスト | PR |
|---|---|---|---|
| FR-001 | Google でログインできる | UT-AU-012〜016・020〜022・026・109・110・122・127 | 3〜5（UT-AU-016 は 4、109・110・127 は 5） |
| FR-001 | ログイン後にタイムラインが表示される | **本書の範囲では満たさない。** 本書ではログイン後に SCR-04 の仮の画面（§2.1 #28）に移ることまでを確かめる（UT-AU-107・119・124）。タイムラインの表示は **FR-013（タイムライン）の PR** で SCR-04 を置き換えたときに満たす。その PR の完了条件に、この受入基準を入れる | FR-013 の PR |
| FR-002 | 許可していないアドレスでログインすると「招待されていません」と表示され、データを 1 件も取得できない | UT-AU-007・017〜019・111・125、E2E-AU-03 | 2・3・5 |
| FR-002 | ログインしていない状態で `/api/auth/*` 以外の API を呼ぶと 401 | UT-AU-027〜030・052、E2E-AU-02 | 4 |
| FR-003 | 削除したアドレスは次のリクエストから拒否される（手順書のとおりの追加・削除は `operations` スキル） | UT-AU-002・019・030 | 2〜4 |
| FR-004 | 同意しないとアプリを使えない。投稿には表示名だけが出る（投稿の表示は各機能の PR） | UT-AU-036〜042・055・102・105・107・112〜115・119・121 | 4〜6（UT-AU-107 は 5、105・112〜115・119 は 6） |
| FR-005 | ログアウト後、戻るボタンでもデータが表示されない | UT-AU-045・046・056・116〜118・123・125。実際のブラウザの戻るボタンは U-05 の E2E（§6.3 の注の 1） | 3〜5（UT-AU-056 は 4）、U-05 |
| NFR-002 | (1) ログインしていなければ `/api/auth/*` 以外の全 API が 401。Cookie は HttpOnly・Secure・SameSite。入力はサーバー側で検証 | UT-AU-014・024・027・028・031〜034・040・041・051・055・057・058・059・060 | 3・4（UT-AU-058 は 3） |
| NFR-005 | 上記以外の個人情報の列がない（残る列は空）。許可していないアドレスで利用者の行が増えない | UT-AU-006〜011・013・015〜019・023・053 | 1〜4（UT-AU-016 は 4） |
| HNS-043 (5)(6) | 許可アドレスがリポジトリにない。ログを出す処理の UT でメールアドレスを出さない | UT-AU-044・049・050・054・059（(5) は CI の確認） | 2〜4（UT-AU-044・059 は 4） |

## 10. 要確認・未解決の一覧

### 10.1 要確認（PM・implementer が、入れた版の公式文書と UT で確かめる。指示者の判断は不要）

| ID | 内容 | 本書の扱い |
|---|---|---|
| C-02（基本設計から引き継ぎ） | Better Auth の設定の項目名と動き: Google の既定の範囲に `profile` が入っているか、`disableDefaultScope`・`scope`・`prompt`・`mapProfileToUser`・`overrideUserInfoOnSignIn`、`account.updateAccountOnSignIn`、`accountLinking`、`user.additionalFields`、`advanced.ipAddress.disableIpTracking`・`useSecureCookies`・`defaultCookieAttributes`・`cookiePrefix`・`database.generateId`、`onAPIError.errorURL`、`rateLimit`、`telemetry`、`logger` の形。フックで `false` を返したときに `errorCallbackURL` へ移るか（`error` の値）、フックの引数の形。`getSession` で延長の `Set-Cookie` を受け取る書き方。秘密の値（`BETTER_AUTH_SECRET`）に求める長さと、弱い値（同じ文字の繰り返しなど）を拒否するか（拒否する版では #34 のダミーの値を、Better Auth の確認を通り、gitleaks の generic の規則に当たらない形（例: 英単語を `-` でつないだ値）に替える）。`getSession` が D1 のエラーのときに例外を外に投げるか（中で受け止めて「セッションなし」を返す版では UT-AU-059 が 401 になる。そのときは PM に報告し、500 になる書き方を決め直す）。ログインの成功のときに `verification` の行を消すか。必須の列（`account`・`verification`）。API-001 の応答の形。Google の ID トークンの署名を確かめるか（テストの作り方） | §2.2〜2.4・§3.3・§6 に想定を書いた。違えば同じ結果になる書き方に替える。UT の期待値は変えない |
| C-06（同） | Worker の大きさの上限（圧縮後 3MB）に `better-auth` を入れて収まるか | PR-3 のビルドで確かめる |
| C-11 | Cron Trigger の無料プランでの上限（数）と、`triggers` が `env.staging`・`env.production` に引き継がれるか | §2.5。引き継がれないなら各環境に書く |
| C-12 | `@cloudflare/vitest-plugin` で `scheduled` を UT から呼ぶ書き方 | §7 に代わりの方法を書いた |
| C-13 | `react-router` と `better-auth` の最新の版とライセンス | §8 |
| C-14 | `drizzle-orm/sqlite-core` の `getTableConfig` の戻り値の形（`foreignKeys` の `reference()`、`indexes`、一意の索引・制約の持ち方）と、それで `references` のコールバックと `(t) => [...]` が呼ばれるか | §7・UT-AU-053。呼ばれない版なら、同じ照合ができる別の公開の関数に替える（除外の設定は入れない） |

#### 10.1.1 C-02 の照合結果（PR-3、better-auth 1.7.32。型定義と `node_modules` の中身、UT で確かめた）

| 項目 | 結果 | 本書との違い・扱い |
|---|---|---|
| B-01〜B-04・B-06・B-08〜B-14・B-16〜B-19 の項目名 | 想定の名前のまま使える（`advanced.ipAddress.disableIpTracking`・`useSecureCookies`・`defaultCookieAttributes`・`cookiePrefix`、`account.updateAccountOnSignIn`・`accountLinking.enabled`、`onAPIError.errorURL`、`rateLimit.enabled`、`telemetry.enabled`、`logger`（`{ level, log(level, message, ...args) }`）） | なし |
| B-05 Google の範囲 | 既定は `email`・`profile`・`openid`（認識どおり）。`disableDefaultScope: true` と `scope` で `openid email` だけになる（UT-AU-012）。既定で `include_granted_scopes=true` も付くので、`includeGrantedScopes: false` を足した | 書き足し（範囲を広げない側）。2026-12-28 PM が採用し、§2.2 の B-05 に反映した |
| B-07 `mapProfileToUser` | 型の上で `image` に `null` を返せないので `image: undefined` を返す（Google の `picture` を上書きして消す。列は NULL。フックでも null にする） | 書き方だけ違う。結果は同じ（UT-AU-013）。§2.2 の B-07 に反映した |
| B-15 ID | `advanced.database.generateId: "uuid"`（中で `crypto.randomUUID()`）。関数は書かない | 書き方だけ違う。結果は同じ。§2.2 の B-15 に反映した |
| §2.6 ID トークンのログイン | 本文の置き換えに加え、`google.disableIdTokenSignIn: true` で Better Auth の側でも閉じた | 書き足し（二重の守り）。2026-12-28 PM が採用し、§2.2 の B-04・§2.6 に反映した |
| フックの引数と戻り値 | 戻り値は `boolean`・`void`・`{ data }` のどれか。`{ data }` は元の値に重ねて保存、`false` で保存を止める。引数の optional の項目は `undefined` も取りうるので、`hooks.ts` の型に `undefined` を足した。`false` のとき、利用者は `/not-invited?error=unable_to_create_user`、セッションは `/not-invited?error=unable_to_create_session` に移る（500 にならない。UT-AU-017〜019） | 型だけ直した |
| `verification` | 戻り（API-002）で state を読んだときに行を消す（成功でも失敗でも）。UT-AU-022 で 0 行 | なし |
| ID トークンの署名 | 戻りでは、トークンの交換で受け取った ID トークンを、署名を確かめずに読む。UT の偽物は署名なしの JWT でよい（公開鍵の取得は起きない） | なし |
| API-001 の応答 | 200 `{ url, redirect: true }`。`Location` ヘッダーも付く | なし |
| 秘密の値 | 拒否しない。32 文字未満か乱雑さが低いと warn を出す（`level: "error"` なので出ない。テストの実行中は確かめ自体をしない）。`x` を 32 個のダミーで動く | なし |
| D1 との組み合わせ | `drizzleAdapter(drizzle(env.DB), { provider: "sqlite", schema })`。トランザクションは既定で使わない（D1 で使えないため、そのままにした） | なし |
| 必須の列 | `@better-auth/core` 1.7.32 の表の定義（`db/get-tables.mjs`）と `worker/db/schema.ts` を 1 列ずつ照合した（2026-12-28、PR-4）。`user`・`session`・`account`・`verification` で Better Auth が使う列はすべてある（`user` の `display_name`・`terms_accepted_at` は本書で足した列）。違いは 1 点: `verification` の `created_at`・`updated_at` は Better Auth では必須（値は Better Auth が既定値の今の日時を入れる）だが、本書（§2.4）は NULL を許す。`rateLimit` の表は `rateLimit.storage: "database"` のときだけ要るので不要（B-17 は `rateLimit: { enabled: false }`） | NULL を許すのは受け入れる側が広いだけで、Better Auth は常に値を入れるので動きは同じ。本書と `schema.ts` はこのままにする（直すならマイグレーションが要る。PM の判断で変える場合は別の PR） |
| `getSession` | `returnHeaders: true` で応答のヘッダーを受け取れる。D1 のエラーでは `INTERNAL_SERVER_ERROR` の `APIError` を外に投げる（中で受け止めない） | PR-4 で UT で確かめる |
| API-003 | ログインなしは 200 `{ success: true }`。**期限切れのセッションでは、Cookie のトークンの行を消して 200**（本人の期限切れの行だけ） | PM の判断（2026-12-28）: この動きに合わせ、UT-AU-046 を「その Cookie の `session` の行だけが消え、`user`・`account`・ほかの `session` は変わらない」に直した（`session` を 2 行作って確かめる） |
| P-4 | `account.storeStateStrategy: "cookie"` がある（ログインの途中の値を暗号化した Cookie に持ち、`verification` に書かない） | この PR では採らない（本書は既定の DB のまま）。PR-4 のあとに変更の要求として検討する（2026-12-28 PM 判断。§10.2 P-4） |
| C-06 | `pnpm build` の Worker の JS は gzip で約 0.4MB（3MB の内側） | なし |

### 10.2 未解決の問題（PM の判断）

| # | 内容 | 本書の案 |
|---|---|---|
| P-1 | 依頼文の「Google の既定のスコープだけ」と、基本設計 §5.3・ADR-0003 の「`openid` と `email` だけ」。Better Auth の既定には `profile` が入っている認識で、既定のままだと本名・画像を受け取る | 基本設計（承認済み）に合わせ、既定を外して `openid`・`email` だけにした（B-05）。「既定」を「追加の範囲を求めない」の意味と解釈した |
| P-2 | `onboarding_required`・`conflict`・`internal` のエラーの記号は、基本設計 §4.2 の例にない | 例の追加で、形（`{status, code}`）は同じなので、基本設計の変更ではないと考えた。PM が違うと判断すれば `forbidden` などにまとめる。API-091 の 503 も `internal` を使い、いまの `{status, message}` を §4.2 の形に合わせる（§3.3・§5） |
| P-3 | SCR-02 は、許可していない場合だけでなく、Google のエラー・state の誤りなどでも表示される | 理由を区別せず、「時間をおいてもう一度」を文言に足した（§4.6）。理由を区別すると、Better Auth の内部の記号に依存し、許可していないことの手がかりも増えるため |
| P-4 | Better Auth の版によっては、ログインの途中の値を DB でなく Cookie に持つ設定がある可能性がある（あれば API-001 の未ログインの書き込みがなくなり、U-10 と C-02 の問題が消える） | 本書は基本設計どおり DB に持つ。PR-3 で設定の有無を確かめ、あれば PM が基本設計の変更（`change-request`）を検討する。**結果**: 1.7.32 に `account.storeStateStrategy: "cookie"` がある（§10.1.1）。この PR では採らず、PR-4 のあとに変更の要求として検討する（2026-12-28 PM 判断） |
| P-5 | 基本設計 §5.1 の ER 図にない列（`account` のトークンの有効期限・`scope`・`password`、`verification` の `created_at`・`updated_at`）を足す | Better Auth が必須とするためで、すべて「常に空」か個人情報でないので、NFR-005 と矛盾しない。ER 図は主な列を示したものと解釈した |
| P-6 | 表示名の使えない文字（制御文字と、文字の向きを変える記号。§4.3）は、基本設計 §4.3 の表示名の規則（1〜20 文字、前後の空白を取る）にない。2026-12-28 に、対になっていないサロゲートを使えない文字に、見た目が空の名前（空白と幅のない文字だけ）を `required` に足した（PM の決定。§4.3） | 基本設計の規則を狭める追加で（見た目が空の名前を止めるのは、基本設計の「1 文字以上」を見た目の文字で数える解釈）、エラーの形（400 `invalid_input`）と画面・サーバーで同じ規則を使うことは変わらないので、P-2 と同じく基本設計の変更ではないと考えた（`change-request` は出さない）。PM が違うと判断すれば `change-request` で基本設計 §4.3 に足す |
| P-7 | `src/pages/HomePage.tsx`（SCR-04 の仮の画面）の `fetchHealth` は、2xx 以外で普通の `Error` を投げる（`request` を通らず `ApiError` にならない）ので、`/api/health` が後から 401・`onboarding_required` を返しても `handleApiError`（§4.6）に渡せず、「利用できません」の表示になるだけ（PR-5 のレビュー、2026-12-28） | PR-5 ではコードを変えない（仮の画面で、表示するデータもないため）。**FR-013（タイムライン）の PR で SCR-04 を置き換えるときの宿題**: 画面の API の呼び出しは `src/api.ts` の `request` を通して `ApiError` にし、エラーを `useAuth().handleApiError` に渡す（401 → `/login`、同意前 → `/welcome`）。`fetchHealth` を使い続けるなら `request` を通す形に改め、使わなくなるなら消す。その PR の完了条件に、401 のときに `/login` に移る UT を入れる |
| P-8 | `src/auth/RequireAuth.tsx` の `retried`（再読み込みを押したか）は、一度 true になると、その `RequireAuth` が表示されている間は false に戻らない。そのため、再読み込みが成功して中身を出したあと、同じ表示のまま別の `refresh()`（SCR-03 の送信のあとの読み直しなど）で「接続できません」になると、利用者が押していなくてもボタンにフォーカスが移る（PR-6 のレビュー、2026-12-28） | PR-6 ではコードを変えず、持ち越す（起きるのは、一度つながらなくなったあとに、またつながらなくなったときだけで、影響はフォーカスが移ることだけ。表示と操作は変わらない）。`RequireAuth` を変える次の PR で、読み込みが成功したら `retried` を戻すかどうかを決める |
| P-9 | `src/pages/LegalPages.tsx`（SCR-12・13 の仮のページ）に、前の画面に戻るリンクがない（PR-6 のレビュー、2026-12-28） | 仮のページなので PR-6 では変えない。本物の文を入れる FR-042 の PR で、戻るリンク（SCR-01 などへ）を足す |

### 10.3 指示者の判断が必要なこと

なし（本書の内容は、承認済みの基本設計と U-01 = A の範囲に収まる）。指示者の作業として残るのは、§9 の注のシークレットと OAuth の戻り先の設定、デプロイ（既に依頼済みの作業）。

## 11. レビュー記録
| # | 指摘 | 重要度 | 対応 | 確認者 |
|---|---|---|---|---|
| 1 | §7・§6.1・§9 PR-1: `worker/db/schema.ts` の `references(() => user.id)` と索引の `(t) => [...]` は Drizzle の中で遅れて呼ばれ、UT で関数のカバレッジが 100% にならない | Major | テーブルごとに `getTableConfig` で外部キー・一意・索引を §2.4 と照合する UT-AU-053 を追加し、PR-1 の完了条件に入れた。§7 に理由を書き、戻り値の形を要確認 C-14 に追加 | reviewer（2026-12-27、1 回目） |
| 2 | §2.1 #38・§9 PR-4: PR-4 で `/api/health` を 401 にすると、既存の E2E「shows a healthy API」が失敗する | Major | PR-4 で既存の E2E を「`/` が 200」と「`/api/health` が 401」（E2E-AU-02）に改めると #38・§9 に明記。同じ理由で失敗する既存の E2E「the DB health endpoint answers from local D1」も `/api/health/db` が 401 に改める。SCR-01 に移る確認（E2E-AU-01）は PR-5 で足すと #38・§6.3・§9 に明記 | reviewer（2026-12-27、1 回目） |
| 3 | §4.1: 「`/api/auth/*` では最初に行う」は、基本設計 §4.2（404 の判定が先）と食い違う | Minor | 「§2.6 の 3 本のどれかに一致したあとで最初に」に直した | reviewer（2026-12-27、1 回目） |
| 4 | §3.5 の 3: sign-out がセッション切れで 4xx を返したときの扱いが決まっていない | Minor | 4xx は成功として扱い、状態を消して `/login` に移すと決めた（§3.5 の 3）。通信の失敗・5xx は従来どおり（§3.5 の 4）。UT-AU-046（ログインなし・期限切れの応答）と UT-AU-117（4xx の場合）を合わせて直した | reviewer（2026-12-27、1 回目） |
| 5 | §4.3: 表示名に制御文字や文字の向きを変える記号が入る | Minor | PM の決定のとおり、制御文字（Cc）と U+202A〜202E・U+2066〜2069・U+200E・U+200F を不可にし、ZWJ は残した。`reason: "invalid_char"` と文言 `displayNameInvalidChar` を追加（§4.3・§4.6・§4.7）。UT-AU-055（API）・UT-AU-121（`shared`）を追加 | reviewer（2026-12-27、1 回目） |
| 6 | UT-AU-040: 「数字（`123`）」が文字列か数値か分からない | Minor | 「JSON の数値 `123`（文字列の `"123"` ではない）」に直した | reviewer（2026-12-27、1 回目） |
| 7 | §7: `authLogger` の `level` の分岐が UT で通らない | Minor | `authLogger` を直接呼ぶ UT-AU-054 を追加（`level` のすべての分岐と、追加の引数を出さないこと）。§7 に動きを書き、PR-2 の完了条件に入れた | reviewer（2026-12-27、1 回目） |
| 8 | B-09: 同じメールで Google アカウントを作り直した人が、ずっと SCR-02 になる | Minor | §1 の範囲外に、`operations` スキルの手順書に入れること（見分け方と直し方の案）を追記。B-09 の行に副作用として書いた | reviewer（2026-12-27、1 回目） |
| 9 | §6.3: 実際のブラウザの戻るボタンでの確認がない | Minor | ログインした状態の E2E（U-05）の確認項目として §6.3 の注に明記。§1 の範囲外と §9.1 からも参照 | reviewer（2026-12-27、1 回目） |
| 10 | §9 PR-4: CPU の実測にログインの戻り（API-002）がない | Minor | PR-4 の実測に API-002 を入れた。PR-3 でも API-001・002 を測り、記録を完了条件に入れた | reviewer（2026-12-27、1 回目） |
| 11 | FR-001 の受入基準「ログイン後にタイムラインが表示される」を本書の範囲で満たせない | Minor | §9.1 に要件の追跡表を追加し、この受入基準は FR-013 の PR で満たすと書いた | reviewer（2026-12-27、1 回目） |
| 12 | §9 PR-3: UT-AU-016・045 は `GET /api/me` を使うが、me.ts（#13）・`requireMember`（#11）・`getSession` の `Set-Cookie` の引き継ぎは PR-4 | Major | UT-AU-016 を PR-4 に移した。UT-AU-045 は PR-3 で行の削除と `Set-Cookie` までを確かめ、同じ Cookie の `GET /api/me` が 401 になることは UT-AU-056（PR-4）に分けた。§9.1 も直した | reviewer（2026-12-27、2 回目） |
| 13 | §2.1 #36: client の設定に `shared/**/*.test.ts` を足す作業がどの PR にもなく、`shared/auth.ts` も PR-5 まで UT がない | Major | #36 を PR-3 に入れ、`shared/auth.ts` の UT-AU-122 を追加して PR-3 の完了条件に入れた。あわせて `errors.ts` が使う #18 の `ErrorCode`・`ErrorResponse` も PR-3 に入れた | reviewer（2026-12-27、2 回目） |
| 14 | §3.3・§9 PR-4: 既存の `worker/app.test.ts` の health の UT が PR-4 で 401 になり失敗する。503 は基本設計 §4.2 の形と違う | Major | PR-4 でログインして同意した状態の UT-AU-057 に改めると §3.3・§9 に明記。503 の分岐は `failingDb`（§2.1 #37）で `app_meta` の SQL だけを失敗させて通す。503 の本文を `{status:"error", code:"internal"}` に決めた（§2.1 #16・18、§4.5、§5）。同じ理由で UT-AU-044 も `failingDb` を使う形に直した | reviewer（2026-12-27、2 回目） |
| 15 | UT-AU-113 に使えない文字の場合がない | Minor | `"太\n郎"` で `displayNameInvalidChar` を出す場合を足した | reviewer（2026-12-27、2 回目） |
| 16 | UT-AU-105（submitOnboarding）と UT-AU-119（`/welcome`）は PR-6 の範囲 | Minor | 2 本を PR-6 に移した。PR-5 の分は、`signOut` の UT-AU-123 と、PR-5 の時点のルートと `main.tsx` の UT-AU-124 に分けた（PR-5 のカバレッジ 100% のため） | reviewer（2026-12-27、2 回目） |
| 17 | §9.1 の PR の欄が UT の割り当てと合わない | Minor | FR-001（3・4）、FR-004（4〜6）、FR-005（3〜5）、NFR-005（1〜4）、HNS-043（2〜4）などに直し、移した UT の PR を括弧で書いた | reviewer（2026-12-27、2 回目） |
| 18 | §4.3: 数値の 123・`null`・項目なしのときの `reason` が決まっていない | Minor | 文字列でないときは `required` と決め、§4.3 と UT-AU-102 に書いた | reviewer（2026-12-27、2 回目） |
| 19 | §4.3: 文字の向きを変える記号に U+061C（ALM）がない | Minor | 一覧と正規表現に U+061C を足し、UT-AU-055・121 に `"a\u061Cb"` を足した（不可 12 個） | reviewer（2026-12-27、2 回目） |
| 20 | §8: 「PR-A3」 | Minor | PR-3 に直した | reviewer（2026-12-27、2 回目） |
| 21 | §4.3: 使えない文字は基本設計 §4.3 への追加 | Minor | P-2 と同じく基本設計の変更ではない扱いを §10.2 P-6 に記録し、§4.3 から参照した | reviewer（2026-12-27、2 回目） |
| 22 | §9 PR-3・§2.1 #10・§4.1: PR-3 の UT だけでは `write-origin.ts` が 100% にならない（GET・HEAD を通す分岐と `Content-Type` なしの分岐が PR-4 まで通らない） | Major | `isJsonContentType`・`checkWriteOrigin` を直接呼ぶ UT-AU-058（GET・HEAD がそのまま通る、`Content-Type` なし、`Origin: null`）を追加し、PR-3 の完了条件に入れた。§2.1 #10・§4.1（中の順番）・§7・§9.1 にも書いた | reviewer（2026-12-27、3 回目） |
| 23 | §9 PR-6: UT-AU-119 は `/welcome` のルートが前提 | Minor | PR-6 の作業範囲に #30 `App.tsx`（`/welcome` のルートを足す）を足した | reviewer（2026-12-27、3 回目） |
| 24 | §2.1 #31・UT-AU-124: 既存の `main.test.tsx` は `fetchHealth` だけを偽物にして `health-status` を待つため PR-5 で失敗する | Minor | PR-5 で `main.test.tsx` を改める（`fetchMe` を 401 の偽物にし、SCR-01 が描かれるのを待つ）と #31・UT-AU-124・§9 PR-5 に明記。`#root` がないときの分岐の UT は残すと書いた | reviewer（2026-12-27、3 回目） |
| 25 | §4.6・UT-AU-108: `handleApiError` を置くファイルが決まっていない | Minor | #23 `src/auth/AuthProvider.tsx` に置き、`useAuth()` が返すと決めた（#23 の主な関数・§4.6・UT-AU-108）。401・`onboarding_required` 以外のエラーは投げ直す場合を UT-AU-108 に足した | reviewer（2026-12-27、3 回目） |
| 26 | UT-AU-106・123: `startGoogleSignIn`・`signOut` が 2xx 以外を受けたときの UT がない | Minor | 4 本とも共通の関数 `request` を通し、2xx 以外は `ApiError` を投げると #22 に明記した。そのうえで UT-AU-106 に 400・500、UT-AU-123 に 401・500 の場合を足した（§7 にも記載） | reviewer（2026-12-27、3 回目） |
| 27 | §4.6・UT-AU-111: `AuthProvider` が表示時に `/api/me` を読むと、SCR-02 の「API を呼ばない」と食い違う | Minor | `AuthProvider` は自分からは読まず（初めの状態は「未確認」）、`RequireAuth`・SCR-01 が表示のときに `refresh()` を呼ぶと決めた（#23・§4.6）。UT-AU-107・110・111 を合わせて直し、`AuthProvider` の UT-AU-125 を追加した（PR-5。§9・§9.1） | reviewer（2026-12-27、3 回目） |
| 28 | §6.3: U-05 の確認項目に「ログイン後 `/api/health/db` が 200」がない | Minor | §6.3 の注の 2 として足した（基本設計 §1.4 #2） | reviewer（2026-12-27、3 回目） |
| 29 | §2.1 #34・#38、§9 PR-4: CI の E2E のジョブは `.dev.vars` を作らずに開発サーバーを起動する。PR-4 から `/api/health` が `getSession` を通り、秘密の値が未設定だと 500 になり、E2E-AU-02 と PR-5 の E2E-AU-01 が失敗する | Major | §2.1 に #39 `ci.yml` を足し、PR-4 で E2E の前に `.dev.vars.example` を `.dev.vars` に写す手順を入れると #38・#39・§9 PR-4 に書いた。#34 の見本は、コメントにせず、明らかにダミーで gitleaks に引っかからない値（同じ文字の繰り返し）にし、本物の秘密情報を入れないと決めた。`.dev.vars` はコミットしないと明記。あわせて `playwright.config.ts` の起動を待つ URL も `/` に替える（#38） | reviewer（2026-12-27、4 回目） |
| 30 | §3.3・§5: `getSession` が D1 のエラーで例外を投げたときの応答が決まっていない | Minor | PM の決定のとおり、`errors.ts` の `handleUnexpectedError` を `app.onError` に登録し、500 で `internal` を返す。ログは決まった文 `"unexpected error"` だけ（#15・#16・§3.3 の 8・§5）。`failingDb` で `session` の SQL を失敗させる UT-AU-059 を PR-4 に足した（§7・§9・§9.1）。`getSession` が例外を投げない版の扱いを C-02 に足した | reviewer（2026-12-27、4 回目） |
| 31 | UT-AU-124・§4.7: 知らないパスの「404 の文言」に置き場所と文言のキーがない | Minor | §4.7 に `notFound` を足し、部品は #30 `App.tsx` の中に置くと書いた。§4.6 のルートの表に `*`（`RequireAuth` だけ）を足し、UT-AU-124・§9 PR-5 を合わせた | reviewer（2026-12-27、4 回目） |
| 32 | UT-AU-118: `replace` での移動は今の `/` を置き換えるので、`/` だけの履歴では「戻って `/`」にならない | Minor | `initialEntries: ["/", "/"]`・`initialIndex: 1` で戻り先を先に積み、`navigate(-1)` で戻ると書いた | reviewer（2026-12-27、4 回目） |
| 33 | §2.1 #35: `wrangler.jsonc` のローカル用の `BETTER_AUTH_URL` は `http:` なので、UT-AU-014（https が前提）が失敗する | Minor | #35 に、UT では `BETTER_AUTH_URL` を https のダミー（`https://app.example.test` など）で上書きすると書いた。`http:` の場合は UT-AU-051 が別の `env` で確かめる | reviewer（2026-12-27、4 回目） |
| 34 | §6.1 UT-AU-059: 「`console.error` が 1 回だけ」は、Better Auth が中で例外を記録して `authLogger` からもう 1 回呼ばれる（B-19）ことと食い違う | Major | 期待値を「`"unexpected error"` が 1 回。どの呼び出しの引数にも例外の文とメールアドレスがない（`authLogger` が置き換えた文は可）」に改めた | reviewer（2026-12-27、5 回目） |
| 35 | §2.1 #38: PR-4 以降、`.dev.vars` なしの dev では `/api/*` がすべて 500 になる | Minor | CLAUDE.md の dev の行にも `cp` を書き足すとした | reviewer（2026-12-27、5 回目） |
| 36 | §2.1 #34・§10.1 C-02: 秘密の値の長さと弱い値の拒否が C-02 の一覧にない | Minor | C-02 に足した | reviewer（2026-12-27、5 回目） |
| 37 | §6.1 UT-AU-059: `authLogger` の番号（#16 は誤り）と、置き換えの中身が違う | Minor | #6 に直し、「置き換える前の例外の文」と書いた | reviewer（2026-12-27、6 回目） |
| 38 | §10.1 C-02: 乱雑さが低い値は、弱い値として拒否されるおそれがある | Minor | 「Better Auth の確認を通り、gitleaks の generic の規則に当たらない形」とした | reviewer（2026-12-27、6 回目） |
| 39 | §9 PR-4・§5: `.dev.vars` を写す手順が E2E だけになっている | Minor | 両方に dev と E2E と書いた | reviewer（2026-12-27、6 回目） |
| 40 | PR-2 `worker/auth/log.ts`: `/\S*@\S*/gu` は、空白も `@` もない長い文で処理時間が長さの 2 乗に増える（10 万文字で 11 秒） | Major | 正規表現での置き換えをやめ、空白で区切って `@` を含む区切りだけを `<email>` にする線形の処理にした（B-19 の注）。10 万文字が 50ms 以内に終わる UT を UT-AU-049 に足した | reviewer（2026-12-28、PR-2） |
| 41 | §2.3: 値を空にする関数が、作るときに `data` にない項目をどう扱うかが書かれていない | Minor | 作るときも更新のときも `data` に入っている項目だけを空にし、作るときに項目がなくても DB の既定が空なので結果は同じ、と §2.3 に書いた | reviewer（2026-12-28、PR-2） |
| 42 | PR-2 `worker/auth/log.ts`: URL に符号化された `%40` を含むアドレスが残る | Minor | `%40`（大文字・小文字を区別しない）を含む区切りも `<email>` にした（B-19 の注・§7）。UT-AU-049 に足した | reviewer（2026-12-28、PR-2） |
| 43 | PR-2 `worker/env.d.ts`: `ALLOWED_EMAILS`・`ADMIN_EMAILS` は未設定のことがあるのに `string` の型 | Minor | `string \| undefined` にした。読むのは `worker/auth/allowlist.ts`（未設定なら空の一覧）を通す | reviewer（2026-12-28、PR-2） |
| 44 | §6.1 UT-AU-046: 期限切れのセッションでのログアウトは、better-auth 1.7.32 ではその Cookie の `session` の行を消すので、「行は変わらない」と食い違う | Major | PM の判断のとおり、「その Cookie の `session` の行だけが消え、`user`・`account`・ほかの `session` は変わらない」に直した。UT は `session` を 2 行作り、1 行だけ消えることを確かめる形にした（§10.1.1 の API-003） | reviewer（2026-12-28、PR-3） |
| 45 | §2.2 B-05・B-07・B-15、§2.6: `includeGrantedScopes: false`・`disableIdTokenSignIn: true` と書き方の違いが §10.1.1 にしかない | Minor | PM が両方の書き足しを採用した。B-04・B-05・B-07・B-15 と §2.6 の本文に反映し、§10.1.1 から参照した | reviewer（2026-12-28、PR-3） |
| 46 | §10.1.1 P-4: `storeStateStrategy: "cookie"` の扱いが決まっていない | Minor | この PR では採らず、PR-4 のあとに変更の要求として検討すると §10.1.1 と §10.2 P-4 に書いた（2026-12-28 PM 判断） | reviewer（2026-12-28、PR-3） |
| 47 | `wrangler.jsonc` の `vars` に仮の値の `REPLACE_WITH_` が残ったままデプロイされるおそれがある | Minor | §9 の注に、残っていたらデプロイを止める確認を書いた（デプロイの手順を書く PR で手順に入れる） | reviewer（2026-12-28、PR-3） |
| 48 | API-001（`routes.ts`）: 本文の大きさに上限がない | Minor | この PR ではコードを変えず、PR-4 で `/api/*` に共通の上限を本書に足すと §9 の PR-4 の行と注に書いた（2026-12-28 PM 判断） | reviewer（2026-12-28、PR-3） |
| 49 | PR-2 `worker/auth/log.ts`: `%40` は数字だけなので、`toLowerCase()` は意味がない。B-19 の注と UT の名前（uppercase・mixed case hex）も実際と合わない | Minor | `toLowerCase()` を外し、B-19 の注と UT-AU-049 の書き方を「`%40` を含む区切り（アドレスの部分が小文字・大文字）」に、UT の名前を「アドレスの部分の大文字・小文字」に直した | reviewer（2026-12-28、PR-2・PR-3） |
| 50 | PR-2 `worker/auth/log.test.ts`: 10 万文字の UT の閾値 50ms は CI の遅さで誤って失敗しうる | Minor | 1000ms に緩めた（長さの 2 乗の処理なら約 11 秒かかるので検出できる）。UT-AU-049 も直した | reviewer（2026-12-28、PR-2・PR-3） |
| 51 | PR-4 `worker/app.test.ts` UT-AU-060: `app.request` は `Content-Length` を付けないので、`Content-Length` による判定（§4.8 の 1 つ目）が試されていない。API-001・003 も同じ | Major | `Content-Length` を明示した要求と、ストリームの本文で `Content-Length` のない要求（読みながら数える側）を分けて作り、API-011・API-001・API-003 のそれぞれで 1024 バイト（通る）と 1025 バイト（413）を確かめる形にした。要求を作るときに、`Content-Length` があること・ないことも確かめる（§4.8 の注・§6.1） | reviewer（2026-12-28、PR-4） |
| 52 | §9 PR-4: 完了条件の「CPU 時間の実測の記録」が、`docs/project/status.md` の「ステージングへのデプロイの後に回す」と食い違う | Minor | PM の判断（2026-12-28）のとおり、PR-4 の作業範囲と完了条件から外し、最初のステージングへのデプロイのあとに回すと §9 の注に書いた（`status.md` の 12/24 の行と合わせた） | reviewer（2026-12-28、PR-4） |
| 53 | §3.2: 図に、③ のあとの本文の大きさの判定（413）の分岐がない | Minor | ③ の `Content-Type` の確認のあとに `limitBody` の判定と 413 `invalid_input` の分岐を描き足した | reviewer（2026-12-28、PR-4） |
| 54 | PR-4 `shared/validation/display-name.ts`: 対になっていないサロゲートを含む名前と、見た目が空の名前（空白・ZWJ・U+200B などだけ）が通る | Minor | PM の判断（2026-12-28）で直した。対になっていないサロゲートは使えない文字（`\p{Cs}`。`invalid_char`）、見た目が空の名前は `required` にした。ZWJ を絵文字の中で使う名前は通すまま（§4.3・§10.2 P-6）。UT-AU-055・121 に足した | reviewer（2026-12-28、PR-4） |
| 55 | §4.8: `Content-Length` が嘘のときや数値でないときに、`bodyLimit` の判定を通ることが書かれていない | Minor | §4.8 に注を足した（判定は通るが、本番では HTTP の仕組みで、届く本文は `Content-Length` の値の分までになるので実害がない。RFC 9112 §6.3 などからの判断） | reviewer（2026-12-28、PR-4） |
| 56 | §9 の注「デプロイの前の確認」: `grep` がファイル全体を見るので、ステージングだけを出すときにも本番の仮の値で止まる | Minor | デプロイする環境の範囲だけを確かめる手順と、ステージングの例（`sed` で範囲を切り出して `grep`）にした | reviewer（2026-12-28、PR-3 の残り） |
| 57 | 本文に「要確認 C-02」が残っており、§10.1.1 の照合の結果と食い違って読める | Minor | §2.1 #34・§2.2・§2.3・§2.4・§2.5・§3.3・§4.4・§6・§8・§9 の「要確認 C-02」を、§10.1.1 の結果か参照に置き換えた。照合の記録がなかった必須の列は、1.7.32 の表の定義と照合し、§10.1.1 に「必須の列」の行を足した | reviewer（2026-12-28、PR-3 の残り） |
| 58 | §4.6: `RequireAuth` の「表示されるたびに `refresh()` を 1 回」は、子のルートを切り替えるたびに読み直すように読めるが、実装は共通の枠（#30）が表示されるたびに 1 回 | Minor | 「共通の枠が表示されるたびに 1 回（子のルートの切り替えでは読み直さない）」に直した（§4.6）。コードのコメントも合わせた | reviewer（2026-12-28、PR-5） |
| 59 | §4.6・`App.tsx`: SCR-01 のリンクの行き先 `/terms`・`/privacy`（SCR-12・13）のルートがなく、知らないパスとして `RequireAuth` の下に入るので、ログインしていない人が読めず `/login` に戻される | Minor | 公開のルートとして §4.6 の表に書き、`RequireAuth` の外に置いた。中身は仮のページ（#42 `src/pages/LegalPages.tsx`。見出しと「準備中です。」。文言は §4.7）。本物の文は FR-042 の PR で入れると §9 の注に書いた。UT-AU-126 を足した | reviewer（2026-12-28、PR-5） |
| 60 | `LoginPage.tsx`: Google の画面から戻るボタンで戻ると、bfcache から押したあとの状態のまま復元され、ボタンが押せないまま残る | Minor | `pageshow` で `event.persisted` が true のときに `pending` を false に戻すようにした（画面を外すときに受け取りをやめる）。§4.6 の SCR-01 の行に書き、UT-AU-127 を足した | reviewer（2026-12-28、PR-5） |
| 61 | `HomePage.tsx`: `fetchHealth` は 2xx 以外で普通の `Error` を投げるので、`handleApiError` に渡せない | Minor | 仮の画面なのでコードは変えず、FR-013 で SCR-04 を置き換えるときの宿題として §10.2 P-7 に書いた | reviewer（2026-12-28、PR-5） |
| 62 | `RequireAuth.tsx`・`LoginPage.tsx`: 読み込み中と「接続できません」の表示に `main` と見出しがない。エラーのあと、ボタンからフォーカスが外れたままになる | Minor | `RequireAuth` の読み込み中と「接続できません」を `main` とアプリ名の見出しで包んだ。再読み込みのあとにまた接続できなかったら、出し直したボタンにフォーカスを戻す（`autoFocus`。最初の表示では動かさない）。SCR-01 はログインを始められなかったときにボタンへフォーカスを戻す。§4.6 に書き、UT-AU-107・110 に足した | reviewer（2026-12-28、PR-5） |
| 63 | `shared/validation/display-name.test.ts` UT-AU-121: 「使える」の表に、異体字セレクター付きの文字（❤️ = U+2764 U+FE0F、「葛」+ U+E0100）がない（見た目が空の判定で異体字セレクターを取り除くので、見える文字と一緒なら通ることを確かめたい） | Minor | 2 つを「使える」の表に足した（PR-6）。§6.2 の UT-AU-121 の行に書いた | reviewer（2026-12-28、PR-5） |
| 64 | §4.3: 向きを変える記号だけの名前（`"\u202E"` だけ）は、見た目が空の判定が先に当たって `required` になるが、本書に書かれていない | Minor | §4.3 の見た目が空の名前の注の下に 1 行足し、UT-AU-121 に U+202E だけの値（`required`）を足した（PR-6） | reviewer（2026-12-28、PR-5） |
| 65 | `WelcomePage.tsx`: 400・500・通信の失敗のあと、送っている間に押せなくした送信のボタンからフォーカスが外れたままになる。エラーの文言がボタンと結び付いていない | Minor | 失敗したら押せる状態に戻ったボタンにフォーカスを戻し、文言の `p` に `id` を付けて、失敗したときだけボタンの `aria-describedby` にした（§4.6）。UT-AU-113 に `toHaveFocus`・`toHaveAccessibleDescription` を足した | reviewer（2026-12-28、PR-6） |
| 66 | `RequireAuth.tsx`・`LoginPage.tsx`: 再読み込みのボタンと「Google でログイン」のボタンも、エラーの文言と結び付いていない | Minor | 同じ形にそろえた（文言の `p` に `id`、失敗したときだけ `aria-describedby`。再読み込みのボタンは接続できなかったときだけ出るので、いつも付ける）。UT-AU-107・110 に足した（§4.6） | reviewer（2026-12-28、PR-6） |
| 67 | `App.tsx`: 知らないパス（`*`）に `RequireOnboarding` がなく、同意前の人に「ページが見つかりません」が出る。基本設計 SCR-03 の「済むまでほかの画面に進めない」と食い違う | Minor | PM の判断（2026-12-28）で `*` に `RequireOnboarding` を付け、同意前なら `/welcome` に移すことにした。UT-AU-119 の同意前の知らないパスの行を `/welcome` に移る期待値に替え、§4.6 の `*` の行の理由を書き直した（UT-AU-124 にも注記） | reviewer（2026-12-28、PR-6） |
| 68 | §4.6 SCR-03: 「400 → 理由の文言」が、実装（`errorInvalidInput` を送信のボタンの下に出す）と食い違う | Minor | 実装に合わせ、400・409・401・そのほかの失敗のそれぞれの扱いを書いた（§4.6） | reviewer（2026-12-28、PR-6） |
| 69 | `WelcomePage.test.tsx`: 同意のチェックなしで、表示名の欄で Enter を押したときに送られないことを確かめていない | Minor | UT-AU-112 に足した（チェックなしでは送らず、チェックしたあとの Enter では送ることも確かめる）。あわせて `docs/test/ut-report-auth.md` §3 の UT-AU-121 のエビデンスを「PR-4・6」に直した | reviewer（2026-12-28、PR-6） |
| 70 | `RequireAuth.tsx` の `retried` が戻らない。`LegalPages.tsx` に戻るリンクがない | Minor | どちらもコードは変えない。PM の判断（2026-12-28）で、`retried` は持ち越し（§10.2 P-8）、戻るリンクは FR-042 の PR に回す（§10.2 P-9） | reviewer（2026-12-28、PR-6） |
