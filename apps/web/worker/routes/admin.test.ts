import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminReportItem, AdminReportsResponse } from "../../shared/api";
import { apiRequest, resetAuthTables, signIn } from "../../test/auth-helpers";
import {
  featureRowsSnapshot,
  insertCatch,
  insertReport,
  insertSpot,
  insertUser,
  resetFeatureTables,
  userIdOf,
} from "../../test/feature-helpers";
import { decodeCursor } from "../lib/cursor";
import { adminReportsQuery, REPORTS_PAGE_SIZE } from "./admin";

// 運営者の API（API-060・062・063）の UT（詳細設計 features.md §4.6.5・§4.6.6・§6.1 UT-FT-007・062〜066。FR-030・FR-032）。
// メンバー（運営者でない）の 403 は worker/api-matrix.test.ts の UT-FT-015 で確かめる。
// 保存の確認は D1 を直接読む。テストのアドレスは @example.com だけ（HNS-043 (5)）。

const MEMBER = "member@example.com";
const ADMIN = "admin@example.com";
const OTHER = "other@example.com";

// 2 人をログインさせる（signIn の Google の sub は既定で同じなので、人ごとに変える）。同意済みにして、Cookie と id を返す
async function signInAs(email: string, displayName: string, sub: string) {
  const { cookie } = await signIn(env, email, { sub });
  await env.DB.prepare("UPDATE user SET display_name = ?, terms_accepted_at = ? WHERE email = ?")
    .bind(displayName, Date.now(), email)
    .run();
  return { cookie, id: await userIdOf(email) };
}

function getReports(cookie: string, query = "") {
  return apiRequest(env, `/api/admin/reports${query}`, { cookie });
}

