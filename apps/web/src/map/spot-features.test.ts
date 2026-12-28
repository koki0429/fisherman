import { describe, expect, it } from "vitest";
import type { SpotSummary } from "../../shared/api";
import { FISHING_STATUSES } from "../../shared/domain";
import { t } from "../i18n";
import {
  circleColorExpression,
  countDistinctSpots,
  hitBox,
  legendItems,
  PIN_COLORS,
  PIN_HIT_PADDING,
  spotIdFromFeatures,
  toFeatureCollection,
} from "./spot-features";

// UT-FT-120: 地図のピンの判断の処理（詳細設計 features.md §2.1 #42・§6.2）。FR-014・FR-022

function spot(n: number, overrides: Partial<SpotSummary> = {}): SpotSummary {
  return {
    id: `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`,
    name: `釣り場${n}`,
    lat: 10 + n / 100,
    lng: 123 + n / 100,
    fishingStatus: "unknown",
    hidden: false,
    ...overrides,
  };
}

describe("toFeatureCollection", () => {
  it("makes one Point per spot with [lng, lat] and only id and fishingStatus as properties", () => {
    const spots = [
      spot(1, { lat: 10.3157, lng: 123.8854, fishingStatus: "banned", name: "<b>名前</b>" }),
      spot(2, { lat: -9.5, lng: -179.999999, fishingStatus: "allowed", hidden: true }),
    ];

    expect(toFeatureCollection(spots)).toEqual({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [123.8854, 10.3157] },
          properties: { id: spots[0]?.id, fishingStatus: "banned" },
        },
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [-179.999999, -9.5] },
          properties: { id: spots[1]?.id, fishingStatus: "allowed" },
        },
      ],
    });
  });

  it("makes an empty collection for no spots", () => {
    expect(toFeatureCollection([])).toEqual({ type: "FeatureCollection", features: [] });
  });
});

describe("PIN_COLORS", () => {
  it("is red for banned, yellow for conditional, blue for allowed and gray for unknown", () => {
    expect(PIN_COLORS).toEqual({
      banned: "#d32f2f",
      conditional: "#f9a825",
      allowed: "#1565c0",
      unknown: "#757575",
    });
    // FR-022: 「禁止」はほかのどの値とも違う色
    const others = [PIN_COLORS.conditional, PIN_COLORS.allowed, PIN_COLORS.unknown];
    expect(others).not.toContain(PIN_COLORS.banned);
  });
});

describe("legendItems", () => {
  it("lists the 4 values with their color and a label key in the dictionary", () => {
    const items = legendItems();

    expect(items).toEqual([
      { status: "allowed", color: "#1565c0", label: "fishingAllowed" },
      { status: "conditional", color: "#f9a825", label: "fishingConditional" },
      { status: "banned", color: "#d32f2f", label: "fishingBanned" },
      { status: "unknown", color: "#757575", label: "statusUnknown" },
    ]);
    expect(items.map((item) => t(item.label))).toEqual(["釣り可", "条件付き", "禁止", "未確認"]);
  });
});

describe("circleColorExpression", () => {
  it("is a match expression on fishingStatus with the 4 values and gray as the default", () => {
    expect(circleColorExpression()).toEqual([
      "match",
      ["get", "fishingStatus"],
      "allowed",
      "#1565c0",
      "conditional",
      "#f9a825",
      "banned",
      "#d32f2f",
      "unknown",
      "#757575",
      "#757575",
    ]);
  });

  it("has a color for every fishing status (adding a value must add a pin color)", () => {
    const expression = circleColorExpression();
    for (const status of FISHING_STATUSES) {
      const index = expression.indexOf(status);
      expect(index, status).toBeGreaterThan(1);
      expect(expression[index + 1]).toBe(PIN_COLORS[status]);
    }
  });
});

describe("hitBox", () => {
  it("is the square of PIN_HIT_PADDING px around the point", () => {
    expect(PIN_HIT_PADDING).toBe(10);
    expect(hitBox({ x: 100, y: 50.5 })).toEqual([
      [90, 40.5],
      [110, 60.5],
    ]);
  });
});

describe("spotIdFromFeatures", () => {
  it("returns the id of the first (topmost) pin", () => {
    expect(
      spotIdFromFeatures([
        { properties: { id: "spot-a", fishingStatus: "banned" } },
        { properties: { id: "spot-b", fishingStatus: "allowed" } },
      ]),
    ).toBe("spot-a");
  });

  it.each<[string, { properties?: unknown }[]]>([
    ["no pins", []],
    ["no properties", [{}]],
    ["null properties", [{ properties: null }]],
    ["non-object properties", [{ properties: "spot-a" }]],
    ["a numeric id", [{ properties: { id: 1 } }]],
    ["no id", [{ properties: { fishingStatus: "banned" } }]],
  ])("returns null for %s", (_label, features) => {
    expect(spotIdFromFeatures(features)).toBeNull();
  });
});

describe("countDistinctSpots", () => {
  it("returns 0 for no pins", () => {
    expect(countDistinctSpots([])).toBe(0);
  });

  it("counts the same spot returned from two tiles once", () => {
    expect(
      countDistinctSpots([
        { properties: { id: "spot-a", fishingStatus: "banned" } },
        { properties: { id: "spot-a", fishingStatus: "banned" } },
      ]),
    ).toBe(1);
  });

  it("counts different spots separately, and duplicates of each once", () => {
    expect(
      countDistinctSpots([
        { properties: { id: "spot-a", fishingStatus: "banned" } },
        { properties: { id: "spot-b", fishingStatus: "allowed" } },
        { properties: { id: "spot-a", fishingStatus: "banned" } },
        { properties: { id: "spot-c", fishingStatus: "unknown" } },
        { properties: { id: "spot-b", fishingStatus: "allowed" } },
      ]),
    ).toBe(3);
  });

  it("does not count features without a string id", () => {
    expect(
      countDistinctSpots([
        {},
        { properties: null },
        { properties: "spot-a" },
        { properties: { id: 1 } },
        { properties: { fishingStatus: "banned" } },
        { properties: { id: "spot-a" } },
      ]),
    ).toBe(1);
  });
});
