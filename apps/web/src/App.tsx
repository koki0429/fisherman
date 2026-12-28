import { useEffect, useState } from "react";
import { fetchHealth } from "./api";
import { t } from "./i18n";

type HealthState = "loading" | "ok" | "error";

const healthMessageKey = {
  loading: "healthLoading",
  ok: "healthOk",
  error: "healthError",
} as const;

export function App() {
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
    </main>
  );
}
