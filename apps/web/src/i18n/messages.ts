// 画面に表示する文言の辞書（FR-043）。画面は日本語だけ（Q-019）。
// 言語を足すときは、`Messages` 型の辞書をここに足し、index.ts の locales と dictionaries に登録する（型で漏れを検出する）。
export const ja = {
  appTitle: "fisherman",
  tagline: "近くの釣りスポットと釣果を、タイムラインと地図で。",
  healthLabel: "API の状態",
  healthLoading: "確認中…",
  healthOk: "正常",
  healthError: "利用できません",
} as const;

export type MessageKey = keyof typeof ja;
export type Messages = Record<MessageKey, string>;
