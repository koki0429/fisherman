# テスト報告書: UT 釣り場・釣果・タイムライン・地図・通報と非表示・規約（F1〜F10）

| 版 | 日付 | 作成 | 承認 | 変更内容 |
|---|---|---|---|---|
| 0.1 | 2026-12-28 | Claude（実装担当） | 未承認 | 初版（PR-F9 `feat/FR-030-report-screens` の時点。F1〜F6・F8・F9 の UT をまとめた） |
| 0.2 | 2026-12-28 | Claude（実装担当） | 未承認 | PR-F9 のレビューの指摘（Minor 4 件。features.md §11 の 36）を直したあとの `pnpm test` の結果に合わせた（画面・共通 743 → 752 件、カバレッジの分母） |
| 0.3 | 2026-12-28 | Claude（実装担当） | 未承認 | F7（地図。PR #30）と F10（規約。PR #27）が main に入ったので、「対象外」としていた UT-FT-120〜122・150 を main のテストで確かめた結果に改めた。件数（画面・共通 752 → 826 件）とカバレッジの分母を、main の `3b1519d` での `pnpm test` の結果に合わせた。E2E-FT-01〜05・07〜09 の CI（PR #30）の結果を足した |

- 対象: 詳細設計 `docs/design/detailed/features.md` 版 0.4 の §6（UT-FT-001〜066・100〜150。§11 の 41 までの反映を含む）
- 対象コミット: main の `3b1519d134994f7a66755926218ab6dc70db0729`（「Merge pull request #27」。F1〜F10 の PR #21〜#30 がすべて入っている）。版 0.3 の件数とカバレッジは、このコミットで実行した結果。版 0.2 までは、ブランチ `feat/FR-030-report-screens`（F7・F10 が入る前）の結果だった
- F7・F10 の取り込み: 版 0.2 で「対象外（このブランチにない）」としていた F7（地図の画面。UT-FT-120〜122、E2E-FT-01〜03・07〜09）と F10（規約の本文。UT-FT-150、E2E-FT-06）は、PR #30（F7）と PR #27（F10）で main に入った。版 0.3 では、どちらも件数とカバレッジに入っている
- 実施日 / 実施者: 2026-12-28 / Claude（実装担当。ローカル）
- 実行コマンド: リポジトリの直下で `pnpm test`（`pnpm run test:worker && pnpm run test:client`。どちらも `--coverage`）。あわせて `pnpm lint`・`pnpm format:check`・`pnpm typecheck`・`pnpm build` が成功。ファイルごとの件数は `pnpm exec vitest run --config <設定> --reporter=json` で数えた
- CI の実行 URL: PR #27（head b0df376）https://github.com/koki0429/fisherman/actions/runs/52271047756 、PR #30（head e8945c0）https://github.com/koki0429/fisherman/actions/runs/52247437938
- E2E: ローカルに Chromium がないため、ローカルでは動かしていない。PR #30 の CI の `e2e` のジョブは、PR #30 の head（`e8945c0`）の `apps/web/e2e/` の 13 件（`smoke.spec.ts` 5・`map.spec.ts` 6・`spot-detail.spec.ts` 1・`timeline.spec.ts` 1）を `chromium` と `mobile` の 2 つのプロジェクトで動かす、合わせて 26 件。ジョブ全体で 21 件が通過し、5 件はプロジェクトの対象外として省略した。通過した 21 件の内訳は、地図（E2E-FT-01〜03・07〜09）7 件、E2E-FT-04 2 件、E2E-FT-05 2 件、スモーク（`/` の 200・E2E-AU-01・E2E-AU-02 の 2 件・E2E-AU-03 の 5 件 × 2 プロジェクト）10 件。省略した 5 件は、パソコンの大きさだけで動かす E2E-FT-01・02・08 の `mobile` の 3 件と、スマホの大きさだけで動かす E2E-FT-03・09 の `chromium` の 2 件。このことから、要確認 C-F03（CI の Chromium で WebGL が使えるか）と C-F11（CDP で指の動きを送れるか）は、起動のオプションを足さずに動いた。E2E-FT-06（`legal.spec.ts`）は PR #27 で足したもので、PR #30 の head にはない。PR #27 の CI の `e2e` のジョブ（head `b0df376`。check run 161647878521）で、`legal.spec.ts` の 2 件（利用規約・プライバシーポリシー）を `chromium` と `mobile` の 2 つのプロジェクトで動かした 4 件がすべて通過した（PM が CI のログで確かめた）。このジョブ全体では 25 件が通過し、5 件はプロジェクトの対象外として省略した

## 1. 結果サマリ

