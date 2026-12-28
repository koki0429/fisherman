import { act, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { AuthProvider, useAuth, type AuthContextValue } from "./AuthProvider";

// UT-AU-125（状態の分かれ方と clear()）・UT-AU-108（handleApiError）。詳細設計 auth.md §6.2

let auth: AuthContextValue;

// useAuth() の値を取り出し、状態と今のパスを画面に出す部品
function Probe() {
  const value = useAuth();
  const location = useLocation();
  // 描画のあとに取り出す（描画の中で外の変数を書き換えない）
  useEffect(() => {
    auth = value;
  });
  return (
    <>
      <output data-testid="state">{JSON.stringify(value.state)}</output>
      <output data-testid="path">{location.pathname}</output>
    </>
  );
}

function renderProvider() {
  render(
    <MemoryRouter initialEntries={["/somewhere"]}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function stateOf() {
  return JSON.parse(screen.getByTestId("state").textContent) as unknown;
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function stubFetch(...responses: (Response | Promise<Response> | Error)[]) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const response of responses) {
    if (response instanceof Error) {
      fetchFn.mockRejectedValueOnce(response);
    } else {
      fetchFn.mockReturnValueOnce(Promise.resolve(response));
    }
  }
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AuthProvider", () => {
  it("does not read /api/me by itself and starts as unknown", () => {
    const fetchFn = stubFetch();

    renderProvider();

    expect(stateOf()).toEqual({ status: "unknown" });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("shows loading while refresh() reads /api/me", async () => {
    const response = deferred<Response>();
    const fetchFn = stubFetch(response.promise);
    renderProvider();

    let refreshing!: Promise<void>;
    act(() => {
      refreshing = auth.refresh();
    });

    expect(stateOf()).toEqual({ status: "loading" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toBe("/api/me");

    await act(async () => {
      response.resolve(Response.json(memberMe));
      await refreshing;
    });
    expect(stateOf()).toEqual({ status: "member", me: memberMe });
  });

  it.each([
    [
      "200 before onboarding",
      Response.json(onboardingMe),
      { status: "onboarding", me: onboardingMe },
    ],
    ["200 after onboarding", Response.json(memberMe), { status: "member", me: memberMe }],
    [
      "401",
      Response.json({ status: "error", code: "unauthorized" }, { status: 401 }),
      { status: "signedOut" },
    ],
    [
      "500",
      Response.json({ status: "error", code: "internal" }, { status: 500 }),
      { status: "unavailable" },
    ],
    ["a network failure", new TypeError("Failed to fetch"), { status: "unavailable" }],
  ])("maps %s to the state", async (_name, response, expected) => {
    stubFetch(response);
    renderProvider();

    await act(() => auth.refresh());

    expect(stateOf()).toEqual(expected);
  });

  it("clear() drops the member and its data", async () => {
    stubFetch(Response.json(memberMe));
    renderProvider();
    await act(() => auth.refresh());
    expect(screen.getByTestId("state")).toHaveTextContent("太郎");

    act(() => {
      auth.clear();
    });

    expect(stateOf()).toEqual({ status: "signedOut" });
    expect(screen.getByTestId("state")).not.toHaveTextContent("太郎");
  });

  it("ignores a result that arrives after a newer refresh()", async () => {
    const first = deferred<Response>();
    stubFetch(first.promise, Response.json(onboardingMe));
    renderProvider();

    let firstRefresh!: Promise<void>;
    act(() => {
      firstRefresh = auth.refresh();
    });
    await act(() => auth.refresh());
    expect(stateOf()).toEqual({ status: "onboarding", me: onboardingMe });

    await act(async () => {
      first.resolve(Response.json(memberMe));
      await firstRefresh;
    });

    expect(stateOf()).toEqual({ status: "onboarding", me: onboardingMe });
  });

  it("ignores a result that arrives after clear()", async () => {
    const response = deferred<Response>();
    stubFetch(response.promise);
    renderProvider();

    let refreshing!: Promise<void>;
    act(() => {
      refreshing = auth.refresh();
    });
    act(() => {
      auth.clear();
    });
    await act(async () => {
      response.resolve(Response.json(memberMe));
      await refreshing;
    });

    expect(stateOf()).toEqual({ status: "signedOut" });
  });
});

describe("handleApiError", () => {
  async function renderAsMember() {
    stubFetch(Response.json(memberMe));
    renderProvider();
    await act(() => auth.refresh());
    expect(stateOf()).toEqual({ status: "member", me: memberMe });
  }

  it("clears the state and moves to /login on 401", async () => {
    await renderAsMember();

    act(() => {
      auth.handleApiError(new ApiError(401, "unauthorized"));
    });

    expect(stateOf()).toEqual({ status: "signedOut" });
    expect(pathOf()).toBe("/login");
  });

  it("moves to /welcome on onboarding_required", async () => {
    await renderAsMember();

    act(() => {
      auth.handleApiError(new ApiError(403, "onboarding_required"));
    });

    expect(pathOf()).toBe("/welcome");
  });

  it.each([
    ["ApiError 500", new ApiError(500, "internal")],
    ["ApiError 403 forbidden", new ApiError(403, "forbidden")],
    ["an error that is not ApiError", new TypeError("Failed to fetch")],
  ])("rethrows %s without changing the state or moving", async (_name, error) => {
    await renderAsMember();

    expect(() => {
      auth.handleApiError(error);
    }).toThrow(error);

    expect(stateOf()).toEqual({ status: "member", me: memberMe });
    expect(pathOf()).toBe("/somewhere");
  });
});

describe("useAuth", () => {
  it("throws outside AuthProvider", () => {
    // React が描画の失敗を console.error に出すのを抑える
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() => render(<Probe />)).toThrow("useAuth must be used within AuthProvider");
  });
});
