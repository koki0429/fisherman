import { en, ja, type MessageKey, type Messages } from "./messages";

export const locales = ["en", "ja"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

const dictionaries: Record<Locale, Messages> = { en, ja };

export const localeNames: Record<Locale, string> = {
  en: "English",
  ja: "日本語",
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

// ブラウザの言語設定（例: ["ja-JP", "en-US"]）から、対応している最初の言語を選ぶ。
export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().replace(/-.*$/, "");
    if (isLocale(base)) {
      return base;
    }
  }
  return defaultLocale;
}

export function translate(locale: Locale, key: MessageKey): string {
  return dictionaries[locale][key];
}

export type { MessageKey };