| 区分 | 件数（テストの数） | 合格 | 不合格 | 保留 |
|---|---|---|---|---|
| Worker の UT（`vitest.worker.config.ts`、24 ファイル） | 672 | 672 | 0 | 0 |
| 画面・共通の UT（`vitest.client.config.ts`、40 ファイル） | 826 | 826 | 0 | 0 |
| 合計（UT） | 1,498 | 1,498 | 0 | 0 |
| E2E-FT-01〜03・07〜09（`e2e/map.spec.ts`、PR #30 の CI。2 プロジェクト） | 6（ID の数。実行は 7 件: E2E-FT-07 は 2 つのプロジェクトで動く） | 6 | 0 | 0 |
| E2E-FT-04・05（`e2e/spot-detail.spec.ts`・`e2e/timeline.spec.ts`、PR #30 の CI。2 プロジェクト） | 2（ID の数。実行は 4 件: どちらも 2 つのプロジェクトで動く） | 2 | 0 | 0 |
| E2E-FT-06（`e2e/legal.spec.ts`、PR #27 の CI。2 プロジェクト） | 1（ID の数。実行は 4 件: 2 件のテストが 2 つのプロジェクトで動く） | 1 | 0 | 0 |

- 件数はテストの数（`it.each` の行を 1 件と数える）。ログインの機能（`docs/test/ut-report-auth.md`）のテストも同じ実行に含む。
- ファイルごとのテストの数: Worker は `api-matrix.test.ts` 120、`routes/spots.test.ts` 87、`app.test.ts` 66、`routes/catches.test.ts` 64、`auth/routes.test.ts` 55、`routes/me.test.ts` 46、`routes/admin.test.ts` 37、`middleware/body-limit.test.ts` 28、`auth/hooks.test.ts` 21、`auth/log.test.ts` 19、`routes/reports.test.ts` 19、`lib/json-body.test.ts` 16、`lib/ids.test.ts` 14、`auth/allowlist.test.ts` 13、`lib/cursor.test.ts` 13、`middleware/write-origin.test.ts` 13、`db/schema.test.ts` 12、`lib/rate-limit.test.ts` 9、`lib/spot-diff.test.ts` 7、`lib/viewer.test.ts` 4、`index.test.ts` 3、`auth/config.test.ts` 2、`middleware/admin.test.ts` 2、`scheduled.test.ts` 2。画面・共通は `src/api.test.ts` 107、`shared/validation/spot.test.ts` 92、`src/App.test.tsx` 58、`shared/validation/display-name.test.ts` 46、`shared/validation/sns-url.test.ts` 44、`shared/validation/text-field.test.ts` 44、`shared/date.test.ts` 32、`shared/validation/catch.test.ts` 28、`shared/validation/fields.test.ts` 24、`src/pages/SpotDetailPage.test.tsx` 23、`shared/validation/report.test.ts` 21、`src/components/ReportDialog.test.tsx` 21、`src/pages/WelcomePage.test.tsx` 21、`src/map/pointer.test.ts` 19、`src/pages/SpotEditPage.test.tsx` 19、`src/map/spot-features.test.ts` 18、`src/pages/CatchNewPage.test.tsx` 18、`src/auth/AuthProvider.test.tsx` 16、`src/hooks/usePagedList.test.tsx` 15、`src/pages/TimelinePage.test.tsx` 15、`src/pages/SpotNewPage.test.tsx` 14、`src/pages/MapPage.test.tsx` 13、`src/pages/LegalPages.test.tsx` 12、`src/components/CatchCard.test.tsx` 11、`src/pages/AdminReportsPage.test.tsx` 11、`shared/text.test.ts` 10、`src/auth/RequireAuth.test.tsx` 10、`src/components/Header.test.tsx` 10、`src/components/VisibilityToggle.test.tsx` 10、`src/i18n/index.test.ts` 8、`src/pages/LoginPage.test.tsx` 8、`src/components/SpotInfoView.test.tsx` 7、`src/map/config.test.ts` 6、`shared/auth.test.ts` 3、`shared/domain.test.ts` 3、`src/i18n/labels.test.ts` 3、`src/dialogs.test.ts` 2、`src/main.test.tsx` 2、`src/App.map.test.tsx` 1、`src/navigation.test.ts` 1。Worker のテストは F7・F10 で変わっていない（`worker/` の変更なし）。
- F7・F10 で足したテスト（版 0.3。画面・共通 752 → 826 件、+74）: F7 は `src/map/spot-features.test.ts` 18（UT-FT-120）、`src/map/pointer.test.ts` 19（UT-FT-121）、`src/pages/MapPage.test.tsx` 13（UT-FT-122）、`src/map/config.test.ts` 6（§2.1 #41 の地図の決まった値と、#46 の HTTP ヘッダー（CSP・`Permissions-Policy` など）。§6 に専用の ID はない）、`src/App.map.test.tsx` 1（UT-FT-115 の `/map` の `lazy`）、`src/App.test.tsx` に 5（UT-FT-115 のルートの表の `/map`・`/map/extra` の行）。F10 は `src/pages/LegalPages.test.tsx` 12（UT-FT-150）と、`src/App.test.tsx` の `/terms`・`/privacy` の 2 行に、本文の最初の節の見出しの確かめを足した（件数は同じ）。
- F9 で足したテスト: `routes/admin.test.ts` に 2 件（UT-FT-064・065 の残り）、`src/components/ReportDialog.test.tsx` 21、`VisibilityToggle.test.tsx` 10、`CatchCard.test.tsx` 11、`src/pages/AdminReportsPage.test.tsx` 11、`SpotDetailPage.test.tsx` に 4、`src/auth/RequireAuth.test.tsx` に 3、`src/App.test.tsx` に 7（ルートの表の 5 行と、`/admin/reports` の門番の 2 件）。
- うちレビューの指摘（features.md §11 の 36）で足したテスト 9 件: `ReportDialog.test.tsx` に 3（送っている間に Esc で閉じず失敗の文言が出る、「通報」の説明が釣果・釣り場で違う 2 行）、`CatchCard.test.tsx` に 5（釣果の「通報」の説明、非表示・釣り場が非表示・両方では「通報」を出さない 3 行、切り替えで「通報」が消えて戻る）、`SpotDetailPage.test.tsx` に 1（釣り場を非表示にすると釣り場と釣果の「通報」が消え、戻すと出る。2 つの「通報」の説明）。既存の 3 件（送っている間は押せない、メンバーの釣り場の「通報」、非表示の釣り場は「表示に戻す」から）にも確かめを足した。

