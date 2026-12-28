# テスト報告書: UT ログイン（ログイン・許可アドレス・初回の同意・ログアウト）

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-28 | Claude（実装担当） | 未承認 | 初版（PR-6 `feat/FR-004-welcome` の時点。PR-1〜6 の UT をまとめた） |
| 0.2 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-6 のレビューの指摘の反映（auth.md 版 0.13）のあとの件数とカバレッジに直した。§3 の UT-AU-121 のエビデンスを「PR-4・6」に直した |

- 対象: 詳細設計 `docs/design/detailed/auth.md` 版 0.13 の §6（UT-AU-001〜060・101〜127、E2E-AU-01〜03）
- 対象コミット: ブランチ `feat/FR-004-welcome` の「fix: レビューの指摘を反映する (FR-004)」（「feat: はじめての設定の画面 (FR-004)」`edf5f6b` に main を取り込んだあとの修正）。本書は同じコミットに入るので、ハッシュは本書に書けない。**PR を作ったあと、PM が下の「CI の実行 URL」とあわせて転記する**
- 実施日 / 実施者: 2026-12-28 / Claude（実装担当。ローカル）
- 実行コマンド: リポジトリの直下で `pnpm test`（`pnpm run test:worker && pnpm run test:client`。どちらも `--coverage`）。あわせて `pnpm lint`・`pnpm format:check`・`pnpm typecheck`・`pnpm build` が成功
- CI の実行 URL: （未転記。PR の CI が成功したら PM が転記する）
- E2E: ローカルに Chromium がないため、ローカルでは動かしていない。CI の `e2e` のジョブで確かめる（§3 の E2E の行は「保留」）

## 1. 結果サマリ

| 区分 | 件数（テストの数） | 合格 | 不合格 | 保留 |
|---|---|---|---|---|
| Worker の UT（`vitest.worker.config.ts`、11 ファイル） | 232 | 232 | 0 | 0 |
| 画面・共通の UT（`vitest.client.config.ts`、14 ファイル） | 176 | 176 | 0 | 0 |
| 合計（UT） | 408 | 408 | 0 | 0 |
| E2E（`e2e/smoke.spec.ts`） | 5 | ― | ― | 5（CI で確認） |

- 設計の UT の ID は 87 個（UT-AU-001〜060・101〜127）。1 つの ID が複数のテスト（`it.each` の行など）になるので、件数はテストの数で数えた。ログインの機能より前からあるテスト（i18n など）も含む。
- ファイルごとのテストの数（`--reporter=json` で数えた）: Worker は `app.test.ts` 54、`auth/routes.test.ts` 55、`routes/me.test.ts` 46、`auth/hooks.test.ts` 21、`auth/log.test.ts` 19、`auth/allowlist.test.ts` 13、`middleware/write-origin.test.ts` 13、`db/schema.test.ts` 4、`index.test.ts` 3、`scheduled.test.ts` 2、`auth/config.test.ts` 2。画面・共通は `shared/validation/display-name.test.ts` 46、`src/api.test.ts` 28、`src/App.test.tsx` 27、`src/pages/WelcomePage.test.tsx` 21、`src/auth/AuthProvider.test.tsx` 16、`src/pages/LoginPage.test.tsx` 8、`src/auth/RequireAuth.test.tsx` 7、`src/components/Header.test.tsx` 6、`shared/text.test.ts` 5、`shared/auth.test.ts` 3、`src/i18n/index.test.ts` 3、`src/pages/HomePage.test.tsx` 3、`src/main.test.tsx` 2、`src/navigation.test.ts` 1。

## 2. カバレッジ（UT のみ）

istanbul 方式。「All files」の行（`coverage/*/coverage-summary.json` の数）。

| 指標 | Worker | 画面・共通 | 基準 |
|---|---|---|---|
| 行 | 100%（166/166） | 100%（214/214） | 100% |
| 分岐 | 100%（74/74） | 100%（101/101） | 100% |
| 関数 | 100%（50/50） | 100%（59/59） | 100% |
| 文 | 100%（171/171） | 100%（214/214） | 100% |

- 対象外にしたのは、基本設計 §8 で承認された種類（CX-1〜5。auth.md §7）だけ。`istanbul ignore` は使っていない。
- 未達: なし（`docs/test/coverage-exceptions.md` の CE の起票なし）。

