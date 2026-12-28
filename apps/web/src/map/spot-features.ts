import type { SpotSummary } from "../../shared/api";
import { FISHING_STATUSES, type FishingStatus } from "../../shared/domain";
import type { MessageKey } from "../i18n";
import { fishingStatusLabel } from "../i18n/labels";

// 地図のピンの判断の処理（詳細設計 features.md §2.1 #42・ADR-0004）。MapLibre に頼らない純粋な関数だけを置き、
// MapCanvas.tsx（CX-6。カバレッジの対象外）はこれを呼ぶだけにする

// 釣り場のピンの source と layer の ID（MapCanvas.tsx で使う）
export const SPOT_SOURCE_ID = "spots";
export const SPOT_LAYER_ID = "spot-pins";

// ピンの色（FR-022: 「禁止」の釣り場をピンの色で区別する。禁止 = 赤・条件付き = 黄・釣り可 = 青・未確認 = 灰）
export const PIN_COLORS: Readonly<Record<FishingStatus, string>> = {
  allowed: "#1565c0",
  conditional: "#f9a825",
  banned: "#d32f2f",
  unknown: "#757575",
};

// ピンの properties（地図の中で使うものだけ。名前などの利用者の入力は地図に渡さない）
export interface SpotPinProperties {
  id: string;
  fishingStatus: FishingStatus;
}

// GeoJSON の FeatureCollection（MapLibre の geojson の source にそのまま渡せる形）
export interface SpotFeatureCollection {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    // GeoJSON の決まりで [経度, 緯度] の順
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: SpotPinProperties;
  }[];
}

export function toFeatureCollection(spots: readonly SpotSummary[]): SpotFeatureCollection {
  return {
    type: "FeatureCollection",
    features: spots.map((spot) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [spot.lng, spot.lat] },
      properties: { id: spot.id, fishingStatus: spot.fishingStatus },
    })),
  };
}

// 凡例の 1 行（色と文言の鍵）。順番は値の一覧（shared/domain.ts）のとおり
export interface LegendItem {
  status: FishingStatus;
  color: string;
  label: MessageKey;
}

export function legendItems(): LegendItem[] {
  return FISHING_STATUSES.map((status) => ({
    status,
    color: PIN_COLORS[status],
    label: fishingStatusLabel[status],
  }));
}

// ピンの色の MapLibre の式: ["match", ["get", "fishingStatus"], 値, 色, …, 既定の色]。
// 既定の色は「未確認」と同じ灰（知らない値が来ても、色の付いた値と取り違えない）
export type CircleColorExpression = [
  "match",
  ["get", "fishingStatus"],
  "allowed",
  string,
  "conditional",
  string,
  "banned",
  string,
  "unknown",
  string,
  string,
];

export function circleColorExpression(): CircleColorExpression {
  return [
    "match",
    ["get", "fishingStatus"],
    "allowed",
    PIN_COLORS.allowed,
    "conditional",
    PIN_COLORS.conditional,
    "banned",
    PIN_COLORS.banned,
    "unknown",
    PIN_COLORS.unknown,
    PIN_COLORS.unknown,
  ];
}

// 押した所の周りの何 px までをピンの上とみなすか（指でもピンを押せるように。ピンの半径 8px より少し広い）
export const PIN_HIT_PADDING = 10;

export interface ScreenPoint {
  x: number;
  y: number;
}

// 押した点の周りの四角（MapLibre の queryRenderedFeatures に渡す [左上, 右下]）
export function hitBox(point: ScreenPoint): [[number, number], [number, number]] {
  return [
    [point.x - PIN_HIT_PADDING, point.y - PIN_HIT_PADDING],
    [point.x + PIN_HIT_PADDING, point.y + PIN_HIT_PADDING],
  ];
}

// 描かれたピン 1 つ（queryRenderedFeatures の結果の 1 件）の釣り場の ID。properties がない・id が文字でないときは null
function spotIdOf(feature: { properties?: unknown } | undefined): string | null {
  const properties: unknown = feature?.properties;
  if (typeof properties !== "object" || properties === null) {
    return null;
  }
  const id: unknown = (properties as Record<string, unknown>).id;
  return typeof id === "string" ? id : null;
}

// 押した場所にあるピン（queryRenderedFeatures の結果。上に描かれたものが先）から、釣り場の ID を決める。
// ピンがない・id が文字でないときは null。
// 同じ釣り場がタイルの境目で 2 件返っても、先頭の 1 件の ID を使うので結果は同じ
export function spotIdFromFeatures(features: readonly { properties?: unknown }[]): string | null {
  return spotIdOf(features[0]);
}

// 描かれているピン（queryRenderedFeatures の結果）の釣り場の数。properties.id の重複を除いて数える
// （MapLibre はタイルの中でしか重複を除かず、タイルの境目にある釣り場は 2 件返りうるため）。
// id が文字でないものは釣り場のピンではないので数えない
export function countDistinctSpots(features: readonly { properties?: unknown }[]): number {
  const ids = new Set<string>();
  for (const feature of features) {
    const id = spotIdOf(feature);
    if (id !== null) {
      ids.add(id);
    }
  }
  return ids.size;
}
