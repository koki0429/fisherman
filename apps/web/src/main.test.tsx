import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// UT-AU-124 の main.tsx の分（詳細設計 auth.md §2.1 #31）。/ は門番の下なので、ログインなし（401）なら SCR-01 になる
vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return {
    ...actual,
    fetchMe: vi.fn(() => Promise.reject(new actual.ApiError(401, "unauthorized"))),
  };
});

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  document.body.replaceChildren();
  window.history.replaceState(null, "", "/");
});

describe("main entry", () => {
  it("mounts the app under BrowserRouter into #root", async () => {
    const root = document.createElement("div");
    root.id = "root";
    document.body.replaceChildren(root);

    await import("./main");

    const button = await screen.findByRole("button", { name: "Google でログイン" });
    expect(document.getElementById("root")).toContainElement(button);
    // BrowserRouter の下なので、ブラウザの URL も /login に移る
    expect(window.location.pathname).toBe("/login");
  });

  it("fails loudly when #root is missing", async () => {
    await expect(import("./main")).rejects.toThrow("Root element #root was not found");
  });
});