## 2. カバレッジ（UT のみ）

istanbul 方式。「All files」の行（`coverage/*/coverage-summary.json` の数）。

| 指標 | Worker | 画面・共通 | 基準 |
|---|---|---|---|
| 行 | 100%（442/442） | 100%（1119/1119） | 100% |
| 分岐 | 100%（211/211） | 100%（721/721） | 100% |
| 関数 | 100%（120/120） | 100%（293/293） | 100% |
| 文 | 100%（455/455） | 100%（1151/1151） | 100% |

- 対象外にしたのは、基本設計 §8 で承認された種類（CX-1〜6。features.md §7）だけ。F7 で、CX-6 の `src/map/MapCanvas.tsx` の 1 ファイルを `vitest.client.config.ts` の `exclude` に足した（承認済み。代わりの確かめ方は E2E-FT-01〜03・07〜09 で、PR #30 の CI で通った）。`istanbul ignore` は使っていない。F10 で除外の設定は足していない。
- 未達: なし（`docs/test/coverage-exceptions.md` の CE の起票なし）。

## 3. テストケース一覧

手順と期待結果の細かい値は、features.md §6 の同じ ID の行にある（ここに写すと食い違うおそれがあるため、参照にした）。エビデンスはテストのファイルと、そのテストを入れた PR（features.md §9）。

