import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "../api";
import { HomePage } from "./HomePage";

// UT-AU-120: 前の App.test.tsx の「API の状態」の UT を移した（詳細設計 auth.md §6.2）
vi.mock("../api", () => ({ fetchHealth: vi.fn() }));

const mockedFetchHealth = vi.mocked(fetchHealth);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  mockedFetchHealth.mockReset();
});

describe("HomePage", () => {
  it("shows the loading state, then 正常 when the API is healthy", async () => {
    const health = deferred<{ status: "ok" }>();
    mockedFetchHealth.mockReturnValue(health.promise);

    render(<HomePage />);

    expect(screen.getByRole("heading", { name: "fisherman" })).toBeInTheDocument();
    const status = screen.getByTestId("health-status");
    expect(status).toHaveTextContent("確認中…");
    expect(status).toHaveAttribute("data-state", "loading");

    await act(async () => {
      health.resolve({ status: "ok" });
      await health.promise;
    });

    expect(status).toHaveTextContent("正常");
    expect(status).toHaveAttribute("data-state", "ok");
    expect(mockedFetchHealth).toHaveBeenCalledTimes(1);
  });

  it("shows an error when the API call fails", async () => {
    mockedFetchHealth.mockRejectedValue(new Error("HTTP 503"));

    render(<HomePage />);

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveAttribute("data-state", "error");
    });
    expect(screen.getByTestId("health-status")).toHaveTextContent("利用できません");
  });

  it("shows the screen in Japanese without a language selector, even for an English browser", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
    mockedFetchHealth.mockResolvedValue({ status: "ok" });

    render(<HomePage />);

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent("正常");
    });
    expect(screen.getByText("API の状態", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/近くの釣りスポット/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
