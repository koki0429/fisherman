---
name: phase-requirements
description: 要件定義フェーズの手順・成果物・出口条件。新しいアプリや機能追加の要望を受けたとき、指示者の抽象的な要望を要件（FR/NFR）に落とし込むときに使う。
---

# 要件定義

## 入口条件
指示者から作りたいもの（抽象的でよい）の説明を受けている。

## 手順
1. 指示を「誰が・いつ・何のために・何をする」に言い換え、指示者に確認する。やり取りは `docs/requirements/hearing.md`（`.claude/skills/phase-requirements/templates/hearing.md`）に記録する。
2. 画面や操作の流れを文章または Mermaid で示し、イメージを合わせる。
3. 選択肢があるときは `ask-instructor` スキルで質問する（最大 3 案と推奨案）。
4. 機能要件 `FR-xxx`・非機能要件 `NFR-xxx` を洗い出し、受入基準と優先度（Must/Should/Could/Won't）を付ける。
5. 無料枠で実現できるかを確認する。新しい外部サービスは `service-research` スキルで調べる。
6. 法令を確認する。対象エリアの法令に従う（セブ島の場合は `docs/foundation/research-cebu.md`）。確認する項目: 個人情報の取得、メッセージ機能、気象予報、漁業規制・禁止区域。該当すれば指示者に確認する。
7. 不正利用への対策を要件に含める: 投稿の回数制限、通報、非表示（モデレーション）、Turnstile、画像の荒らし対策。
8. `docs/requirements/requirements.md` を `.claude/skills/phase-requirements/templates/requirements.md` から作成する。
9. `review` スキル（ドキュメント）でレビューし、`phase-gate` スキルで判定する。

## 出口条件（判定者: 指示者）
- 全要件に ID と受入基準がある
- MVP（今回のリリース範囲）が決まっている
- 未解決の質問がない、または後のフェーズで解決すると合意している
- 運用費 0 円の根拠（想定利用量と無料枠）がある
- レビューの Critical / Major が 0 件

## 主なリスク
要件の解釈違い、スコープの膨張、無料枠を超える要件。
