// 画面に表示する文言の辞書。キーを追加するときは en と ja の両方に書く（型で漏れを検出する）。
export const en = {
  appTitle: "fisherman",
  tagline: "Fishing spots and catches near you, on a timeline and a map.",
  healthLabel: "API status",
  healthLoading: "Checking…",
  healthOk: "OK",
  healthError: "Unavailable",
  languageLabel: "Language",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

export const ja: Messages = {
  appTitle: "fisherman",
  tagline: "近くの釣りスポットと釣果を、タイムラインと地図で。",
  healthLabel: "API の状態",
  healthLoading: "確認中…",
  healthOk: "正常",
  healthError: "利用できません",
  languageLabel: "言語",
};
