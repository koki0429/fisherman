---
name: phase-integration-test
description: 結合テスト・E2E テストの手順と出口条件。イテレーションの全機能の実装が済んだ後、API 結合・画面から DB までの E2E・簡易な非機能テストを行うときに使う。
---

# 結合テスト

## 入口条件
今回のイテレーションの全機能が `phase-implement` の完了条件を満たしている。

## 手順
1. `docs/test/it-spec.md` を `.claude/skills/phase-integration-test/templates/it-spec.md` から作成する。要件の受入基準ごとにテストケース（`IT-xxx`）を作る。
2. 種別: API 結合（Hono のルート〜D1）、E2E（Playwright）、簡易な非機能テスト（応答時間、認可漏れ、入力値の攻撃パターン）。
3. ローカル（Docker）で実行した後、ステージングで実行する。本番との環境差異はステージングで検出する。
4. `docs/test/it-report.md` を `.claude/skills/phase-implement/templates/test-report.md` から作成する。スクリーンショットなどの証拠は CI の成果物に残し、リリース時のものは `docs/release/evidence/<version>/` に保存する。
5. 不具合は GitHub Issues に `bug` ラベルと重要度を付けて起票する。修正は `phase-implement` に戻して行い、再発防止のテストを加える。
6. `phase-gate` スキルで判定する。

## 出口条件（判定者: 指示者）
- 全ケースが合格している。不具合は Critical / Major が 0 件（Minor のみ、合意のうえで持ち越せる）
- 要件の受入基準がすべてテストで確認されている
