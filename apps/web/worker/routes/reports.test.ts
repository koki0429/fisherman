import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, resetAuthTables, signInOnboarded } from "../../test/auth-helpers";
import {
  countFeatureRows,
  featureRowsSnapshot,
  insertCatch,
  insertSpot,
  insertUser,
  resetFeatureTables,
  userIdOf,
} from "../../test/feature-helpers";

// API-050 POST /api/reports の UT（詳細設計 features.md §4.2.5・§4.6.4・§6.1 UT-FT-060・061。FR-030・NFR-002 (4)）。
// 保存の確認は D1 を直接読む。テストのアドレスは @example.com だけ（HNS-043 (5)）。

const MEMBER = "member@example.com";
const OTHER = "other@example.com";

interface ReportRow {
  id: string;
  target_type: string;
  target_id: string;
  spot_id: string;
  reason: string;
  memo: string | null;
  status: string;
  reporter_id: string | null;
  created_at: number;
  handled_at: number | null;
  handled_by: string | null;
}

async function reportRows(): Promise<ReportRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM report ORDER BY created_at",
  ).all<ReportRow>();
  return results;
}

function postReport(cookie: string, body: unknown) {
  return apiRequest(env, "/api/reports", {
    method: "POST",
    cookie,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

let cookie = "";
let memberId = "";
let otherId = "";
let spotId = "";
let catchId = "";

beforeEach(async () => {
  await resetFeatureTables();
  await resetAuthTables();
  ({ cookie } = await signInOnboarded(env, MEMBER, "太郎"));
  memberId = await userIdOf(MEMBER);
  otherId = await insertUser(OTHER, "次郎");
  spotId = await insertSpot({ createdBy: otherId });
  catchId = await insertCatch({ spotId, userId: otherId });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-FT-060: 通報を保存する", () => {
  it("釣果への通報（メモあり）は 201。行の spot_id は釣果の釣り場、status は open、reporter_id は自分", async () => {
    const before = Date.now();

    const response = await postReport(cookie, {
      targetType: "catch",
      targetId: catchId,
      reason: "illegal",
      memo: " 保護区の中です\r\n看板あり ",
    });

    expect(response.status).toBe(201);
    // 通報の ID も、通報したメンバーの情報も返さない（NFR-002 (4)）
    expect(await response.json()).toEqual({ status: "ok" });
    const rows = await reportRows();
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({
      target_type: "catch",
      target_id: catchId,
      spot_id: spotId,
      reason: "illegal",
      // 改行は \n に、前後の空白は取る（§4.2.1）
      memo: "保護区の中です\n看板あり",
      status: "open",
      reporter_id: memberId,
      handled_at: null,
      handled_by: null,
    });
    expect(row?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u);
    expect(row?.created_at).toBeGreaterThanOrEqual(before);
    expect(row?.created_at).toBeLessThanOrEqual(Date.now());
  });

  it("釣り場への通報（メモなし）は 201。spot_id はその釣り場、memo は空", async () => {
    const response = await postReport(cookie, {
      targetType: "spot",
      targetId: spotId,
      reason: "wrong_fee",
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ status: "ok" });
    const rows = await reportRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      target_type: "spot",
      target_id: spotId,
      spot_id: spotId,
      reason: "wrong_fee",
      memo: null,
      status: "open",
      reporter_id: memberId,
      handled_at: null,
      handled_by: null,
    });
  });

  it("メモ 200 文字（改行入り）・空白だけのメモ（空）・6 つの理由はどれも 201", async () => {
    const memo200 = `${"あ".repeat(100)}\n${"い".repeat(99)}`;
    const reasons = ["illegal", "wrong_fee", "danger", "abuse", "spam", "other"];
    for (const reason of reasons) {
      const response = await postReport(cookie, {
        targetType: "catch",
        targetId: catchId,
        reason,
        memo: memo200,
      });
      expect(response.status).toBe(201);
    }
    const blank = await postReport(cookie, {
      targetType: "spot",
      targetId: spotId,
      reason: "other",
      memo: " \u3000 ",
    });
    expect(blank.status).toBe(201);

    const rows = await reportRows();
    expect(rows.map((row) => row.reason).sort()).toEqual([...reasons, "other"].sort());
    expect(rows.filter((row) => row.memo === memo200)).toHaveLength(6);
    expect(rows.filter((row) => row.memo === null)).toHaveLength(1);
  });

  it("自分の投稿・同じ対象への 2 回目の通報も止めない（P-F11）", async () => {
    const mine = await insertCatch({ spotId, userId: memberId });

    expect(
      (await postReport(cookie, { targetType: "catch", targetId: mine, reason: "other" })).status,
    ).toBe(201);
    expect(
      (await postReport(cookie, { targetType: "catch", targetId: mine, reason: "other" })).status,
    ).toBe(201);
    expect(await countFeatureRows("report")).toBe(2);
  });
});

describe("UT-FT-061: 規則に合わない・対象がない通報は 400", () => {
  const valid = () => ({ targetType: "catch", targetId: catchId, reason: "illegal", memo: null });

  // 変える項目（undefined は項目なし）。対象の ID を使う行は関数で作る
  it.each([
    ["理由が foo", () => ({ reason: "foo" })],
    ["理由がない", () => ({ reason: undefined })],
    ["メモ 201 文字", () => ({ memo: "あ".repeat(201) })],
    ["メモにタブ", () => ({ memo: "a\tb" })],
    ["メモが数値", () => ({ memo: 1 })],
    ['targetType が "user"', () => ({ targetType: "user" })],
    ["targetType がない", () => ({ targetType: undefined })],
    ["targetId が UUID の形でない", () => ({ targetId: "abc" })],
    ["targetId が大文字の UUID", () => ({ targetId: catchId.toUpperCase() })],
    ["targetId がない", () => ({ targetId: undefined })],
  ] as const)("%s → 400 invalid_input。行が増えない", async (_label, change) => {
    const before = await featureRowsSnapshot();

    const response = await postReport(cookie, { ...valid(), ...change() });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it.each([
    ["読めない JSON", "{"],
    ["配列", "[]"],
    ["null", "null"],
  ])("本文が %s → 400 invalid_input", async (_label, body) => {
    const response = await postReport(cookie, body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await countFeatureRows("report")).toBe(0);
  });

  it("ない釣果・ない釣り場（UUID の形）→ 400。行が増えない", async () => {
    const missing = crypto.randomUUID();
    for (const targetType of ["catch", "spot"]) {
      const response = await postReport(cookie, { targetType, targetId: missing, reason: "spam" });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    }
    // 種類の違う対象（釣り場の ID で釣果への通報、釣果の ID で釣り場への通報）も、ないものと同じ
    expect(
      (await postReport(cookie, { targetType: "catch", targetId: spotId, reason: "spam" })).status,
    ).toBe(400);
    expect(
      (await postReport(cookie, { targetType: "spot", targetId: catchId, reason: "spam" })).status,
    ).toBe(400);
    expect(await countFeatureRows("report")).toBe(0);
  });

  it("非表示の釣果・非表示の釣り場の釣果・非表示の釣り場・消された釣果 → 400。行が増えない", async () => {
    const hiddenCatch = await insertCatch({
      spotId,
      userId: otherId,
      hiddenAt: new Date(),
      hiddenBy: otherId,
    });
    const hiddenSpot = await insertSpot({ hiddenAt: new Date() });
    const catchOnHiddenSpot = await insertCatch({ spotId: hiddenSpot, userId: otherId });
    const deletedCatch = await insertCatch({ spotId, userId: otherId });
    await env.DB.prepare("DELETE FROM catch_post WHERE id = ?").bind(deletedCatch).run();
    const before = await featureRowsSnapshot();

    const targets = [
      ["catch", hiddenCatch],
      ["catch", catchOnHiddenSpot],
      ["spot", hiddenSpot],
      ["catch", deletedCatch],
    ] as const;
    for (const [targetType, targetId] of targets) {
      const response = await postReport(cookie, { targetType, targetId, reason: "danger" });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    }
    expect(await featureRowsSnapshot()).toEqual(before);
  });
});