function setVisibility(cookie: string, kind: "catches" | "spots", id: string, body: unknown) {
  return apiRequest(env, `/api/admin/${kind}/${id}/visibility`, {
    method: "PATCH",
    cookie,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function postReport(cookie: string, targetType: "catch" | "spot", targetId: string, memo?: string) {
  return apiRequest(env, "/api/reports", {
    method: "POST",
    cookie,
    body: JSON.stringify({ targetType, targetId, reason: "illegal", memo }),
  });
}

interface HiddenRow {
  hidden_at: number | null;
  hidden_by: string | null;
  updated_at: number;
}

async function hiddenRow(table: "catch_post" | "spot", id: string): Promise<HiddenRow | null> {
  return env.DB.prepare(`SELECT hidden_at, hidden_by, updated_at FROM "${table}" WHERE id = ?`)
    .bind(id)
    .first<HiddenRow>();
}

// 通報の日時を決まった値にする（同じミリ秒にできた行の並びを決めるため）
async function setReportTime(targetId: string, at: number): Promise<void> {
  await env.DB.prepare("UPDATE report SET created_at = ? WHERE target_id = ?")
    .bind(at, targetId)
    .run();
}

let member = { cookie: "", id: "" };
let admin = { cookie: "", id: "" };
let otherId = "";

beforeEach(async () => {
  await resetFeatureTables();
  await resetAuthTables();
  member = await signInAs(MEMBER, "太郎", "google-sub-member");
  admin = await signInAs(ADMIN, "運営", "google-sub-admin");
  otherId = await insertUser(OTHER, "次郎");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-FT-007: 運営者の一覧の問い合わせが索引を使う", () => {
  it.each([
    ["1 ページ目", null],
    ["続き", { at: 1767000000000, id: "00000000-0000-4000-8000-000000000001" }],
  ] as const)(
    "%s: report_created_idx を使い、索引を使わない並べ替え（USE TEMP B-TREE）がない",
    async (_label, cursor) => {
      const query = adminReportsQuery(drizzle(env.DB), cursor).toSQL();

      const { results } = await env.DB.prepare(`EXPLAIN QUERY PLAN ${query.sql}`)
        .bind(...query.params)
        .all<{ detail: string }>();
      const plan = results.map((row) => row.detail).join("\n");

      expect(plan).toContain("report_created_idx");
      expect(plan).not.toContain("USE TEMP B-TREE");
    },
  );
});

describe("UT-FT-062: 通報の一覧（FR-030 の受入基準）", () => {
  it("メンバーが通報したあと、運営者が新しい順に、通報したメンバーの表示名・対象の中身と状態を読める", async () => {
    const visibleSpot = await insertSpot({ name: "表示中の釣り場" });
    const visibleCatch = await insertCatch({
      spotId: visibleSpot,
      userId: otherId,
      caughtOn: "2026-12-27",
      species: "アジ",
      body: "朝まずめ",
    });
    const reportedSpot = await insertSpot({ name: "通報する釣り場" });
    const deletedCatch = await insertCatch({ spotId: visibleSpot, userId: otherId });
    const hiddenCatch = await insertCatch({
      spotId: visibleSpot,
      userId: otherId,
      species: "サバ",
    });
    const hiddenSpot = await insertSpot({ name: "非表示にする釣り場" });
    const laterHiddenSpot = await insertSpot({ name: "あとで非表示にする釣り場" });
    const catchOnLaterHiddenSpot = await insertCatch({ spotId: laterHiddenSpot, userId: otherId });

    // メンバーが API-050 で通報する（古い順）
    const targets = [
      ["catch", visibleCatch],
      ["spot", reportedSpot],
      ["catch", deletedCatch],
      ["catch", hiddenCatch],
      ["spot", hiddenSpot],
      ["catch", catchOnLaterHiddenSpot],
    ] as const;
    const base = 1767000000000;
    for (const [index, [targetType, targetId]] of targets.entries()) {
      const response = await postReport(member.cookie, targetType, targetId, `メモ ${index}`);
      expect(response.status).toBe(201);
      await setReportTime(targetId, base + index);
    }
    // 通報のあとで、釣果を消す・釣果を非表示にする・釣り場を非表示にする・釣り場だけを非表示にする
    await env.DB.prepare("DELETE FROM catch_post WHERE id = ?").bind(deletedCatch).run();
    expect(
      (await setVisibility(admin.cookie, "catches", hiddenCatch, { hidden: true })).status,
    ).toBe(200);
    expect((await setVisibility(admin.cookie, "spots", hiddenSpot, { hidden: true })).status).toBe(
      200,
    );
    expect(
      (await setVisibility(admin.cookie, "spots", laterHiddenSpot, { hidden: true })).status,
    ).toBe(200);

    const response = await getReports(admin.cookie);

    expect(response.status).toBe(200);
    const text = await response.text();
    const json = JSON.parse(text) as AdminReportsResponse;
    expect(json.status).toBe("ok");
    expect(json.nextCursor).toBeNull();
    const common = { reason: "illegal", status: "open", reporterName: "太郎" } as const;
    // id は下で D1 の行と比べるので、ここでは空にして比べる
    const expected: AdminReportItem[] = [
      {
        ...common,
        id: "",
        targetType: "catch",
        targetId: catchOnLaterHiddenSpot,
        targetState: "visible",
        spotHidden: true,
        spot: { id: laterHiddenSpot, name: "あとで非表示にする釣り場" },
        catch: { caughtOn: "2026-12-28", species: null, body: null, authorName: "次郎" },
        memo: "メモ 5",
        createdAt: base + 5,
      },
      {
        ...common,
        id: "",
        targetType: "spot",
        targetId: hiddenSpot,
        targetState: "hidden",
        spotHidden: true,
        spot: { id: hiddenSpot, name: "非表示にする釣り場" },
        catch: null,
        memo: "メモ 4",
        createdAt: base + 4,
      },
      {
        ...common,
        id: "",
        targetType: "catch",
        targetId: hiddenCatch,
        targetState: "hidden",
        spotHidden: false,
        spot: { id: visibleSpot, name: "表示中の釣り場" },
        catch: { caughtOn: "2026-12-28", species: "サバ", body: null, authorName: "次郎" },
        memo: "メモ 3",
        createdAt: base + 3,
      },
      {
        ...common,
        id: "",
        targetType: "catch",
        targetId: deletedCatch,
        targetState: "deleted",
        spotHidden: false,
        spot: { id: visibleSpot, name: "表示中の釣り場" },
        catch: null,
        memo: "メモ 2",
        createdAt: base + 2,
      },
      {
        ...common,
        id: "",
        targetType: "spot",
        targetId: reportedSpot,
        targetState: "visible",
        spotHidden: false,
        spot: { id: reportedSpot, name: "通報する釣り場" },
        catch: null,
        memo: "メモ 1",
        createdAt: base + 1,
      },
      {
        ...common,
        id: "",
        targetType: "catch",
        targetId: visibleCatch,
        targetState: "visible",
        spotHidden: false,
        spot: { id: visibleSpot, name: "表示中の釣り場" },
        catch: { caughtOn: "2026-12-27", species: "アジ", body: "朝まずめ", authorName: "次郎" },
        memo: "メモ 0",
        createdAt: base,
      },
    ];
    expect(json.reports.map((item) => ({ ...item, id: "" }))).toEqual(expected);
    // 通報の id は D1 の行の id
    const { results } = await env.DB.prepare("SELECT id FROM report ORDER BY created_at DESC").all<{
      id: string;
    }>();
    expect(json.reports.map((item) => item.id)).toEqual(results.map((row) => row.id));
    // 応答に、メールアドレスと利用者の ID がない（§2.5）
    for (const secret of [MEMBER, OTHER, ADMIN, member.id, admin.id, otherId]) {
      expect(text).not.toContain(secret);
    }
  });

  it("退会したメンバー（行がない）の通報と釣果は、名前が null", async () => {
    const spotId = await insertSpot();
    const catchId = await insertCatch({ spotId, userId: otherId });
    await insertReport({ targetType: "catch", targetId: catchId, spotId, reporterId: null });

    const json = await (await getReports(admin.cookie)).json<AdminReportsResponse>();

    expect(json.reports).toHaveLength(1);
    expect(json.reports[0]?.reporterName).toBeNull();
    expect(json.reports[0]?.catch?.authorName).toBe("次郎");

    await env.DB.prepare("DELETE FROM user WHERE id = ?").bind(otherId).run();
    const after = await (await getReports(admin.cookie)).json<AdminReportsResponse>();
    // 釣果は ON DELETE CASCADE で消える（削除済み）
    expect(after.reports[0]?.targetState).toBe("deleted");
    expect(after.reports[0]?.catch).toBeNull();
  });

  it("通報が 0 件なら空の一覧と null", async () => {
    const response = await getReports(admin.cookie);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", reports: [], nextCursor: null });
  });
});

describe("UT-FT-063: 通報の一覧のページ", () => {
  async function insertReports(count: number): Promise<string[]> {
    const spotId = await insertSpot();
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      // 2 件ずつ同じ時刻（同じ時刻は id の大きい順）
      ids.push(
        await insertReport({
          targetType: "spot",
          targetId: spotId,
          spotId,
          createdAt: new Date(1767000000000 + Math.floor(index / 2)),
        }),
      );
    }
    const { results } = await env.DB.prepare(
      "SELECT id FROM report ORDER BY created_at DESC, id DESC",
    ).all<{ id: string }>();
    return results.map((row) => row.id);
  }

  it("21 件: 20 件と nextCursor、続きで 1 件と null。重なり・抜けがない", async () => {
    const ordered = await insertReports(REPORTS_PAGE_SIZE + 1);

    const first = await (await getReports(admin.cookie)).json<AdminReportsResponse>();
    expect(first.reports.map((item) => item.id)).toEqual(ordered.slice(0, 20));
    expect(first.nextCursor).not.toBeNull();
    const cursor = decodeCursor(first.nextCursor ?? "");
    expect(cursor).toEqual({ at: first.reports[19]?.createdAt, id: ordered[19] });

    const second = await getReports(
      admin.cookie,
      `?cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
    );
    expect(second.status).toBe(200);
    const secondJson = await second.json<AdminReportsResponse>();
    expect(secondJson.reports.map((item) => item.id)).toEqual(ordered.slice(20));
    expect(secondJson.nextCursor).toBeNull();
  });

  it("ちょうど 20 件: 20 件と null", async () => {
    await insertReports(REPORTS_PAGE_SIZE);

    const json = await (await getReports(admin.cookie)).json<AdminReportsResponse>();

    expect(json.reports).toHaveLength(20);
    expect(json.nextCursor).toBeNull();
  });

  it.each([
    ["形が違う", "?cursor=abc"],
    ["空", "?cursor="],
    ["UUID でない後半", "?cursor=1_x"],
    ["16 桁の数", `?cursor=1234567890123456_${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`],
  ])("続きの印が %s → 400 invalid_input", async (_label, query) => {
    const response = await getReports(admin.cookie, query);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
  });
});

describe("UT-FT-064: 釣果の非表示と解除（API-062）", () => {
  it("非表示にすると hidden_at・hidden_by（運営者）が入り、updated_at は変わらない。メンバーは通報できず、解除で戻る", async () => {
    const spotId = await insertSpot();
    const catchId = await insertCatch({ spotId, userId: member.id });
    const otherCatch = await insertCatch({ spotId, userId: otherId });
    const original = await hiddenRow("catch_post", catchId);
    const before = Date.now();

    const hide = await setVisibility(admin.cookie, "catches", catchId, { hidden: true });

    expect(hide.status).toBe(200);
    expect(await hide.json()).toEqual({ status: "ok" });
    const hidden = await hiddenRow("catch_post", catchId);
    expect(hidden?.hidden_by).toBe(admin.id);
    expect(hidden?.hidden_at).toBeGreaterThanOrEqual(before);
    expect(hidden?.updated_at).toBe(original?.updated_at);
    // ほかの釣果と釣り場は変わらない
    expect(await hiddenRow("catch_post", otherCatch)).toMatchObject({
      hidden_at: null,
      hidden_by: null,
    });
    expect(await hiddenRow("spot", spotId)).toMatchObject({ hidden_at: null, hidden_by: null });
    // 非表示の間は、メンバーが通報できない（API-050。対象がないのと同じ 400）
    expect((await postReport(member.cookie, "catch", catchId)).status).toBe(400);

    // 同じ要求を 2 回送っても 200 で、最初の値のまま
    const again = await setVisibility(admin.cookie, "catches", catchId, { hidden: true });
    expect(again.status).toBe(200);
    expect(await hiddenRow("catch_post", catchId)).toEqual(hidden);

    const unhide = await setVisibility(admin.cookie, "catches", catchId, { hidden: false });
    expect(unhide.status).toBe(200);
    expect(await unhide.json()).toEqual({ status: "ok" });
    expect(await hiddenRow("catch_post", catchId)).toEqual({
      hidden_at: null,
      hidden_by: null,
      updated_at: original?.updated_at,
    });
    const unhideAgain = await setVisibility(admin.cookie, "catches", catchId, { hidden: false });
    expect(unhideAgain.status).toBe(200);
    expect(await hiddenRow("catch_post", catchId)).toMatchObject({
      hidden_at: null,
      hidden_by: null,
    });
    // 解除のあとは通報できる
    expect((await postReport(member.cookie, "catch", catchId)).status).toBe(201);
  });
});

describe("UT-FT-065: 釣り場の非表示と解除（API-063）", () => {
  it("釣り場を非表示にしても、その釣り場の釣果の hidden_at は変わらない。メンバーは釣り場にもその釣果にも通報できず、解除で戻る", async () => {
    const spotId = await insertSpot();
    const catchId = await insertCatch({ spotId, userId: otherId });
    const original = await hiddenRow("spot", spotId);
    const before = Date.now();

    const hide = await setVisibility(admin.cookie, "spots", spotId, { hidden: true });

    expect(hide.status).toBe(200);
    expect(await hide.json()).toEqual({ status: "ok" });
    const hidden = await hiddenRow("spot", spotId);
    expect(hidden?.hidden_by).toBe(admin.id);
    expect(hidden?.hidden_at).toBeGreaterThanOrEqual(before);
    expect(hidden?.updated_at).toBe(original?.updated_at);
    expect(await hiddenRow("catch_post", catchId)).toMatchObject({
      hidden_at: null,
      hidden_by: null,
    });
    expect((await postReport(member.cookie, "spot", spotId)).status).toBe(400);
    expect((await postReport(member.cookie, "catch", catchId)).status).toBe(400);

    expect((await setVisibility(admin.cookie, "spots", spotId, { hidden: true })).status).toBe(200);
    expect(await hiddenRow("spot", spotId)).toEqual(hidden);

    const unhide = await setVisibility(admin.cookie, "spots", spotId, { hidden: false });
    expect(unhide.status).toBe(200);
    expect(await hiddenRow("spot", spotId)).toEqual({
      hidden_at: null,
      hidden_by: null,
      updated_at: original?.updated_at,
    });
    expect((await setVisibility(admin.cookie, "spots", spotId, { hidden: false })).status).toBe(
      200,
    );
    expect((await postReport(member.cookie, "spot", spotId)).status).toBe(201);
    expect((await postReport(member.cookie, "catch", catchId)).status).toBe(201);
  });
});

describe("UT-FT-066: 非表示の要求の誤り（API-062・063）", () => {
  describe.each(["catches", "spots"] as const)("%s", (kind) => {
    let targetId = "";

    beforeEach(async () => {
      const spotId = await insertSpot();
      targetId = kind === "spots" ? spotId : await insertCatch({ spotId, userId: otherId });
    });

    it.each([
      ['hidden: "true"', { hidden: "true" }],
      ["hidden: 1", { hidden: 1 }],
      ["hidden がない", {}],
      ["hidden: null", { hidden: null }],
      ["配列", [true]],
      ["読めない JSON", "{"],
    ])("%s → 400 invalid_input。行が変わらない", async (_label, body) => {
      const before = await featureRowsSnapshot();

      const response = await setVisibility(admin.cookie, kind, targetId, body);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });

    const notFoundCases: [string, () => string, boolean][] = [
      ["ない ID（非表示にする）", () => crypto.randomUUID(), true],
      ["ない ID（解除）", () => crypto.randomUUID(), false],
      ["UUID の形でない ID", () => "abc", true],
      ["大文字の UUID", () => targetId.toUpperCase(), true],
    ];

    // 確かめる順番は本文の規則が先（§4.6.6）。ID の形が違っても、本文が規則違反なら 400
    it('UUID の形でない ID ＋ 本文の規則違反（hidden: "true"）→ 400 invalid_input（本文が先）', async () => {
      const before = await featureRowsSnapshot();

      const response = await setVisibility(admin.cookie, kind, "abc", { hidden: "true" });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });
    it.each(notFoundCases)("%s → 404 not_found。行が変わらない", async (_label, id, hidden) => {
      const before = await featureRowsSnapshot();

      const response = await setVisibility(admin.cookie, kind, id(), { hidden });

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "error", code: "not_found" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });
  });
});
