import { ja, type MessageKey, type Messages } from "./messages";

// 画面は日本語だけ（Q-019）。言語の切り替えはない。言語を足せるように、辞書の作りは残す（FR-043）。
export const locales = ["ja"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ja";

const dictionaries: Record<Locale, Messages> = { ja };

export function translate(locale: Locale, key: MessageKey): string {
  return dictionaries[locale][key];
}

// 文言の中の {名前}（英数字と _）
const PLACEHOLDER = /\{(\w+)\}/gu;

// 文言に置き換える値（詳細設計 features.md §2.1 #30。例: t("fieldTooLong", { max: 50 })）
export type MessageParams = Readonly<Record<string, string | number>>;

// 画面の言語（defaultLocale）の文言を返す。params があれば、文言の {名前} を params の値に置き換える。
// params にない名前の {名前} は、そのまま残す
export function t(key: MessageKey, params?: MessageParams): string {
  const message = translate(defaultLocale, key);
  if (params === undefined) {
    return message;
  }
  return message.replace(PLACEHOLDER, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  );
}

export type { MessageKey };
