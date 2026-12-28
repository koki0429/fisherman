import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  fetchHealth,
  fetchMe,
  signOut,
  startGoogleSignIn,
  submitOnboarding,
  type ApiErrorCode,
} from "./api";
import { assignLocation } from "./navigation";

vi.mock("./navigation", () => ({ assignLocation: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(assignLocation).mockReset();
});

describe("fetchHealth", () => {
  it("requests /api/health and returns the parsed body", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: "ok" }));

    await expect(fetchHealth(fetchFn)).resolves.toEqual({ status: "ok" });
    expect(fetchFn).toHaveBeenCalledWith("/api/health");
  });

  it("uses the global fetch by default", async () => {
    const globalFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", globalFetch);

    await expect(fetchHealth()).resolves.toEqual({ status: "ok" });
    expect(globalFetch).toHaveBeenCalledWith("/api/health");
  });

  it("throws with the HTTP status when the response is not ok", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("down", { status: 503 }));

    await expect(fetchHealth(fetchFn)).rejects.toThrow("Health check failed: HTTP 503");
  });
});

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status });
}

function stubFetch(response: Response | Error) {
  const fetchFn = vi.fn<typeof fetch>();
  if (response instanceof Error) {
    fetchFn.mockRejectedValue(response);
  } else {
    fetchFn.mockResolvedValue(response);
  }
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

// fetch に渡された要求の内容（パス・メソッド・Content-Type・本文）
function sentRequest(fetchFn: ReturnType<typeof stubFetch>) {
  const [path, init] = fetchFn.mock.calls[0] ?? [];
  return {
    path,
    method: init?.method,
    contentType: new Headers(init?.headers).get("Content-Type"),
    body: init?.body,
  };
}

describe("ApiError", () => {
  it("keeps the HTTP status and the code", () => {
    const error = new ApiError(403, "onboarding_required");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ApiError");
    expect(error.status).toBe(403);
    expect(error.code).toBe("onboarding_required");
    expect(error.message).toBe("API error: HTTP 403 onboarding_required");
  });
});

describe("fetchMe", () => {
  // UT-AU-103
  it("reads /api/me and returns the body", async () => {
    const me = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
    const fetchFn = stubFetch(jsonResponse(me));

    await expect(fetchMe()).resolves.toEqual(me);
    expect(sentRequest(fetchFn)).toEqual({
      path: "/api/me",
      method: undefined,
      contentType: null,
      body: undefined,
    });
  });

  // UT-AU-104（共通の関数 request の 2xx 以外の分岐）
  it("throws ApiError with the code from the error body", async () => {
    stubFetch(jsonResponse({ status: "error", code: "unauthorized" }, 401));

    await expect(fetchMe()).rejects.toEqual(new ApiError(401, "unauthorized"));
  });

  it.each([
    ["the body is not JSON", new Response("<html>down</html>", { status: 500 })],
    ["the body has no code", jsonResponse({ status: "error" }, 500)],
    ["the code is not a known ErrorCode", jsonResponse({ code: "toString" }, 500)],
    ["the code is not a string", jsonResponse({ code: 1 }, 500)],
    ["the body is JSON null", jsonResponse(null, 500)],
  ])("uses the code unknown when %s", async (_name, response) => {
    stubFetch(response);

    const error = await fetchMe().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, code: "unknown" });
  });

  // UT-FT-109（features.md §4.5。U-12 の変更履歴の行数の上限）
  it("keeps the code rate_limited for 429 (not unknown)", async () => {
    stubFetch(jsonResponse({ status: "error", code: "rate_limited" }, 429));

    const error = await fetchMe().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toEqual(new ApiError(429, "rate_limited"));
    expect(error).toMatchObject({ status: 429, code: "rate_limited" });
  });

  it("passes a network failure through as it is", async () => {
    const failure = new TypeError("Failed to fetch");
    stubFetch(failure);

    await expect(fetchMe()).rejects.toBe(failure);
  });
});

