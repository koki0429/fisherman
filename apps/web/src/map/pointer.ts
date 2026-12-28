import type { ScreenPoint } from "./spot-features";

// 地図の長押しとクリックの判定（詳細設計 features.md §2.1 #43・§3.1）。純粋な状態の機械で、時計とタイマーは引数で受ける。
// - タッチ: 1 本指で 500ms 押し続け、動きが 10px 以内 → 場所を選んだ。短いタップでピンの上 → 釣り場を選んだ
//   （何もない所の短いタップ・2 本指・動いた指は何もしない。地図の移動・拡大のため）
// - マウス: クリック → ピンの上なら釣り場、何もない所なら場所（ドラッグは MapLibre がクリックにしない）
// - タッチのあとにブラウザが出すクリック（800ms 以内）は無視する（同じ操作を 2 回数えない）

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_TOLERANCE_PX = 10;
export const TOUCH_CLICK_GUARD_MS = 800;

export interface LngLat {
  lat: number;
  lng: number;
}

export interface MapPointerOptions<TimerId> {
  now: () => number;
  setTimer: (callback: () => void, ms: number) => TimerId;
  clearTimer: (id: TimerId) => void;
  // 画面の点にあるピンの釣り場の ID（なければ null）
  spotAt: (point: ScreenPoint) => string | null;
  onSelectSpot: (id: string) => void;
  onPickLocation: (lngLat: LngLat) => void;
}

export interface TouchStartInput {
  // 画面に触れている指の数
  touches: number;
  point: ScreenPoint;
  lngLat: LngLat;
}

export interface TouchMoveInput {
  touches: number;
  point: ScreenPoint;
}

export interface ClickInput {
  point: ScreenPoint;
  lngLat: LngLat;
}

export interface MapPointer {
  touchStart: (input: TouchStartInput) => void;
  touchMove: (input: TouchMoveInput) => void;
  touchEnd: () => void;
  // 指の操作がブラウザに取り消された（長押しにもタップにもしない）
  touchCancel: () => void;
  click: (input: ClickInput) => void;
  dispose: () => void;
}

interface Press<TimerId> {
  start: ScreenPoint;
  lngLat: LngLat;
  timer: TimerId;
  fired: boolean;
}

export function createMapPointer<TimerId>(options: MapPointerOptions<TimerId>): MapPointer {
  let press: Press<TimerId> | null = null;
  let lastTouchAt = Number.NEGATIVE_INFINITY;

  // 押している指の判定をやめる（タイマーも止める）
  const cancel = () => {
    if (press) {
      options.clearTimer(press.timer);
      press = null;
    }
  };

  return {
    touchStart({ touches, point, lngLat }) {
      lastTouchAt = options.now();
      cancel();
      if (touches !== 1) {
        // 2 本指（拡大・縮小）は長押しにしない
        return;
      }
      const current: Press<TimerId> = {
        start: point,
        lngLat,
        fired: false,
        timer: options.setTimer(() => {
          current.fired = true;
          options.onPickLocation(current.lngLat);
        }, LONG_PRESS_MS),
      };
      press = current;
    },
    touchMove({ touches, point }) {
      lastTouchAt = options.now();
      if (!press) {
        return;
      }
      const moved = Math.hypot(point.x - press.start.x, point.y - press.start.y);
      if (touches !== 1 || moved > LONG_PRESS_TOLERANCE_PX) {
        cancel();
      }
    },
    touchEnd() {
      lastTouchAt = options.now();
      if (!press) {
        return;
      }
      const ended = press;
      cancel();
      if (ended.fired) {
        // 長押しで場所を選んだあと。指を離してもタップにしない
        return;
      }
      const spotId = options.spotAt(ended.start);
      if (spotId !== null) {
        options.onSelectSpot(spotId);
      }
    },
    touchCancel() {
      lastTouchAt = options.now();
      cancel();
    },
    click({ point, lngLat }) {
      if (options.now() - lastTouchAt <= TOUCH_CLICK_GUARD_MS) {
        return;
      }
      const spotId = options.spotAt(point);
      if (spotId === null) {
        options.onPickLocation(lngLat);
      } else {
        options.onSelectSpot(spotId);
      }
    },
    dispose() {
      cancel();
    },
  };
}
