import { afterEach, describe, expect, it } from "vitest";
import { assignLocation } from "./navigation";

afterEach(() => {
  window.location.hash = "";
});

describe("assignLocation", () => {
  it("moves the browser with location.assign", () => {
    // jsdom はほかのページへの移動をしないので、同じページの中の移動（# だけの URL）で確かめる
    assignLocation("#signed-in");

    expect(window.location.hash).toBe("#signed-in");
  });
});