describe("submitOnboarding", () => {
  // UT-AU-105
  it("posts {acceptTerms, displayName} as JSON to /api/me/onboarding", async () => {
    const fetchFn = stubFetch(jsonResponse({ status: "ok" }));

    await expect(
      submitOnboarding({ acceptTerms: true, displayName: "太郎" }),
    ).resolves.toBeUndefined();
    expect(sentRequest(fetchFn)).toEqual({
      path: "/api/me/onboarding",
      method: "POST",
      contentType: "application/json",
      body: JSON.stringify({ acceptTerms: true, displayName: "太郎" }),
    });
  });

  it.each([
    [jsonResponse({ status: "error", code: "invalid_input" }, 400), 400, "invalid_input"],
    [jsonResponse({ status: "error", code: "conflict" }, 409), 409, "conflict"],
  ])("throws ApiError for an error response (%#)", async (response, status, code) => {
    stubFetch(response);

    await expect(submitOnboarding({ acceptTerms: true, displayName: "太郎" })).rejects.toEqual(
      new ApiError(status, code as ApiErrorCode),
    );
  });
});

describe("startGoogleSignIn", () => {
  // jsdom は Google の画面に移らないので、移る関数を偽物にする（src/navigation.ts）
  function spyAssign() {
    return vi.mocked(assignLocation);
  }

  // UT-AU-106
  it("posts {provider: google} and moves to the Google URL", async () => {
    const assign = spyAssign();
    const url = "https://accounts.google.com/o/oauth2/v2/auth?client_id=x&scope=openid+email";
    const fetchFn = stubFetch(jsonResponse({ url, redirect: true }));

    await startGoogleSignIn();

    expect(sentRequest(fetchFn)).toEqual({
      path: "/api/auth/sign-in/social",
      method: "POST",
      contentType: "application/json",
      body: JSON.stringify({ provider: "google" }),
    });
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith(url);
  });

  it.each([
    ["another site", { url: "https://evil.test/" }],
    ["a look-alike host", { url: "https://accounts.google.com.evil.test/o/oauth2" }],
    ["a javascript: URL", { url: "javascript:alert(1)" }],
    ["a URL that cannot be parsed", { url: "not a url" }],
    ["no url", { redirect: true }],
    ["a url that is not a string", { url: 1 }],
    ["a body that is not an object", "https://accounts.google.com/"],
  ])("does not move for %s", async (_name, body) => {
    const assign = spyAssign();
    stubFetch(jsonResponse(body));

    await expect(startGoogleSignIn()).rejects.toThrow("Unexpected sign-in URL");
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    [jsonResponse({ status: "error", code: "invalid_input" }, 400), 400, "invalid_input"],
    [new Response("down", { status: 500 }), 500, "unknown"],
  ])("throws ApiError without moving when the API fails (%#)", async (response, status, code) => {
    const assign = spyAssign();
    stubFetch(response);

    await expect(startGoogleSignIn()).rejects.toEqual(new ApiError(status, code as ApiErrorCode));
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("signOut", () => {
  // UT-AU-123
  it("posts an empty JSON body to /api/auth/sign-out", async () => {
    const fetchFn = stubFetch(jsonResponse({ success: true }));

    await expect(signOut()).resolves.toBeUndefined();
    expect(sentRequest(fetchFn)).toEqual({
      path: "/api/auth/sign-out",
      method: "POST",
      contentType: "application/json",
      body: "{}",
    });
  });

  it.each([
    [jsonResponse({ status: "error", code: "unauthorized" }, 401), 401, "unauthorized"],
    [new Response("down", { status: 500 }), 500, "unknown"],
  ])("throws ApiError for an error response (%#)", async (response, status, code) => {
    stubFetch(response);

    await expect(signOut()).rejects.toEqual(new ApiError(status, code as ApiErrorCode));
  });
});
