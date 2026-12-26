---
name: phase-implement
description: 詳細設計・実装・単体テスト（UT）の手順とカバレッジ 100% のルール。機能の実装、バグ修正、テストの作成、カバレッジ不足への対応、プルリクエストの作成のときに使う。
---

# 詳細設計 / 実装 / UT

実装と UT は **同じタスク・同じプルリクエスト** で行う（CI がプルリクエストごとにカバレッジ 100% を強制するため）。
## 入口条件
基本設計書が承認されている。Docker の開発環境が動く。PM から 1 タスク分の依頼を受けている。

## ブランチ・コミット・マージ
- 1 タスク = 1 ブランチ = 1 プルリクエスト。main ブランチに直接 push しない。
- ブランチ名は `<種別>/<要件ID>-<短い説明>` とする。種別は feat / fix / test / docs / chore（例: `feat/FR-003-post-timeline`）。
- コミットメッセージは `<種別>: <内容> (<要件ID>)` とする。
- **マージは PM が行う。** CI の成功と、レビューの Critical / Major が 0 件であることを確かめてからマージする。

## 手順
1. 詳細設計: `docs/design/detailed/<機能>.md` を `.claude/skills/phase-implement/templates/detailed-design.md` から作成する（対応する要件 ID・API ID を記載する）。
2. 実装する。TypeScript strict。秘密情報は `.dev.vars`（Git 管理外）に置く。
3. UT を書く: 正常系・異常系・境界値。期待値を必ず検証する。
4. lint・型チェック・テスト・カバレッジをローカル（Docker）で実行し、通ってからプルリクエストを作る。
5. 機能が完成したら `docs/test/ut-report-<機能>.md` を `.claude/skills/phase-implement/templates/test-report.md` から作成し、CI の URL・コミットハッシュ・カバレッジの値を転記する（CI の成果物は 90 日で消えるため）。

## カバレッジのルール
- 対象は実装ファイル。行・分岐・関数・文がすべて 100%（「100% 以上」という指示を 100% と解釈。Q-002 で確認中）。
- 計測の構成:
  - API（Worker）: Vitest＋`@cloudflare/vitest-pool-workers`。istanbul 方式で計測する（この構成では v8 方式が使えない）。
  - 画面（React）: Vitest＋jsdom＋Testing Library。
  - 地図描画（MapLibre は WebGL を使い jsdom で動かない）: 薄いラッパーに分ける。
- 基本設計で指示者に承認された「対象外のファイル種別」は、カバレッジ設定の exclude に入れてよい。この場合、個別の許可は要らない。
- 承認された種別以外で 100% にできない箇所:
  1. implementer が `docs/test/coverage-exceptions.md` に起票する（テンプレート: `.claude/skills/phase-implement/templates/coverage-exceptions.md`、ID は `CE-xxx`）。起票する内容は、除外する理由と、代わりにどう確認するか。
  2. PM が指示者の許可を得る。**許可が出るまで、除外設定（`istanbul ignore` など）は入れない。**
- 禁止: 期待値を検証しない、カバレッジを稼ぐだけのテスト。

## 出口条件（判定者: PM、プルリクエストごと）
- CI（lint・型チェック・フォーマット・UT・カバレッジ 100%・シークレットスキャン）がすべて成功している
- `review` スキル（コード）による指摘の Critical / Major が 0 件
- 詳細設計とコードに差異がない

## 主なリスク
設計からの逸脱、無意味なテスト、秘密情報のコミット、無料枠を浪費する実装（不要なリクエストや DB 読み書き）。
