import { useEffect, useState } from "react";
import { fetchHealth } from "../api";
import { t } from "../i18n";

type HealthState = "loading" | "ok" | "error";

const healthMessageKey = {
  loading: "healthLoading",
  ok: "healthOk",
  error: "healthError",
} as const;

// SCR-04 の仮の画面（詳細設計 auth.md §2.1 #28。FR-013 の PR で置き換える）。
// 前の App.tsx の「API の状態」の表示を移した。ログインして同意した人だけが開ける（門番は App.tsx）
export function HomePage() {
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
    <>
      <h1>{t("appTitle")}</h1>
      <p>{t("tagline")}</p>
      <p>
        {t("healthLabel")}:{" "}
        <output data-testid="health-status" data-state={health}>
          {t(healthMessageKey[health])}
        </output>
      </p>
    </>
  );
}
