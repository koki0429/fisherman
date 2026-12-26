---
name: phase-basic-design
description: 基本設計フェーズの手順・成果物・出口条件。承認済みの要件から、システム構成・画面・API・データモデル・技術の確定（ADR）・無料枠の見積りを設計するときに使う。
---

# 基本設計

## 入口条件
`docs/requirements/requirements.md` が指示者に承認されている。

## 手順
1. `docs/design/basic-design.md` を `.claude/skills/phase-basic-design/templates/basic-design.md` から作成する。
   - システム構成、画面一覧と画面遷移、API 一覧、ER 図、認証と権限
   - 非機能の方式（性能・セキュリティ・可用性・バックアップ・ログ）
2. 技術の選択は `docs/decisions/ADR-xxxx-<題>.md`（`.claude/skills/phase-basic-design/templates/adr.md`）に記録する。初回は `docs/foundation/tech-stack.md` の案を ADR として確定する。
3. 無料枠の使用量を見積もる（Workers のリクエスト数/日、D1 の読み書き行数/日・容量、R2 の容量）。ボトルネックは D1 の書き込み（10 万行/日）と 1 DB 500MB。
4. カバレッジの対象外とするファイルの種別を一覧にする（候補: 設定ファイル、型定義だけのファイル、自動生成コード、マイグレーション、地図描画の薄いラッパー）。この一覧も指示者の承認対象に含める。
5. トレーサビリティ表（要件 → 画面/API/テーブル）を作る。
6. `review` スキル（ドキュメント。セキュリティの観点を必須にする）でレビューし、`phase-gate` スキルで判定する。

## 出口条件（判定者: 指示者）
- 全 FR/NFR が設計要素に対応付けられている
- 無料枠の見積りが上限の 70% 未満
- セキュリティ設計のレビューが済んでいる
- カバレッジの対象外とする一覧が承認されている
- レビューの Critical / Major が 0 件
