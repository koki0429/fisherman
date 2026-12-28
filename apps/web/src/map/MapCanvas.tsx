import "maplibre-gl/dist/maplibre-gl.css";
import {
  type ErrorEventType,
  type GeoJSONSource,
  type MapMouseEvent,
  type MapTouchEvent,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
// MapLibre の Worker のファイル。maplibre-gl は自分のファイルの隣から Worker を読むが、ビルドでは隣に置かれないので、
// Vite に自分のファイルとして出させてその URL を渡す（同じオリジンの Worker。public/_headers の worker-src 'self'）
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useId, useRef } from "react";
import type { SpotSummary } from "../../shared/api";
import { t } from "../i18n";
import { MAP_INITIAL_VIEW, MAP_STYLE_URL } from "./config";
import { createMapPointer, type LngLat } from "./pointer";
import {
  circleColorExpression,
  countDistinctSpots,
  hitBox,
  SPOT_LAYER_ID,
  SPOT_SOURCE_ID,
  spotIdFromFeatures,
  toFeatureCollection,
} from "./spot-features";

setWorkerUrl(workerUrl);

export interface MapCanvasProps {
  spots: readonly SpotSummary[];
  onSelectSpot: (id: string) => void;
  onPickLocation: (lngLat: LngLat) => void;
  // 地図を作れない（WebGL がない）・スタイルを読めないとき
  onError: () => void;
}

const canvasStyle = { width: "100%", height: "100%" } as const;

// **CX-6（地図描画の薄いラッパー。カバレッジの対象外。詳細設計 features.md §2.1 #44・§7）**。
// MapLibre の地図を作り、GeoJSON の source と円の layer を足し、地図の出来事を pointer.ts に渡すだけ。
// 判断（ピンの色・GeoJSON・押した所の釣り場・長押し）はすべて spot-features.ts・pointer.ts に置き、ここに if を書かない。
// 吹き出し（Popup）は使わない（HTML を差し込む場面を作らない）。代わりの確かめ方は E2E-FT-01〜03・07〜09
export function MapCanvas({ spots, onSelectSpot, onPickLocation, onError }: MapCanvasProps) {
  // 地図を入れる要素の id（MapLibre は id で要素を探す。見つからなければ作成で例外を投げ、onError になる）
  const containerId = useId();
  // 最新の値を、地図の出来事の中から読む（地図は 1 回だけ作る）
  const latest = useRef({ spots, onSelectSpot, onPickLocation, onError });
  // 地図の釣り場を入れ替える関数（source を足すまでは何もしない）
  const updateSpots = useRef<(next: readonly SpotSummary[]) => void>(() => undefined);

  useEffect(() => {
    latest.current = { spots, onSelectSpot, onPickLocation, onError };
  });

  useEffect(() => {
    updateSpots.current(spots);
  }, [spots]);

  useEffect(() => {
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerId,
        style: MAP_STYLE_URL,
        center: [...MAP_INITIAL_VIEW.center],
        zoom: MAP_INITIAL_VIEW.zoom,
        // 出典は畳まずに右下に出す（FR-014・CX-6 の承認の条件。E2E-FT-07）
        attributionControl: { compact: false },
        // 地図を回さない（方位のボタンを出さないので、戻せなくならないように）
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        locale: {
          "Map.Title": t("mapTitle"),
          "NavigationControl.ZoomIn": t("mapZoomIn"),
          "NavigationControl.ZoomOut": t("mapZoomOut"),
        },
      });
    } catch (error) {
      // WebGL がないなど、地図を作れない。原因を調べられるように、決まった文と例外をブラウザの console に出す
      // （worker/app.ts と同じ書き方。画面には出さない）
      console.error("map create failed", error);
      latest.current.onError();
      return;
    }
    map.touchZoomRotate.disableRotation();
    // 拡大・縮小のボタン（指を 2 本使えない人のため。方位のボタンなし）
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    // スタイルを読む前のエラー（スタイルを読めない）だけを「地図を表示できません」にする。
    // スタイルを読んだあとのタイルなどのエラーでは地図は使えるので、MapLibre に任せる。
    // listener があると MapLibre は自分で console に出さないので、ここで出す
    const failBeforeStyle = (event: ErrorEventType["error"]) => {
      console.error("map style load failed", event.error);
      latest.current.onError();
    };
    map.on("error", failBeforeStyle);
    map.once("styledata", () => {
      map.off("error", failBeforeStyle);
    });

    const pointer = createMapPointer({
      now: () => performance.now(),
      setTimer: (callback, ms) => window.setTimeout(callback, ms),
      clearTimer: (id) => {
        window.clearTimeout(id);
      },
      spotAt: (point) =>
        spotIdFromFeatures(map.queryRenderedFeatures(hitBox(point), { layers: [SPOT_LAYER_ID] })),
      onSelectSpot: (id) => {
        latest.current.onSelectSpot(id);
      },
      onPickLocation: (lngLat) => {
        latest.current.onPickLocation(lngLat);
      },
    });

    const toLngLat = (event: MapMouseEvent | MapTouchEvent): LngLat => {
      // 地図を横に何周も動かしたときも −180〜180 の経度にする
      const wrapped = event.lngLat.wrap();
      return { lat: wrapped.lat, lng: wrapped.lng };
    };

    map.on("load", () => {
      map.addSource(SPOT_SOURCE_ID, {
        type: "geojson",
        data: toFeatureCollection(latest.current.spots),
      });
      map.addLayer({
        id: SPOT_LAYER_ID,
        type: "circle",
        source: SPOT_SOURCE_ID,
        paint: {
          "circle-radius": 8,
          "circle-color": circleColorExpression(),
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ffffff",
        },
      });
      updateSpots.current = (next) => {
        void map.getSource<GeoJSONSource>(SPOT_SOURCE_ID)?.setData(toFeatureCollection(next));
      };
      // 描き終えるたび（idle）に、描かれているピンの数を地図の要素の data-rendered-spots に書く。
      // E2E-FT-01・03 が、ピンが描かれたのを待ってから 1 回だけ押すため（画面の動きには使わない）。
      // タイルの境目の釣り場を 2 件と数えないように、釣り場の ID の重複を除いて数える
      map.on("idle", () => {
        map.getContainer().dataset.renderedSpots = String(
          countDistinctSpots(map.queryRenderedFeatures({ layers: [SPOT_LAYER_ID] })),
        );
      });

      // 押す操作は、ピンの layer を足したあとから受ける
      map.on("touchstart", (event) => {
        pointer.touchStart({
          touches: event.points.length,
          point: event.point,
          lngLat: toLngLat(event),
        });
      });
      map.on("touchmove", (event) => {
        pointer.touchMove({ touches: event.points.length, point: event.point });
      });
      map.on("touchend", () => {
        pointer.touchEnd();
      });
      map.on("touchcancel", () => {
        pointer.touchCancel();
      });
      map.on("click", (event) => {
        pointer.click({ point: event.point, lngLat: toLngLat(event) });
      });
    });

    return () => {
      updateSpots.current = () => undefined;
      pointer.dispose();
      map.remove();
    };
  }, [containerId]);

  return <div id={containerId} style={canvasStyle} />;
}
