import { useEffect, useState } from "react";
import { fetchHealth } from "./api";
import { detectLocale, localeNames, locales, translate, type Locale } from "./i18n";

type HealthState = "loading" | "ok" | "error";

const healthMessageKey = {
  loading: "healthLoading",
  ok: "healthOk",
  error: "healthError",
} as const;

export function App() {
  const [locale, setLocale] = useState<Locale>(() => detectLocale(navigator.languages));
  const [health, setHealth] = useState<HealthState>("loading");

  useEffect(() => {
    // アンマウント後に結果が届いても、React は状態の更新を無視するだけなので後始末は不要
    fetchHealth()
      .then(() => {
        setHealth("ok");
      })
      .catch(() => {
        setHealth("error");
      });
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <main>
      <h1>{t("appTitle")}</h1>
      <p>{t("tagline")}</p>
      <p>
        {t("healthLabel")}:{" "}
        <output data-testid="health-status" data-state={health}>
          {t(healthMessageKey[health])}
        </output>
      </p>
      <label>
        {t("languageLabel")}{" "}
        <select
          value={locale}
          onChange={(event) => {
            // 選択肢は locales から作るため、値は必ず Locale になる
            setLocale(event.target.value as Locale);
          }}
        >
          {locales.map((code) => (
            <option key={code} value={code}>
              {localeNames[code]}
            </option>
          ))}
        </select>
      </label>
    </main>
  );
}
