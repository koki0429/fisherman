import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { SpotSummary } from "../../shared/api";
import { roundCoordinate } from "../../shared/validation/spot";
import { fetchSpots } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t } from "../i18n";
import { fishingStatusLabel } from "../i18n/labels";
import { MapCanvas } from "../map/MapCanvas";
import { MAP_LICENSE_PATH } from "../map/config";
import type { LngLat } from "../map/pointer";
import { legendItems } from "../map/spot-features";

type SpotsState =
  { status: "loading" } | { status: "ready"; spots: SpotSummary[] } | { status: "error" };

// 地図の高さ（画面の 60% ほど。§4.7.2）
const mapStyle = { height: "60vh", minHeight: "240px" } as const;
// 凡例の色の丸
const swatchStyle = {
  display: "inline-block",
  width: "0.8em",
  height: "0.8em",
  borderRadius: "50%",
  marginRight: "0.4em",
  border: "1px solid #ffffff",
} as const;
// 釣り場の名前（利用者の入力）がスマホの幅からはみ出さないように
const listStyle = { overflowWrap: "anywhere" } as const;

// 凡例（4 色の丸と文字。FR-022: 色だけに頼らず文字でも示す）
function Legend() {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId}>{t("mapLegend")}</h2>
      <ul>
        {legendItems().map((item) => (
          <li key={item.status}>
            <span aria-hidden="true" style={{ ...swatchStyle, backgroundColor: item.color }} />
            {t(item.label)}
          </li>
        ))}
      </ul>
    </section>
  );
}

// 釣り場の一覧（名前の順。地図が使えない人・読めないときのため。§4.7.2）
function SpotList({ spots }: { spots: readonly SpotSummary[] }) {
  const titleId = useId();
  const sorted = [...spots].sort((a, b) => a.name.localeCompare(b.name, "ja"));
  return (
    <section aria-labelledby={titleId} style={listStyle}>
      <h2 id={titleId}>{t("spotListTitle")}</h2>
      {sorted.length === 0 ? (
        <p>{t("spotListEmpty")}</p>
      ) : (
        <ul>
          {sorted.map((spot) => (
            <li key={spot.id}>
              <Link to={`/spots/${spot.id}`}>{spot.name}</Link>
              {" ("}
              {t(fishingStatusLabel[spot.fishingStatus])}
              {")"}
              {spot.hidden && (
                <>
                  {" "}
                  <span>{t("hiddenBadge")}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// 場所を選んだときの確認の表示（緯度・経度は 6 桁に丸めた値。§3.1）
function PickConfirm({ position, onCancel }: { position: LngLat; onCancel: () => void }) {
  const navigate = useNavigate();
  const titleId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // 地図の下に出るので、確認のボタンにフォーカスを移して見える所まで動かす
    confirmRef.current?.focus();
  }, [position]);

  const confirm = () => {
    const query = new URLSearchParams({ lat: String(position.lat), lng: String(position.lng) });
    void navigate(`/spots/new?${query.toString()}`);
  };

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId}>{t("mapPickTitle")}</h2>
      <p>
        {t("spotLatLabel")}
        {": "}
        {position.lat}
        {" / "}
        {t("spotLngLabel")}
        {": "}
        {position.lng}
      </p>
      <button type="button" ref={confirmRef} onClick={confirm}>
        {t("mapPickConfirm")}
      </button>{" "}
      <button type="button" onClick={onCancel}>
        {t("cancel")}
      </button>
    </section>
  );
}

// SCR-05 地図（詳細設計 features.md §2.1 #45・§3.1・§4.7.2。FR-014・FR-020・FR-022）。
// App.tsx が lazy で読む（maplibre-gl を、地図を開いたときに初めて読み込む。NFR-001）
export default function MapPage() {
  const { handleApiError } = useAuth();
  const navigate = useNavigate();
  const [spots, setSpots] = useState<SpotsState>({ status: "loading" });
  const [mapFailed, setMapFailed] = useState(false);
  const [picked, setPicked] = useState<LngLat | null>(null);

  useEffect(() => {
    // アンマウント後に結果が届いても、React は状態の更新を無視するだけなので後始末は不要
    fetchSpots().then(
      (response) => {
        setSpots({ status: "ready", spots: response.spots });
      },
      (error: unknown) => {
        try {
          // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
          handleApiError(error);
        } catch {
          setSpots({ status: "error" });
        }
      },
    );
  }, [handleApiError]);

  const selectSpot = (id: string) => {
    void navigate(`/spots/${id}`);
  };
  const pickLocation = (lngLat: LngLat) => {
    setPicked({ lat: roundCoordinate(lngLat.lat), lng: roundCoordinate(lngLat.lng) });
  };
  const failMap = () => {
    setMapFailed(true);
  };

  return (
    <>
      <h1>{t("mapTitle")}</h1>
      <p>{t("mapHelp")}</p>
      {spots.status === "loading" && <p role="status">{t("loading")}</p>}
      {spots.status === "error" && <p role="alert">{t("errorUnknown")}</p>}
      {spots.status === "ready" && (
        <>
          {mapFailed ? (
            <p role="alert">{t("mapUnavailable")}</p>
          ) : (
            <div style={mapStyle}>
              <MapCanvas
                spots={spots.spots}
                onSelectSpot={selectSpot}
                onPickLocation={pickLocation}
                onError={failMap}
              />
            </div>
          )}
          <p>
            <a href={MAP_LICENSE_PATH}>{t("mapLicense")}</a>
          </p>
          {picked && (
            <PickConfirm
              position={picked}
              onCancel={() => {
                setPicked(null);
              }}
            />
          )}
          <Legend />
          <SpotList spots={spots.spots} />
        </>
      )}
    </>
  );
}
