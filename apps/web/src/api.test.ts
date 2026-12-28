import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpdateSpotRequest } from "../shared/api";
import {
  ApiError,
  createCatch,
  createReport,
  createSpot,
  deleteCatch,
  fetchAdminReports,
  fetchCatches,
  fetchHealth,
  fetchMe,
  fetchSpot,
  fetchSpotChanges,
  fetchSpots,
  setCatchVisibility,
  setSpotVisibility,
  signOut,
  startGoogleSignIn,
  submitOnboarding,
  updateSpot,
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

// UT-FT-107: 釣り場・釣果・通報・運営者の API を呼ぶ関数（詳細設計 features.md §2.1 #27・§4.4〜4.6）
const ID = "0b6f7a52-3a3e-4f0e-9a43-6d2b7f1c8e90";

describe("UT-FT-107: 読み込みの関数（GET）", () => {
  const spotList = { status: "ok", spots: [] };
  const spotDetail = { status: "ok", spot: { id: ID } };
  const changes = { status: "ok", changes: [], nextCursor: null };
  const catches = { status: "ok", catches: [], nextCursor: "1767000000000_x" };
  const reports = { status: "ok", reports: [], nextCursor: null };

  it.each([
    ["fetchSpots", () => fetchSpots(), "/api/spots", spotList],
    ["fetchSpot", () => fetchSpot(ID), `/api/spots/${ID}`, spotDetail],
    [
      "fetchSpotChanges（cursor なし）",
      () => fetchSpotChanges(ID),
      `/api/spots/${ID}/changes`,
      changes,
    ],
    [
      "fetchSpotChanges（cursor が null）",
      () => fetchSpotChanges(ID, null),
      `/api/spots/${ID}/changes`,
      changes,
    ],
    [
      "fetchSpotChanges（cursor あり）",
      () => fetchSpotChanges(ID, `1767000000000_${ID}`),
      `/api/spots/${ID}/changes?cursor=1767000000000_${ID}`,
      changes,
    ],
    ["fetchCatches（引数なし）", () => fetchCatches(), "/api/catches", catches],
    [
      "fetchCatches（空の値は付けない）",
      () => fetchCatches({ cursor: "", spotId: null }),
      "/api/catches",
      catches,
    ],
    [
      "fetchCatches（cursor）",
      () => fetchCatches({ cursor: "1_a" }),
      "/api/catches?cursor=1_a",
      catches,
    ],
    [
      "fetchCatches（spotId）",
      () => fetchCatches({ spotId: ID }),
      `/api/catches?spotId=${ID}`,
      catches,
    ],
    [
      "fetchCatches（cursor と spotId）",
      () => fetchCatches({ cursor: "1_a", spotId: ID }),
      `/api/catches?cursor=1_a&spotId=${ID}`,
      catches,
    ],
    ["fetchAdminReports（cursor なし）", () => fetchAdminReports(), "/api/admin/reports", reports],
    [
      "fetchAdminReports（cursor あり）",
      () => fetchAdminReports("1_a"),
      "/api/admin/reports?cursor=1_a",
      reports,
    ],
  ])("%s: パスとクエリ、応答の本文", async (_name, call, path, body) => {
    const fetchFn = stubFetch(jsonResponse(body));

    await expect(call()).resolves.toEqual(body);
    expect(sentRequest(fetchFn)).toEqual({
      path,
      method: undefined,
      contentType: null,
      body: undefined,
    });
  });

  it("クエリの値は URLSearchParams で符号化する", async () => {
    const fetchFn = stubFetch(jsonResponse({ status: "ok", catches: [], nextCursor: null }));

    await fetchCatches({ cursor: "a&b=c d" });
    expect(sentRequest(fetchFn).path).toBe("/api/catches?cursor=a%26b%3Dc+d");
  });
});

describe("UT-FT-107: パスの ID が UUID の形でないときは送らずに 404 not_found", () => {
  const badIds = [
    ["..", ".."],
    ["../me", "../me"],
    [".", "."],
    ["空", ""],
    ["大文字の UUID", ID.toUpperCase()],
    ["前に空白", ` ${ID}`],
    ["後ろに / と続き", `${ID}/x`],
    ["? を含む", `${ID}?hidden=1`],
  ] as const;
  const calls = [
    ["fetchSpot", (id: string) => fetchSpot(id)],
    ["fetchSpotChanges", (id: string) => fetchSpotChanges(id, "1_a")],
    ["updateSpot", (id: string) => updateSpot(id, {} as UpdateSpotRequest)],
    ["deleteCatch", (id: string) => deleteCatch(id)],
    ["setCatchVisibility", (id: string) => setCatchVisibility(id, true)],
    ["setSpotVisibility", (id: string) => setSpotVisibility(id, false)],
  ] as const;
  const cases = calls.flatMap(([name, call]) =>
    badIds.map(([label, id]) => [name, label, call, id] as const),
  );

  it.each(cases)("%s（%s）", async (_name, _label, call, id) => {
    const fetchFn = stubFetch(jsonResponse({ status: "ok" }));

    // 同期の例外ではなく、失敗した Promise で返る
    const result = call(id);
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toEqual(new ApiError(404, "not_found"));
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("UT-FT-107: 書き込みの関数（Content-Type: application/json）", () => {
  const update: UpdateSpotRequest = {
    version: 1767000000000,
    fee: {
      status: "free",
      note: null,
      source: "sign",
      sourceNote: null,
      sourceUrl: null,
      checkedOn: "2026-12-28",
    },
    fishing: {
      status: "unknown",
      note: null,
      source: null,
      sourceNote: null,
      sourceUrl: null,
      checkedOn: null,
    },
    note: null,
  };
  const newCatch = {
    spotId: ID,
    caughtOn: "2026-12-28",
    species: "アジ",
    sizeText: null,
    count: 3,
    body: null,
  };
  const report = { targetType: "catch", targetId: ID, reason: "illegal", memo: null } as const;

  it.each([
    [
      "createSpot",
      () => createSpot({ name: "桟橋", lat: 10.3, lng: 123.8 }),
      { status: "ok", id: ID },
      { status: "ok", id: ID },
      "/api/spots",
      "POST",
      JSON.stringify({ name: "桟橋", lat: 10.3, lng: 123.8 }),
    ],
    [
      "updateSpot",
      () => updateSpot(ID, update),
      { status: "ok", changed: 1, version: 1767000000001 },
      { status: "ok", changed: 1, version: 1767000000001 },
      `/api/spots/${ID}`,
      "PATCH",
      JSON.stringify(update),
    ],
    [
      "createCatch",
      () => createCatch(newCatch),
      { status: "ok", id: ID },
      { status: "ok", id: ID },
      "/api/catches",
      "POST",
      JSON.stringify(newCatch),
    ],
    [
      "deleteCatch（本文なし）",
      () => deleteCatch(ID),
      { status: "ok" },
      undefined,
      `/api/catches/${ID}`,
      "DELETE",
      undefined,
    ],
    [
      "createReport",
      () => createReport(report),
      { status: "ok" },
      undefined,
      "/api/reports",
      "POST",
      JSON.stringify(report),
    ],
    [
      "setCatchVisibility（非表示にする）",
      () => setCatchVisibility(ID, true),
      { status: "ok" },
      undefined,
      `/api/admin/catches/${ID}/visibility`,
      "PATCH",
      JSON.stringify({ hidden: true }),
    ],
    [
      "setSpotVisibility（表示に戻す）",
      () => setSpotVisibility(ID, false),
      { status: "ok" },
      undefined,
      `/api/admin/spots/${ID}/visibility`,
      "PATCH",
      JSON.stringify({ hidden: false }),
    ],
  ])(
    "%s: メソッド・パス・本文・Content-Type と戻り値",
    async (_name, call, response, result, path, method, body) => {
      const fetchFn = stubFetch(jsonResponse(response, method === "POST" ? 201 : 200));

      await expect(call()).resolves.toEqual(result);
      expect(sentRequest(fetchFn)).toEqual({ path, method, contentType: "application/json", body });
    },
  );
});

describe("UT-FT-107: 4xx・5xx は ApiError（status と code）", () => {
  it.each([
    ["fetchSpots", () => fetchSpots(), 401, "unauthorized"],
    ["fetchSpot", () => fetchSpot(ID), 404, "not_found"],
    ["fetchSpotChanges", () => fetchSpotChanges(ID), 400, "invalid_input"],
    ["fetchCatches", () => fetchCatches(), 403, "onboarding_required"],
    ["createSpot", () => createSpot({ name: "a", lat: 0, lng: 0 }), 429, "rate_limited"],
    ["updateSpot", () => updateSpot(ID, {} as UpdateSpotRequest), 409, "conflict"],
    [
      "createCatch",
      () => createCatch({} as Parameters<typeof createCatch>[0]),
      400,
      "invalid_input",
    ],
    ["deleteCatch", () => deleteCatch(ID), 403, "forbidden"],
    [
      "createReport",
      () => createReport({} as Parameters<typeof createReport>[0]),
      400,
      "invalid_input",
    ],
    ["fetchAdminReports", () => fetchAdminReports(), 403, "forbidden"],
    ["setCatchVisibility", () => setCatchVisibility(ID, true), 404, "not_found"],
    ["setSpotVisibility", () => setSpotVisibility(ID, true), 500, "internal"],
  ])("%s: %i %s", async (_name, call, status, code) => {
    stubFetch(jsonResponse({ status: "error", code }, status));

    await expect(call()).rejects.toEqual(new ApiError(status, code as ApiErrorCode));
  });

  it("本文が JSON でない 5xx は code が unknown", async () => {
    stubFetch(new Response("<html>bad gateway</html>", { status: 502 }));

    await expect(fetchCatches()).rejects.toEqual(new ApiError(502, "unknown"));
  });
});
