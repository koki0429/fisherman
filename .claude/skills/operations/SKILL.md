---
name: operations
description: リリース後の運用・保守（障害対応、月 1 回の定期点検、バックアップ）の手順。障害報告を受けたとき、無料枠の 70% 超過の Issue が起票されたとき、月次の点検を行うときに使う。
---

# 運用・保守

## 障害対応
1. 利用者や監視からの報告を GitHub Issues に起票し、重要度（Critical / Major / Minor）を付ける。
2. Critical の場合はすぐ指示者に連絡し、影響の範囲と一時的な対処（機能の停止など）の承認を得る。
3. 修正は `phase-implement` → `phase-integration-test`（範囲を絞る）→ `phase-release` の順に行う。手順を短縮する場合は指示者の承認を得る。

## 無料枠 70% 超過の Issue への対応
原因となっている機能と使用量の推移を調べ、制限・キャッシュ・設計の見直しのいずれで対処するかを `ask-instructor` スキルで指示者に提案する。

## 月 1 回の定期点検
- [ ] 無料枠の使用量（Workers・D1・R2）
- [ ] 外部サービス（Cloudflare・OpenFreeMap・MET Norway・GitHub）の料金・規約の変更 → `service-research` スキルを使う
- [ ] 依存パッケージの脆弱性（Dependabot）
- [ ] D1 をエクスポートしてバックアップする（Time Travel は 7 日分しかないため）
- [ ] `docs/project/risk-register.md` を見直し、最終見直し日を更新する
- [ ] 点検の結果を `docs/project/status.md` に記録する
