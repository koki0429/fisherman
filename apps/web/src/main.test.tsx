import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ fetchHealth: vi.fn().mockResolvedValue({ status: "ok" }) }));

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("main entry", () => {
  it("mounts the app into #root", async () => {
    document.body.innerHTML = '<div id="root"></div>';

    await import("./main");

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent("OK");
    });
    expect(document.getElementById("root")).toContainElement(screen.getByRole("heading"));
  });

  it("fails loudly when #root is missing", async () => {
    await expect(import("./main")).rejects.toThrow("Root element #root was not found");
  });
});
