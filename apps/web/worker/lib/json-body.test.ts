import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { isPlainObject, readJsonObject } from "./json-body";

// UT-FT-004（詳細設計 features.md §2.1 #8）
describe("UT-FT-004: readJsonObject", () => {
  // 読んだ結果をそのまま返す小さなアプリ
  const probe = new Hono();
  probe.post("/", async (c) => c.json({ value: await readJsonObject(c) }));

  function post(body: string) {
    return probe.request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  }

  it("JSON のオブジェクトは、そのオブジェクトを返す", async () => {
    const response = await post('{"name":"桟橋","lat":10.3}');

    expect(await response.json()).toEqual({ value: { name: "桟橋", lat: 10.3 } });
  });

  it("空のオブジェクトも、そのまま返す", async () => {
    const response = await post("{}");

    expect(await response.json()).toEqual({ value: {} });
  });

  it.each([
    ["読めない JSON", "{name:"],
    ["空の本文", ""],
    ["配列", "[1,2]"],
    ["null", "null"],
    ["数値", "1"],
    ["文字列", '"text"'],
    ["真偽値", "true"],
  ])("%s は null", async (_label, body) => {
    const response = await post(body);

    expect(await response.json()).toEqual({ value: null });
  });
});

describe("UT-FT-004: isPlainObject", () => {
  it.each([
    [{}, true],
    [{ a: 1 }, true],
    [[], false],
    [null, false],
    [undefined, false],
    [1, false],
    ["{}", false],
  ])("%j → %s", (value, expected) => {
    expect(isPlainObject(value)).toBe(expected);
  });
});
