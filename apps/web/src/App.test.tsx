import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { fetchHealth } from "./api";

vi.mock("./api", () => ({ fetchHealth: vi.fn() }));

const mockedFetchHealth = vi.mocked(fetchHealth);

function setBrowserLanguages(languages: string[]) {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  setBrowserLanguages(["en-US"]);
});

afterEach(() => {
  mockedFetchHealth.mockReset();
});

describe("App", () => {
  it("shows the loading state, then OK when the API is healthy", async () => {
    const health = deferred<{ status: "ok" }>();
    mockedFetchHealth.mockReturnValue(health.promise);

    render(<App />);

    expect(screen.getByRole("heading", { name: "fisherman" })).toBeInTheDocument();
    const status = screen.getByTestId("health-status");
    expect(status).toHaveTextContent("Checking…");
    expect(status).toHaveAttribute("data-state", "loading");

    await act(async () => {
      health.resolve({ status: "ok" });
      await health.promise;
    });

    expect(status).toHaveTextContent("OK");
    expect(status).toHaveAttribute("data-state", "ok");
    expect(mockedFetchHealth).toHaveBeenCalledTimes(1);
  });

  it("shows an error when the API call fails", async () => {
    mockedFetchHealth.mockRejectedValue(new Error("HTTP 503"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveAttribute("data-state", "error");
    });
    expect(screen.getByTestId("health-status")).toHaveTextContent("Unavailable");
  });

  it("starts in Japanese when the browser prefers Japanese", async () => {
    setBrowserLanguages(["ja-JP", "en-US"]);
    mockedFetchHealth.mockResolvedValue({ status: "ok" });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent("正常");
    });
    expect(screen.getByText("API の状態", { exact: false })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ja");
    expect(screen.getByRole("combobox", { name: "言語" })).toHaveValue("ja");
  });

  it("switches the language from the selector", async () => {
    const user = userEvent.setup();
    mockedFetchHealth.mockResolvedValue({ status: "ok" });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("health-status")).toHaveTextContent("OK");
    });

    await user.selectOptions(screen.getByRole("combobox", { name: "Language" }), "ja");

    expect(screen.getByTestId("health-status")).toHaveTextContent("正常");
    expect(screen.getByText(/近くの釣りスポット/)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ja");
  });
});
