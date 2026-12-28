import { ja, type MessageKey, type Messages } from "./messages";

// 画面は日本語だけ（Q-019）。言語の切り替えはない。言語を足せるように、辞書の作りは残す（FR-043）。
export const locales = ["ja"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ja";

const dictionaries: Record<Locale, Messages> = { ja };

export function translate(locale: Locale, key: MessageKey): string {
  return dictionaries[locale][key];
}

// 画面の言語（defaultLocale）の文言を返す。
export function t(key: MessageKey): string {
  return translate(defaultLocale, key);
}

export type { MessageKey };