## 3. テストケース一覧

手順と期待結果の細かい値は、auth.md §6 の同じ ID の行にある（ここに写すと食い違うおそれがあるため、参照にした）。エビデンスはテストのファイルと、そのテストを入れた PR（auth.md §9）。

| ID | 対応要件 | 観点 | 手順 | 期待結果 | 結果 | エビデンス |
|---|---|---|---|---|---|---|
| UT-AU-001 | FR-002, FR-003 | 正常 | 対象: allowlist。手順は auth.md §6 の UT-AU-001 の行 | auth.md §6 の UT-AU-001 の行のとおり | 合格 | `apps/web/worker/auth/allowlist.test.ts`（PR-2） |
| UT-AU-002 | FR-002 | 境界 | 対象: allowlist。手順は auth.md §6 の UT-AU-002 の行 | auth.md §6 の UT-AU-002 の行のとおり | 合格 | `apps/web/worker/auth/allowlist.test.ts`（PR-2） |
| UT-AU-003 | FR-002 | 異常 | 対象: allowlist。手順は auth.md §6 の UT-AU-003 の行 | auth.md §6 の UT-AU-003 の行のとおり | 合格 | `apps/web/worker/auth/allowlist.test.ts`（PR-2） |
| UT-AU-004 | FR-002 | 境界 | 対象: allowlist。手順は auth.md §6 の UT-AU-004 の行 | auth.md §6 の UT-AU-004 の行のとおり | 合格 | `apps/web/worker/auth/allowlist.test.ts`（PR-2） |
| UT-AU-005 | FR-002, FR-032 | 正常・異常 | 対象: allowlist。手順は auth.md §6 の UT-AU-005 の行 | auth.md §6 の UT-AU-005 の行のとおり | 合格 | `apps/web/worker/auth/allowlist.test.ts`（PR-2） |
| UT-AU-006 | NFR-005 | 正常 | 対象: hooks。手順は auth.md §6 の UT-AU-006 の行 | auth.md §6 の UT-AU-006 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-007 | FR-002, NFR-005 | 異常 | 対象: hooks。手順は auth.md §6 の UT-AU-007 の行 | auth.md §6 の UT-AU-007 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-008 | NFR-005 | 正常 | 対象: hooks。手順は auth.md §6 の UT-AU-008 の行 | auth.md §6 の UT-AU-008 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-009 | NFR-005 | 正常 | 対象: hooks。手順は auth.md §6 の UT-AU-009 の行 | auth.md §6 の UT-AU-009 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-010 | FR-002, FR-003, NFR-005 | 正常・異常・境界 | 対象: hooks。手順は auth.md §6 の UT-AU-010 の行 | auth.md §6 の UT-AU-010 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-011 | NFR-005 | 正常 | 対象: hooks。手順は auth.md §6 の UT-AU-011 の行 | auth.md §6 の UT-AU-011 の行のとおり | 合格 | `apps/web/worker/auth/hooks.test.ts`（PR-2） |
| UT-AU-012 | FR-001, NFR-005 | 正常 | 対象: ログイン。手順は auth.md §6 の UT-AU-012 の行 | auth.md §6 の UT-AU-012 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-013 | FR-001, NFR-005（基本設計 §5.3 受入基準 1） | 正常 | 対象: ログイン。手順は auth.md §6 の UT-AU-013 の行 | auth.md §6 の UT-AU-013 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-014 | NFR-002 | 正常 | 対象: ログイン。手順は auth.md §6 の UT-AU-014 の行 | auth.md §6 の UT-AU-014 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-015 | FR-001, NFR-005（受入基準 2） | 正常 | 対象: ログイン。手順は auth.md §6 の UT-AU-015 の行 | auth.md §6 の UT-AU-015 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-016 | FR-001, NFR-005（受入基準 3） | 正常 | 対象: セッション。手順は auth.md §6 の UT-AU-016 の行 | auth.md §6 の UT-AU-016 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-017 | FR-002, NFR-005（受入基準 4） | 異常 | 対象: ログイン。手順は auth.md §6 の UT-AU-017 の行 | auth.md §6 の UT-AU-017 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-018 | FR-002 | 異常 | 対象: ログイン。手順は auth.md §6 の UT-AU-018 の行 | auth.md §6 の UT-AU-018 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-019 | FR-002, FR-003, NFR-005（受入基準 5） | 異常 | 対象: ログイン。手順は auth.md §6 の UT-AU-019 の行 | auth.md §6 の UT-AU-019 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-020 | FR-002 | 境界 | 対象: ログイン。手順は auth.md §6 の UT-AU-020 の行 | auth.md §6 の UT-AU-020 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-021 | FR-001, FR-002 | 異常 | 対象: ログイン。手順は auth.md §6 の UT-AU-021 の行 | auth.md §6 の UT-AU-021 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-022 | C-02 | 正常 | 対象: ログイン。手順は auth.md §6 の UT-AU-022 の行 | auth.md §6 の UT-AU-022 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-023 | FR-002, NFR-005 | 異常 | 対象: authRoutes。手順は auth.md §6 の UT-AU-023 の行 | auth.md §6 の UT-AU-023 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-024 | NFR-002 | 異常 | 対象: authRoutes。手順は auth.md §6 の UT-AU-024 の行 | auth.md §6 の UT-AU-024 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-025 | FR-001 | 異常 | 対象: authRoutes。手順は auth.md §6 の UT-AU-025 の行 | auth.md §6 の UT-AU-025 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-026 | NFR-005, FR-002 | 正常 | 対象: authRoutes。手順は auth.md §6 の UT-AU-026 の行 | auth.md §6 の UT-AU-026 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-027 | FR-002, NFR-002 (1) | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-027 の行 | auth.md §6 の UT-AU-027 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-028 | NFR-002 (1)（§4.2 の順番） | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-028 の行 | auth.md §6 の UT-AU-028 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-029 | FR-002 | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-029 の行 | auth.md §6 の UT-AU-029 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-030 | FR-003 | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-030 の行 | auth.md §6 の UT-AU-030 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-031 | NFR-002 | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-031 の行 | auth.md §6 の UT-AU-031 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-032 | NFR-002 | 異常・境界 | 対象: 共通。手順は auth.md §6 の UT-AU-032 の行 | auth.md §6 の UT-AU-032 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-033 | NFR-002 | 正常・境界 | 対象: 共通。手順は auth.md §6 の UT-AU-033 の行 | auth.md §6 の UT-AU-033 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-034 | NFR-002 | 異常 | 対象: 共通。手順は auth.md §6 の UT-AU-034 の行 | auth.md §6 の UT-AU-034 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-035 | FR-005 | 正常 | 対象: 共通。手順は auth.md §6 の UT-AU-035 の行 | auth.md §6 の UT-AU-035 の行のとおり | 合格 | `apps/web/worker/app.test.ts`、`apps/web/worker/auth/routes.test.ts`（PR-3・4） |
| UT-AU-036 | FR-004 | 異常 | 対象: 同意。手順は auth.md §6 の UT-AU-036 の行 | auth.md §6 の UT-AU-036 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-037 | FR-004, NFR-005 | 正常 | 対象: 同意。手順は auth.md §6 の UT-AU-037 の行 | auth.md §6 の UT-AU-037 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-038 | FR-004 | 正常 | 対象: 同意。手順は auth.md §6 の UT-AU-038 の行 | auth.md §6 の UT-AU-038 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-039 | FR-004 | 異常 | 対象: 同意。手順は auth.md §6 の UT-AU-039 の行 | auth.md §6 の UT-AU-039 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-040 | FR-004, NFR-002 | 境界 | 対象: 同意。手順は auth.md §6 の UT-AU-040 の行 | auth.md §6 の UT-AU-040 の行のとおり | 合格 | `apps/web/shared/validation/display-name.test.ts`、`apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-041 | NFR-002 | 異常 | 対象: 同意。手順は auth.md §6 の UT-AU-041 の行 | auth.md §6 の UT-AU-041 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-042 | FR-004 | 異常 | 対象: 同意。手順は auth.md §6 の UT-AU-042 の行 | auth.md §6 の UT-AU-042 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-043 | FR-032 | 正常 | 対象: me。手順は auth.md §6 の UT-AU-043 の行 | auth.md §6 の UT-AU-043 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-044 | HNS-043 (6) | 異常 | 対象: 同意。手順は auth.md §6 の UT-AU-044 の行 | auth.md §6 の UT-AU-044 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-045 | FR-005 | 正常 | 対象: ログアウト。手順は auth.md §6 の UT-AU-045 の行 | auth.md §6 の UT-AU-045 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-046 | FR-005, NFR-002 | 異常・境界 | 対象: ログアウト。手順は auth.md §6 の UT-AU-046 の行 | auth.md §6 の UT-AU-046 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-047 | C-02 | 正常・境界 | 対象: 定時の削除。手順は auth.md §6 の UT-AU-047 の行 | auth.md §6 の UT-AU-047 の行のとおり | 合格 | `apps/web/worker/scheduled.test.ts`（PR-1） |
| UT-AU-048 | C-02 | 正常・異常 | 対象: 定時の削除。手順は auth.md §6 の UT-AU-048 の行 | auth.md §6 の UT-AU-048 の行のとおり | 合格 | `apps/web/worker/index.test.ts`（PR-1） |
| UT-AU-049 | HNS-043 (6) | 正常・境界 | 対象: ログ。手順は auth.md §6 の UT-AU-049 の行 | auth.md §6 の UT-AU-049 の行のとおり | 合格 | `apps/web/worker/auth/log.test.ts`（PR-2） |
| UT-AU-050 | HNS-043 (6) | 異常 | 対象: ログ。手順は auth.md §6 の UT-AU-050 の行 | auth.md §6 の UT-AU-050 の行のとおり | 合格 | `apps/web/worker/auth/routes.test.ts`（PR-3） |
| UT-AU-051 | NFR-002 | 正常 | 対象: 設定。手順は auth.md §6 の UT-AU-051 の行 | auth.md §6 の UT-AU-051 の行のとおり | 合格 | `apps/web/worker/auth/config.test.ts`（PR-3） |
| UT-AU-052 | FR-002 | 正常 | 対象: 入口。手順は auth.md §6 の UT-AU-052 の行 | auth.md §6 の UT-AU-052 の行のとおり | 合格 | `apps/web/worker/index.test.ts`（PR-4） |
| UT-AU-053 | FR-001, NFR-005（§7 の関数のカバレッジ） | 正常 | 対象: スキーマ。手順は auth.md §6 の UT-AU-053 の行 | auth.md §6 の UT-AU-053 の行のとおり | 合格 | `apps/web/worker/db/schema.test.ts`（PR-1） |
| UT-AU-054 | HNS-043 (6) | 正常・異常 | 対象: ログ。手順は auth.md §6 の UT-AU-054 の行 | auth.md §6 の UT-AU-054 の行のとおり | 合格 | `apps/web/worker/auth/log.test.ts`（PR-2） |
| UT-AU-055 | FR-004, NFR-002 | 異常・境界 | 対象: 同意。手順は auth.md §6 の UT-AU-055 の行 | auth.md §6 の UT-AU-055 の行のとおり | 合格 | `apps/web/shared/validation/display-name.test.ts`、`apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-056 | FR-005 | 正常 | 対象: ログアウト。手順は auth.md §6 の UT-AU-056 の行 | auth.md §6 の UT-AU-056 の行のとおり | 合格 | `apps/web/worker/routes/me.test.ts`（PR-4） |
| UT-AU-057 | NFR-002, FR-002 | 正常・異常 | 対象: health。手順は auth.md §6 の UT-AU-057 の行 | auth.md §6 の UT-AU-057 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-058 | NFR-002 | 正常・異常・境界 | 対象: write-origin。手順は auth.md §6 の UT-AU-058 の行 | auth.md §6 の UT-AU-058 の行のとおり | 合格 | `apps/web/worker/middleware/write-origin.test.ts`（PR-3） |
| UT-AU-059 | HNS-043 (6), NFR-002 | 異常 | 対象: errors（`app.onError`）。手順は auth.md §6 の UT-AU-059 の行 | auth.md §6 の UT-AU-059 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-060 | NFR-002 | 正常・異常・境界 | 対象: 本文の大きさ。手順は auth.md §6 の UT-AU-060 の行 | auth.md §6 の UT-AU-060 の行のとおり | 合格 | `apps/web/worker/app.test.ts`（PR-4） |
| UT-AU-101 | NFR-002 | 正常・境界 | 対象: `shared/text.ts`。手順は auth.md §6 の UT-AU-101 の行 | auth.md §6 の UT-AU-101 の行のとおり | 合格 | `apps/web/shared/text.test.ts`（PR-4） |
| UT-AU-102 | FR-004 | 正常・異常・境界 | 対象: `display-name.ts`。手順は auth.md §6 の UT-AU-102 の行 | auth.md §6 の UT-AU-102 の行のとおり | 合格 | `apps/web/shared/validation/display-name.test.ts`（PR-4） |
| UT-AU-103 | FR-004 | 正常 | 対象: `src/api.ts`。手順は auth.md §6 の UT-AU-103 の行 | auth.md §6 の UT-AU-103 の行のとおり | 合格 | `apps/web/src/api.test.ts`（PR-5） |
| UT-AU-104 | FR-002 | 異常 | 対象: `src/api.ts`。手順は auth.md §6 の UT-AU-104 の行 | auth.md §6 の UT-AU-104 の行のとおり | 合格 | `apps/web/src/api.test.ts`（PR-5） |
| UT-AU-105 | FR-004 | 正常 | 対象: `src/api.ts`。手順は auth.md §6 の UT-AU-105 の行 | auth.md §6 の UT-AU-105 の行のとおり | 合格 | `apps/web/src/api.test.ts`（PR-6） |
| UT-AU-106 | FR-001, NFR-002 | 正常・異常 | 対象: `src/api.ts`。手順は auth.md §6 の UT-AU-106 の行 | auth.md §6 の UT-AU-106 の行のとおり | 合格 | `apps/web/src/api.test.ts`（PR-5） |
| UT-AU-107 | FR-002, FR-004 | 正常・異常 | 対象: `RequireAuth`。手順は auth.md §6 の UT-AU-107 の行 | auth.md §6 の UT-AU-107 の行のとおり | 合格 | `apps/web/src/auth/RequireAuth.test.tsx`（PR-5） |
| UT-AU-108 | FR-002, FR-003, FR-004 | 異常 | 対象: `handleApiError`（`AuthProvider.tsx`）。手順は auth.md §6 の UT-AU-108 の行 | auth.md §6 の UT-AU-108 の行のとおり | 合格 | `apps/web/src/auth/AuthProvider.test.tsx`（PR-5） |
| UT-AU-109 | FR-001 | 正常 | 対象: SCR-01。手順は auth.md §6 の UT-AU-109 の行 | auth.md §6 の UT-AU-109 の行のとおり | 合格 | `apps/web/src/pages/LoginPage.test.tsx`（PR-5） |
| UT-AU-110 | FR-001 | 異常・正常 | 対象: SCR-01。手順は auth.md §6 の UT-AU-110 の行 | auth.md §6 の UT-AU-110 の行のとおり | 合格 | `apps/web/src/pages/LoginPage.test.tsx`（PR-5） |
| UT-AU-111 | FR-002 | 正常 | 対象: SCR-02。手順は auth.md §6 の UT-AU-111 の行 | auth.md §6 の UT-AU-111 の行のとおり | 合格 | `apps/web/src/App.test.tsx`（PR-5） |
| UT-AU-112 | FR-004 | 正常 | 対象: SCR-03。手順は auth.md §6 の UT-AU-112 の行 | auth.md §6 の UT-AU-112 の行のとおり | 合格 | `apps/web/src/pages/WelcomePage.test.tsx`（PR-6） |
| UT-AU-113 | FR-004 | 異常・境界 | 対象: SCR-03。手順は auth.md §6 の UT-AU-113 の行 | auth.md §6 の UT-AU-113 の行のとおり | 合格 | `apps/web/src/pages/WelcomePage.test.tsx`（PR-6） |
| UT-AU-114 | FR-004 | 正常 | 対象: SCR-03。手順は auth.md §6 の UT-AU-114 の行 | auth.md §6 の UT-AU-114 の行のとおり | 合格 | `apps/web/src/pages/WelcomePage.test.tsx`（PR-6） |
| UT-AU-115 | FR-004 | 正常 | 対象: SCR-03。手順は auth.md §6 の UT-AU-115 の行 | auth.md §6 の UT-AU-115 の行のとおり | 合格 | `apps/web/src/pages/WelcomePage.test.tsx`（PR-6） |
| UT-AU-116 | FR-005 | 正常 | 対象: SCR-15。手順は auth.md §6 の UT-AU-116 の行 | auth.md §6 の UT-AU-116 の行のとおり | 合格 | `apps/web/src/components/Header.test.tsx`（PR-5） |
| UT-AU-117 | FR-005 | 異常・境界 | 対象: SCR-15。手順は auth.md §6 の UT-AU-117 の行 | auth.md §6 の UT-AU-117 の行のとおり | 合格 | `apps/web/src/components/Header.test.tsx`（PR-5） |
| UT-AU-118 | FR-005 | 正常 | 対象: 戻るボタン。手順は auth.md §6 の UT-AU-118 の行 | auth.md §6 の UT-AU-118 の行のとおり | 合格 | `apps/web/src/App.test.tsx`（PR-5） |
| UT-AU-119 | FR-001〜005 | 正常 | 対象: `App`。手順は auth.md §6 の UT-AU-119 の行 | auth.md §6 の UT-AU-119 の行のとおり | 合格 | `apps/web/src/App.test.tsx`（PR-6） |
| UT-AU-120 | ― | 正常・異常 | 対象: `HomePage`（仮）。手順は auth.md §6 の UT-AU-120 の行 | auth.md §6 の UT-AU-120 の行のとおり | 合格 | `apps/web/src/pages/HomePage.test.tsx`（PR-5） |
| UT-AU-121 | FR-004 | 異常・境界 | 対象: `display-name.ts`。手順は auth.md §6 の UT-AU-121 の行 | auth.md §6 の UT-AU-121 の行のとおり | 合格 | `apps/web/shared/validation/display-name.test.ts`（PR-4・6） |
| UT-AU-122 | FR-001, FR-002 | 正常 | 対象: `shared/auth.ts`。手順は auth.md §6 の UT-AU-122 の行 | auth.md §6 の UT-AU-122 の行のとおり | 合格 | `apps/web/shared/auth.test.ts`（PR-3） |
| UT-AU-123 | FR-005 | 正常・異常 | 対象: `src/api.ts`。手順は auth.md §6 の UT-AU-123 の行 | auth.md §6 の UT-AU-123 の行のとおり | 合格 | `apps/web/src/api.test.ts`（PR-5） |
| UT-AU-124 | FR-001, FR-002, FR-005 | 正常・異常 | 対象: `App`・`main.tsx`。手順は auth.md §6 の UT-AU-124 の行 | auth.md §6 の UT-AU-124 の行のとおり | 合格 | `apps/web/src/main.test.tsx`（PR-5） |
| UT-AU-125 | FR-002, FR-005 | 正常・異常 | 対象: `AuthProvider`。手順は auth.md §6 の UT-AU-125 の行 | auth.md §6 の UT-AU-125 の行のとおり | 合格 | `apps/web/src/auth/AuthProvider.test.tsx`（PR-5） |
| UT-AU-126 | FR-042（仮） | 正常 | 対象: `App`（SCR-12・13）。手順は auth.md §6 の UT-AU-126 の行 | auth.md §6 の UT-AU-126 の行のとおり | 合格 | `apps/web/src/App.test.tsx`（PR-5） |
| UT-AU-127 | FR-001 | 正常・境界 | 対象: SCR-01。手順は auth.md §6 の UT-AU-127 の行 | auth.md §6 の UT-AU-127 の行のとおり | 合格 | `apps/web/src/pages/LoginPage.test.tsx`（PR-5） |
| E2E-AU-01 | FR-002 | E2E | `/` を開く | `/login` に移り、「Google でログイン」が見える。データの部品がない | 保留（CI で確認） | `apps/web/e2e/smoke.spec.ts` |
| E2E-AU-02 | FR-002 | E2E | `GET /api/health`・`/api/health/db` | 401 | 保留（CI で確認） | `apps/web/e2e/smoke.spec.ts` |
| E2E-AU-03 | FR-002 | E2E | `/not-invited` を開く | 決まった文言 | 保留（CI で確認） | `apps/web/e2e/smoke.spec.ts` |

## 4. 不具合

| Issue | 内容 | 重要度 | 状態 |
|---|---|---|---|
| ― | なし（本書の時点でテストの不合格はない） | ― | ― |