| ID | 対応要件 | 観点 | 手順 | 期待結果 | 結果 | エビデンス |
|---|---|---|---|---|---|---|
| UT-FT-001 | FR-010, FR-020, FR-024, FR-030, U-12 | 正常 | 対象: `schema.ts`。手順は features.md §6 の UT-FT-001 の行 | features.md §6 の UT-FT-001 の行のとおり | 合格 | `apps/web/worker/db/schema.test.ts`（F1） |
| UT-FT-002 | NFR-002 | 正常・境界 | 対象: `body-limit.ts`。手順は features.md §6 の UT-FT-002 の行 | features.md §6 の UT-FT-002 の行のとおり | 合格 | `apps/web/worker/middleware/body-limit.test.ts`（F1） |
| UT-FT-003 | NFR-002 | 境界 | 対象: `body-limit.ts`。手順は features.md §6 の UT-FT-003 の行 | features.md §6 の UT-FT-003 の行のとおり | 合格 | `apps/web/worker/middleware/body-limit.test.ts`（F1） |
| UT-FT-004 | NFR-002 | 正常・異常 | 対象: `ids.ts`・`cursor.ts`・`json-body.ts`。手順は features.md §6 の UT-FT-004 の行 | features.md §6 の UT-FT-004 の行のとおり | 合格 | `apps/web/worker/lib/cursor.test.ts`、`apps/web/worker/lib/ids.test.ts`、`apps/web/worker/lib/json-body.test.ts`（F1） |
| UT-FT-005 | FR-032, NFR-002 | 正常・異常 | 対象: `viewer.ts`・`admin.ts`。手順は features.md §6 の UT-FT-005 の行 | features.md §6 の UT-FT-005 の行のとおり | 合格 | `apps/web/worker/lib/viewer.test.ts`、`apps/web/worker/middleware/admin.test.ts`（F1） |
| UT-FT-006 | FR-024 | 正常・境界 | 対象: `spot-diff.ts`。手順は features.md §6 の UT-FT-006 の行 | features.md §6 の UT-FT-006 の行のとおり | 合格 | `apps/web/worker/lib/spot-diff.test.ts`（F3） |
| UT-FT-007 | NFR-001 | 正常 | 対象: 問い合わせの計画。手順は features.md §6 の UT-FT-007 の行 | features.md §6 の UT-FT-007 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`、`apps/web/worker/routes/catches.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3・F4・F5） |
| UT-FT-010 | NFR-002 | 正常 | 対象: API の一覧。手順は features.md §6 の UT-FT-010 の行 | features.md §6 の UT-FT-010 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`（F1（F3〜F5 で行を足す）） |
| UT-FT-011 | NFR-002 (1), FR-002 | 異常 | 対象: 全 API。手順は features.md §6 の UT-FT-011 の行 | features.md §6 の UT-FT-011 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`（F1（F3〜F5 で行を足す）） |
| UT-FT-012 | FR-004 | 異常 | 対象: 全 API。手順は features.md §6 の UT-FT-012 の行 | features.md §6 の UT-FT-012 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`（F1（F3〜F5 で行を足す）） |
| UT-FT-013 | NFR-002 | 異常 | 対象: 書き込みの API。手順は features.md §6 の UT-FT-013 の行 | features.md §6 の UT-FT-013 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`（F1（F3〜F5 で行を足す）） |
| UT-FT-014 | HNS-043 (6) | 異常 | 対象: 全 API。手順は features.md §6 の UT-FT-014 の行 | features.md §6 の UT-FT-014 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`（F1（F3〜F5 で行を足す）） |
| UT-FT-015 | NFR-002 (3) | 異常 | 対象: 運営者の API。手順は features.md §6 の UT-FT-015 の行 | features.md §6 の UT-FT-015 の行のとおり | 合格 | `apps/web/worker/api-matrix.test.ts`、`apps/web/worker/middleware/admin.test.ts`（F1・F5） |
| UT-FT-019 | FR-024, U-12 | 異常・境界 | 対象: API-031・033。手順は features.md §6 の UT-FT-019 の行 | features.md §6 の UT-FT-019 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-020 | FR-020 | 正常 | 対象: API-031。手順は features.md §6 の UT-FT-020 の行 | features.md §6 の UT-FT-020 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-021 | FR-020, NFR-002 | 異常 | 対象: API-031。手順は features.md §6 の UT-FT-021 の行 | features.md §6 の UT-FT-021 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-022 | FR-020 | 境界 | 対象: API-031。手順は features.md §6 の UT-FT-022 の行 | features.md §6 の UT-FT-022 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-023 | FR-014, FR-022, FR-032 | 正常 | 対象: API-030。手順は features.md §6 の UT-FT-023 の行 | features.md §6 の UT-FT-023 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-024 | FR-021〜023 | 正常 | 対象: API-032。手順は features.md §6 の UT-FT-024 の行 | features.md §6 の UT-FT-024 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-025 | FR-032 | 異常 | 対象: API-032。手順は features.md §6 の UT-FT-025 の行 | features.md §6 の UT-FT-025 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-026 | FR-021, FR-023, FR-024 | 正常 | 対象: API-033。手順は features.md §6 の UT-FT-026 の行 | features.md §6 の UT-FT-026 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-027 | FR-023, FR-026, Q-020 | 正常 | 対象: API-033。手順は features.md §6 の UT-FT-027 の行 | features.md §6 の UT-FT-027 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-028 | FR-021〜024, NFR-002 | 異常 | 対象: API-033。手順は features.md §6 の UT-FT-028 の行 | features.md §6 の UT-FT-028 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-029 | FR-021〜024 | 境界 | 対象: API-033。手順は features.md §6 の UT-FT-029 の行 | features.md §6 の UT-FT-029 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`、`apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-030 | FR-024 | 正常 | 対象: API-033。手順は features.md §6 の UT-FT-030 の行 | features.md §6 の UT-FT-030 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-031 | FR-024 | 正常 | 対象: API-033。手順は features.md §6 の UT-FT-031 の行 | features.md §6 の UT-FT-031 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-032 | FR-024, FR-032 | 異常 | 対象: API-033。手順は features.md §6 の UT-FT-032 の行 | features.md §6 の UT-FT-032 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-033 | FR-023, FR-024 | 正常 | 対象: API-033。手順は features.md §6 の UT-FT-033 の行 | features.md §6 の UT-FT-033 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-034 | FR-024 | 正常・境界 | 対象: API-034。手順は features.md §6 の UT-FT-034 の行 | features.md §6 の UT-FT-034 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-035 | FR-024, FR-032 | 異常 | 対象: API-034。手順は features.md §6 の UT-FT-035 の行 | features.md §6 の UT-FT-035 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-036 | FR-024, NFR-002, U-12 | 異常 | 対象: API-031・033。手順は features.md §6 の UT-FT-036 の行 | features.md §6 の UT-FT-036 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-037 | FR-024, U-12 | 正常・異常・境界 | 対象: API-033。手順は features.md §6 の UT-FT-037 の行 | features.md §6 の UT-FT-037 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-038 | FR-020, U-12 | 正常・異常・境界 | 対象: API-031。手順は features.md §6 の UT-FT-038 の行 | features.md §6 の UT-FT-038 の行のとおり | 合格 | `apps/web/worker/routes/spots.test.ts`（F3） |
| UT-FT-039 | U-12 | 境界 | 対象: `rate-limit.ts`。手順は features.md §6 の UT-FT-039 の行 | features.md §6 の UT-FT-039 の行のとおり | 合格 | `apps/web/worker/lib/rate-limit.test.ts`（F3） |
| UT-FT-040 | FR-010 | 正常 | 対象: API-021。手順は features.md §6 の UT-FT-040 の行 | features.md §6 の UT-FT-040 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-041 | FR-010, NFR-002 | 異常 | 対象: API-021。手順は features.md §6 の UT-FT-041 の行 | features.md §6 の UT-FT-041 の行のとおり | 合格 | `apps/web/shared/validation/catch.test.ts`、`apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-042 | FR-010 | 境界 | 対象: API-021。手順は features.md §6 の UT-FT-042 の行 | features.md §6 の UT-FT-042 の行のとおり | 合格 | `apps/web/shared/validation/catch.test.ts`、`apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-043 | FR-010, FR-032 | 異常 | 対象: API-021。手順は features.md §6 の UT-FT-043 の行 | features.md §6 の UT-FT-043 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-044 | FR-013 | 正常・境界 | 対象: API-020。手順は features.md §6 の UT-FT-044 の行 | features.md §6 の UT-FT-044 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-045 | FR-004, FR-013 | 正常 | 対象: API-020。手順は features.md §6 の UT-FT-045 の行 | features.md §6 の UT-FT-045 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-046 | FR-032 | 正常 | 対象: API-020。手順は features.md §6 の UT-FT-046 の行 | features.md §6 の UT-FT-046 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-047 | FR-013, FR-032 | 正常・異常 | 対象: API-020。手順は features.md §6 の UT-FT-047 の行 | features.md §6 の UT-FT-047 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-048 | FR-011 | 正常 | 対象: API-023。手順は features.md §6 の UT-FT-048 の行 | features.md §6 の UT-FT-048 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-049 | FR-011, NFR-002 (2) | 異常 | 対象: API-023。手順は features.md §6 の UT-FT-049 の行 | features.md §6 の UT-FT-049 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-050 | FR-011, FR-032 | 異常 | 対象: API-023。手順は features.md §6 の UT-FT-050 の行 | features.md §6 の UT-FT-050 の行のとおり | 合格 | `apps/web/worker/routes/catches.test.ts`（F4） |
| UT-FT-060 | FR-030 | 正常 | 対象: API-050。手順は features.md §6 の UT-FT-060 の行 | features.md §6 の UT-FT-060 の行のとおり | 合格 | `apps/web/worker/routes/reports.test.ts`（F5） |
| UT-FT-061 | FR-030, NFR-002 | 異常 | 対象: API-050。手順は features.md §6 の UT-FT-061 の行 | features.md §6 の UT-FT-061 の行のとおり | 合格 | `apps/web/worker/routes/reports.test.ts`（F5） |
| UT-FT-062 | FR-030, NFR-002 (4) | 正常 | 対象: API-060。手順は features.md §6 の UT-FT-062 の行 | features.md §6 の UT-FT-062 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`（F5） |
| UT-FT-063 | FR-030 | 境界 | 対象: API-060。手順は features.md §6 の UT-FT-063 の行 | features.md §6 の UT-FT-063 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`（F5） |
| UT-FT-064 | FR-032 | 正常 | 対象: API-062。手順は features.md §6 の UT-FT-064 の行 | features.md §6 の UT-FT-064 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`（F5・F9） |
| UT-FT-065 | FR-032 | 正常 | 対象: API-063。手順は features.md §6 の UT-FT-065 の行 | features.md §6 の UT-FT-065 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`（F5・F9） |
| UT-FT-066 | FR-032, NFR-002 | 異常 | 対象: API-062・063。手順は features.md §6 の UT-FT-066 の行 | features.md §6 の UT-FT-066 の行のとおり | 合格 | `apps/web/worker/routes/admin.test.ts`（F5） |
| UT-FT-100 | FR-021〜024, FR-030 | 正常 | 対象: `shared/domain.ts`。手順は features.md §6 の UT-FT-100 の行 | features.md §6 の UT-FT-100 の行のとおり | 合格 | `apps/web/shared/domain.test.ts`（F1） |
| UT-FT-101 | NFR-002 | 正常・異常・境界 | 対象: `text-field.ts`・`text.ts`。手順は features.md §6 の UT-FT-101 の行 | features.md §6 の UT-FT-101 の行のとおり | 合格 | `apps/web/shared/text.test.ts`、`apps/web/shared/validation/fields.test.ts`、`apps/web/shared/validation/text-field.test.ts`（F2） |
| UT-FT-102 | FR-023, FR-026 | 正常・異常・境界 | 対象: `sns-url.ts`。手順は features.md §6 の UT-FT-102 の行 | features.md §6 の UT-FT-102 の行のとおり | 合格 | `apps/web/shared/validation/sns-url.test.ts`、`apps/web/worker/routes/spots.test.ts`（F2） |
| UT-FT-103 | FR-010, FR-023 | 正常・境界 | 対象: `date.ts`。手順は features.md §6 の UT-FT-103 の行 | features.md §6 の UT-FT-103 の行のとおり | 合格 | `apps/web/shared/date.test.ts`（F2） |
| UT-FT-104 | FR-020〜024 | 正常・異常・境界 | 対象: `spot.ts`。手順は features.md §6 の UT-FT-104 の行 | features.md §6 の UT-FT-104 の行のとおり | 合格 | `apps/web/shared/validation/spot.test.ts`（F2） |
| UT-FT-105 | FR-010 | 正常・異常・境界 | 対象: `catch.ts`。手順は features.md §6 の UT-FT-105 の行 | features.md §6 の UT-FT-105 の行のとおり | 合格 | `apps/web/shared/validation/catch.test.ts`（F2） |
| UT-FT-106 | FR-030 | 正常・異常 | 対象: `report.ts`。手順は features.md §6 の UT-FT-106 の行 | features.md §6 の UT-FT-106 の行のとおり | 合格 | `apps/web/shared/validation/report.test.ts`（F2） |
| UT-FT-107 | ― | 正常・異常 | 対象: `src/api.ts`。手順は features.md §6 の UT-FT-107 の行 | features.md §6 の UT-FT-107 の行のとおり | 合格 | `apps/web/src/api.test.ts`（F2） |
| UT-FT-108 | FR-043 | 正常 | 対象: `i18n/index.ts`・`labels.ts`。手順は features.md §6 の UT-FT-108 の行 | features.md §6 の UT-FT-108 の行のとおり | 合格 | `apps/web/src/i18n/index.test.ts`、`apps/web/src/i18n/labels.test.ts`（F2） |
| UT-FT-109 | U-12 | 正常 | 対象: `src/api.ts`。手順は features.md §6 の UT-FT-109 の行 | features.md §6 の UT-FT-109 の行のとおり | 合格 | `apps/web/src/api.test.ts`（F1） |
| UT-FT-110 | FR-013 | 正常・異常 | 対象: `usePagedList`・`LoadMore`。手順は features.md §6 の UT-FT-110 の行 | features.md §6 の UT-FT-110 の行のとおり | 合格 | `apps/web/src/hooks/usePagedList.test.tsx`（F6） |
| UT-FT-111 | FR-001, FR-013 | 正常 | 対象: `TimelinePage`・`CatchCard`。手順は features.md §6 の UT-FT-111 の行 | features.md §6 の UT-FT-111 の行のとおり | 合格 | `apps/web/src/pages/TimelinePage.test.tsx`、`apps/web/src/App.test.tsx`（F6） |
| UT-FT-112 | FR-011 | 正常・異常 | 対象: `CatchCard`・`dialogs.ts`。手順は features.md §6 の UT-FT-112 の行 | features.md §6 の UT-FT-112 の行のとおり | 合格 | `apps/web/src/dialogs.test.ts`、`apps/web/src/pages/TimelinePage.test.tsx`（F6） |
| UT-FT-113 | FR-010 | 正常・異常・境界 | 対象: `CatchNewPage`。手順は features.md §6 の UT-FT-113 の行 | features.md §6 の UT-FT-113 の行のとおり | 合格 | `apps/web/src/pages/CatchNewPage.test.tsx`（F6） |
| UT-FT-114 | FR-005, FR-032 | 正常 | 対象: `Header`。手順は features.md §6 の UT-FT-114 の行 | features.md §6 の UT-FT-114 の行のとおり | 合格 | `apps/web/src/components/Header.test.tsx`（F6） |
| UT-FT-115 | FR-002, FR-004 | 正常 | 対象: `App`。手順は features.md §6 の UT-FT-115 の行 | features.md §6 の UT-FT-115 の行のとおり | 合格 | `apps/web/src/App.test.tsx`、`apps/web/src/App.map.test.tsx`（F6〜F9） |
| UT-FT-120 | FR-014, FR-022 | 正常 | 対象: `spot-features.ts`。手順は features.md §6 の UT-FT-120 の行 | features.md §6 の UT-FT-120 の行のとおり | 合格 | `apps/web/src/map/spot-features.test.ts`（F7） |
| UT-FT-121 | FR-014, FR-020 | 正常・境界 | 対象: `pointer.ts`。手順は features.md §6 の UT-FT-121 の行 | features.md §6 の UT-FT-121 の行のとおり | 合格 | `apps/web/src/map/pointer.test.ts`（F7） |
| UT-FT-122 | FR-014, FR-020, FR-022 | 正常・異常 | 対象: `MapPage`。手順は features.md §6 の UT-FT-122 の行 | features.md §6 の UT-FT-122 の行のとおり | 合格 | `apps/web/src/pages/MapPage.test.tsx`（F7） |
| UT-FT-130 | FR-021〜023, FR-026 | 正常・異常 | 対象: `SpotInfoView`。手順は features.md §6 の UT-FT-130 の行 | features.md §6 の UT-FT-130 の行のとおり | 合格 | `apps/web/src/components/SpotInfoView.test.tsx`（F8） |
| UT-FT-131 | FR-021〜026 | 正常・異常 | 対象: `SpotDetailPage`。手順は features.md §6 の UT-FT-131 の行 | features.md §6 の UT-FT-131 の行のとおり | 合格 | `apps/web/src/pages/SpotDetailPage.test.tsx`（F8） |
| UT-FT-132 | FR-020 | 正常・異常・境界 | 対象: `SpotNewPage`。手順は features.md §6 の UT-FT-132 の行 | features.md §6 の UT-FT-132 の行のとおり | 合格 | `apps/web/src/pages/SpotNewPage.test.tsx`（F8） |
| UT-FT-133 | FR-021〜024, U-12 | 正常・異常 | 対象: `SpotEditPage`。手順は features.md §6 の UT-FT-133 の行 | features.md §6 の UT-FT-133 の行のとおり | 合格 | `apps/web/src/pages/SpotEditPage.test.tsx`（F8） |
| UT-FT-140 | FR-030 | 正常・異常 | 対象: `ReportDialog`。手順は features.md §6 の UT-FT-140 の行 | features.md §6 の UT-FT-140 の行のとおり | 合格 | `apps/web/src/components/ReportDialog.test.tsx`（F9） |
| UT-FT-141 | FR-030, FR-032 | 正常 | 対象: `CatchCard`・`SpotDetailPage`（F9 の変更）。手順は features.md §6 の UT-FT-141 の行 | features.md §6 の UT-FT-141 の行のとおり | 合格 | `apps/web/src/components/CatchCard.test.tsx`、`apps/web/src/pages/SpotDetailPage.test.tsx`（F9） |
| UT-FT-142 | FR-032 | 正常・異常 | 対象: `VisibilityToggle`。手順は features.md §6 の UT-FT-142 の行 | features.md §6 の UT-FT-142 の行のとおり | 合格 | `apps/web/src/components/VisibilityToggle.test.tsx`（F9） |
| UT-FT-143 | FR-030, FR-032, NFR-002 | 正常・異常 | 対象: `AdminReportsPage`・`RequireAdmin`。手順は features.md §6 の UT-FT-143 の行 | features.md §6 の UT-FT-143 の行のとおり | 合格 | `apps/web/src/auth/RequireAuth.test.tsx`、`apps/web/src/pages/AdminReportsPage.test.tsx`（F9） |
| UT-FT-150 | FR-042, NFR-005 | 正常 | 対象: `LegalPages`・`legal.ts`。手順は features.md §6 の UT-FT-150 の行 | features.md §6 の UT-FT-150 の行のとおり | 合格 | `apps/web/src/pages/LegalPages.test.tsx`、`apps/web/src/App.test.tsx`（F10） |
| E2E-FT-01 | FR-014 | E2E | features.md §6.3 の E2E-FT-01 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |
| E2E-FT-02 | FR-014, FR-020 | E2E | features.md §6.3 の E2E-FT-02 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |
| E2E-FT-03 | FR-014, NFR-007 | E2E | features.md §6.3 の E2E-FT-03 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |
| E2E-FT-04 | FR-026 | E2E | features.md §6.3 の E2E-FT-04 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/spot-detail.spec.ts`（F8） |
| E2E-FT-05 | FR-013 | E2E | features.md §6.3 の E2E-FT-05 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/timeline.spec.ts`（F6） |
| E2E-FT-06 | FR-042 | E2E | features.md §6.3 の E2E-FT-06 の行 | 同じ行のとおり | 合格（PR #27 の CI） | `apps/web/e2e/legal.spec.ts`（F10） |
| E2E-FT-07 | FR-014 | E2E | features.md §6.3 の E2E-FT-07 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |
| E2E-FT-08 | FR-014 | E2E | features.md §6.3 の E2E-FT-08 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |
| E2E-FT-09 | FR-014, NFR-007 | E2E | features.md §6.3 の E2E-FT-09 の行 | 同じ行のとおり | 合格（PR #30 の CI） | `apps/web/e2e/map.spec.ts`（F7） |

## 4. 受入基準との対応（features.md §9.1）

「main で確かめた」は、§3 の UT（と、書いてあるものは PR #30・#27 の CI の E2E）がすべて合格していること。ログインした状態の E2E（U-05）とステージングの確認は、本書の外。

| 要件 ID | 受入基準（要件定義書） | main で確かめた UT・E2E | 本書の外に残るもの |
|---|---|---|---|
| FR-001 | ログイン後にタイムラインが表示される | UT-FT-111・115 | U-05 の E2E |
| FR-010 | 必須項目が空・500 字超のときは投稿できず、理由が表示される。投稿はすぐタイムラインに出る | UT-FT-040〜043・105・113 | U-05 の E2E |
| FR-011 | 他人の投稿は削除できない（API でも 403） | UT-FT-048〜050・112 | ― |
| FR-013 | 最初の表示は 20 件で、下までスクロールすると次の 20 件 | UT-FT-044・110・111、E2E-FT-05（PR #30 の CI） | U-05 の E2E（E2E-FT-05 は API の偽物で動かした） |
| FR-014 | スマホで地図を拡大・移動でき、ピンから釣り場の詳細を開ける。出典の表示 | UT-FT-120〜122、E2E-FT-01〜03・07〜09（PR #30 の CI） | 本物の OpenFreeMap の出典の文字、本物のスマホの指での拡大・移動、C-F02（OpenFreeMap の読み込み先）と CSP（ステージング。U-05） |
| FR-020 | 登録した釣り場が地図に出る。料金・釣りの可否は「未確認」 | UT-FT-020〜023・104・121・122・130・132、E2E-FT-02 | U-05 の E2E（登録した釣り場が本物の地図に出ること） |
| FR-021 | 3 つの値から選べ、有料のときだけメモ | UT-FT-026・028・104・133 | ― |
| FR-022 | 4 つの値から選べる。「禁止」はピンの色で区別できる | UT-FT-028・104・120・122・133 | ― |
| FR-023 | 未確認以外は情報源と確認日がないと保存できない。SNS は URL が要る。詳細で値の横に情報源と確認日 | UT-FT-026〜029・033・102・104・130・133 | ― |
| FR-024 | 項目を 2 回変更すると、履歴に 2 行 | UT-FT-006・026・030・031・033・034・036・131 | ― |
| U-12 | 変更履歴の行は 1 人 1 日 250 行まで。超える保存は全体を保存せず 429 | UT-FT-001・019・036〜039・109・132・133 | ― |
| FR-025 | すべての釣り場の詳細に注意書き | UT-FT-131 | ― |
| FR-026 | SNS の値の横に「SNS の情報」と元の投稿へのリンク。新しいタブで開く | UT-FT-027・130、E2E-FT-04（PR #30 の CI） | U-05 の E2E（E2E-FT-04 は API の偽物で動かした） |
| FR-030 | 通報すると運営者が一覧で確認できる | UT-FT-060〜063・140・143 | ― |
| FR-032 | 非表示にした投稿は、運営者以外の画面にも API にも出ない | UT-FT-023・025・046・064〜066（F9 で API-020・021・023・030・032・034 の確かめを足した）・141〜143 | U-05 の E2E |
| FR-042 | ログイン画面からリンクで開ける。文面は指示者が確認する | UT-FT-150、E2E-FT-06（PR #27 の CI）。文面は J-2 で指示者が承認（2026-12-28 15:35 マニラ時間。features.md §10.3） | ― |
| FR-043 | 画面の文言がコードに直接書かれていない | `pnpm lint`（#31 の `JSXText` の禁止）が成功、UT-FT-108 | 属性の文字はレビュー |
| NFR-001 | タイムライン 3 秒以内（LCP）。CPU 10ms | UT-FT-007、UT-FT-115（`/map` の `lazy`。`App.map.test.tsx`） | LCP と CPU はステージング |
| NFR-002 | (1) ログインなしで全 API が 401 (2) 他人の釣果の削除が 403 (3) 運営者の API が 403 (4) 運営者以外への応答に通報者の名前がない。入力はサーバーで検証 | (1) UT-FT-010・011 (2) UT-FT-049 (3) UT-FT-015 (4) UT-FT-024・045・062。入力: UT-FT-021・028・041・061・066。画面でも運営者の画面を出さない（UT-FT-143 の `RequireAdmin`） | ― |
| NFR-005 | 現在地を取らない。プライバシーポリシーに項目 | UT-FT-150、`src/map/config.test.ts`（`public/_headers` の `Permissions-Policy: geolocation=(), camera=(), microphone=()`） | ヘッダーが本当に付くこと（ステージング） |
| NFR-006 | カバレッジ 100% | §2 のとおり（Worker・画面・共通とも 100%） | 各 PR の CI |
| NFR-007 | E2E をスマホの画面の大きさで実行して通る | E2E-FT-03・07・09（`mobile` のプロジェクト。PR #30 の CI） | ― |

## 5. 不具合

| Issue | 内容 | 重要度 | 状態 |
|---|---|---|---|
| ― | なし（本書の時点でテストの不合格はない） | ― | ― |
