import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminReportItem, AdminReportsResponse, MeResponse } from "../../shared/api";
import { fetchAdminReports, fetchMe, setCatchVisibility, setSpotVisibility } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { RequireAdmin, RequireAuth } from "../auth/RequireAuth";
import { AdminReportsPage } from "./AdminReportsPage";

// UT-FT-143: AdminReportsPage（SCR-14）・RequireAdmin（詳細設計 features.md §2.1 #55・#56・§4.6.5・§4.7.2・§6.2）。
// FR-030・FR-032・NFR-002。画面の API は偽物にする（API の実装に頼らない）
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchMe: vi.fn(),
  fetchAdminReports: vi.fn(),
  setCatchVisibility: vi.fn(),
  setSpotVisibility: vi.fn(),
}));

const mockedFetchMe = vi.mocked(fetchMe);
const mockedFetchReports = vi.mocked(fetchAdminReports);
const mockedSetCatch = vi.mocked(setCatchVisibility);
const mockedSetSpot = vi.mocked(setSpotVisibility);

const adminMe: MeResponse = { status: "ok", displayName: "運営", onboarded: true, isAdmin: true };
const memberMe: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

const spotA = { id: uuid(901), name: "Moalboal の桟橋" };
const spotB = { id: uuid(902), name: "Oslob の浜" };

function catchReport(n: number, overrides: Partial<AdminReportItem> = {}): AdminReportItem {
  return {
    id: uuid(n),
    targetType: "catch",
    targetId: uuid(100 + n),
    targetState: "visible",
    spotHidden: false,
    spot: spotA,
    catch: { caughtOn: "2026-12-27", species: null, body: null, authorName: "次郎" },
    reason: "illegal",
    memo: null,
    status: "open",
    reporterName: "太郎",
    createdAt: Date.UTC(2026, 11, 28, 1, 0) - n * 60_000,
    ...overrides,
  };
}

function spotReport(n: number, overrides: Partial<AdminReportItem> = {}): AdminReportItem {
  return catchReport(n, {
    targetType: "spot",
    targetId: spotA.id,
    catch: null,
    ...overrides,
  });
}

function response(reports: AdminReportItem[], nextCursor: string | null = null) {
  return { status: "ok", reports, nextCursor } satisfies AdminReportsResponse;
}

function renderPage(me: MeResponse) {
  mockedFetchMe.mockResolvedValue(me);
  render(
    <MemoryRouter initialEntries={["/admin/reports"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/admin/reports"
            element={
              <RequireAuth>
                <RequireAdmin>
                  <AdminReportsPage />
                </RequireAdmin>
              </RequireAuth>
            }
          />
          <Route path="/spots/:id" element={<p>spot page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

// 一覧の行（article）。読み終えるのを待ってから、すべての行を返す
async function rows(): Promise<HTMLElement[]> {
  await screen.findAllByRole("article");
  return screen.getAllByRole("article");
}

// 行の i 番目（ないときはテストを失敗にする）
function nth(list: HTMLElement[], index: number): HTMLElement {
  const element = list[index];
  if (element === undefined) {
    throw new Error(`row ${index} is missing`);
  }
  return element;
}

beforeEach(() => {
  // jsdom には IntersectionObserver がないので、ボタンだけの動き
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockedFetchMe.mockReset();
  mockedFetchReports.mockReset();
  mockedSetCatch.mockReset();
  mockedSetSpot.mockReset();
});

describe("UT-FT-143: AdminReportsPage と RequireAdmin", () => {
  it("メンバー（運営者でない）→ notFound の文言だけで、fetchAdminReports を呼ばない", async () => {
    renderPage(memberMe);

    expect(
      await screen.findByRole("heading", { level: 1, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "通報の一覧" })).not.toBeInTheDocument();
    expect(mockedFetchReports).not.toHaveBeenCalled();
  });

  it("運営者 → 一覧: 通報の日時・理由・メモ・通報したメンバー・対象の種類と状態の文字、釣り場へのリンク、釣果の中身", async () => {
    mockedFetchReports.mockResolvedValue(
      response([
        catchReport(1, {
          reason: "abuse",
          memo: "ひどい\n言葉です",
          reporterName: "太郎",
          // フィリピン時間の 2026-12-28 09:30
          createdAt: Date.UTC(2026, 11, 28, 1, 30),
          catch: { caughtOn: "2026-12-26", species: "アジ", body: "朝まずめ", authorName: null },
        }),
        spotReport(2, {
          reason: "wrong_fee",
          reporterName: null,
          targetState: "hidden",
          spotHidden: true,
        }),
      ]),
    );
    renderPage(adminMe);

    expect(
      await screen.findByRole("heading", { level: 1, name: "通報の一覧" }),
    ).toBeInTheDocument();
    const list = await rows();
    const first = nth(list, 0);
    const second = nth(list, 1);
    expect(mockedFetchReports).toHaveBeenCalledExactlyOnceWith(null);

    expect(within(first).getByRole("heading", { level: 2 })).toHaveTextContent(
      "釣果: Moalboal の桟橋",
    );
    expect(within(first).getByRole("link", { name: "Moalboal の桟橋" })).toHaveAttribute(
      "href",
      `/spots/${spotA.id}`,
    );
    expect(within(first).getByText("表示中")).toBeInTheDocument();
    expect(within(first).getByText("2026-12-28 09:30")).toBeInTheDocument();
    expect(within(first).getByText("誹謗中傷")).toBeInTheDocument();
    expect(within(first).getByText("メモ")).toBeInTheDocument();
    expect(within(first).getByText(/^ひどい/u)).toBeInTheDocument();
    expect(within(first).getByText("通報したメンバー").nextElementSibling).toHaveTextContent(
      "太郎",
    );
    expect(within(first).getByText("2026-12-26")).toBeInTheDocument();
    expect(within(first).getByText("アジ")).toBeInTheDocument();
    expect(within(first).getByText("朝まずめ")).toBeInTheDocument();
    expect(within(first).getByText("投稿したメンバー").nextElementSibling).toHaveTextContent(
      "退会したメンバー",
    );
    expect(within(first).getByRole("button", { name: "非表示にする" })).toBeInTheDocument();

    expect(within(second).getByRole("heading", { level: 2 })).toHaveTextContent(
      "釣り場: Moalboal の桟橋",
    );
    expect(within(second).getByText("非表示")).toBeInTheDocument();
    expect(within(second).getByText("料金の誤り")).toBeInTheDocument();
    expect(within(second).queryByText("メモ")).not.toBeInTheDocument();
    expect(within(second).getByText("通報したメンバー").nextElementSibling).toHaveTextContent(
      "退会したメンバー",
    );
    // 釣り場への通報には「釣り場が非表示」の印を出さない（状態の「非表示」で分かる）。釣果の中身もない
    expect(within(second).queryByText("釣り場が非表示")).not.toBeInTheDocument();
    expect(within(second).queryByText("釣った日")).not.toBeInTheDocument();
    expect(within(second).getByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
  });

  it("中身が空の釣果（種類・本文なし）は、その項目を出さない", async () => {
    mockedFetchReports.mockResolvedValue(response([catchReport(1)]));
    renderPage(adminMe);

    const list = await rows();
    const row = nth(list, 0);
    expect(within(row).getByText("釣った日")).toBeInTheDocument();
    expect(within(row).queryByText("魚の種類")).not.toBeInTheDocument();
    expect(within(row).queryByText("本文")).not.toBeInTheDocument();
  });

  it("削除済みの釣果への通報には切り替えがなく、釣果の中身も出さない", async () => {
    mockedFetchReports.mockResolvedValue(
      response([catchReport(1, { targetState: "deleted", catch: null })]),
    );
    renderPage(adminMe);

    const list = await rows();
    const row = nth(list, 0);
    expect(within(row).getByText("削除済み")).toBeInTheDocument();
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row).queryByText("釣った日")).not.toBeInTheDocument();
  });

  it("targetState: visible・spotHidden: true の釣果への通報は「非表示にする」と「釣り場が非表示」", async () => {
    mockedFetchReports.mockResolvedValue(response([catchReport(1, { spotHidden: true })]));
    renderPage(adminMe);

    const list = await rows();
    const row = nth(list, 0);
    expect(within(row).getByText("表示中")).toBeInTheDocument();
    expect(within(row).getByText("釣り場が非表示")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "非表示にする" })).toBeInTheDocument();
  });

  it("釣果を非表示にすると、同じ釣果への通報の行がそろって「非表示」になる（ほかの釣果の行は変わらない）。解除で戻る", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockResolvedValue();
    const sameTarget = uuid(500);
    mockedFetchReports.mockResolvedValue(
      response([
        catchReport(1, { targetId: sameTarget }),
        catchReport(2),
        catchReport(3, { targetId: sameTarget }),
      ]),
    );
    renderPage(adminMe);
    const list = await rows();
    const first = nth(list, 0);
    const other = nth(list, 1);
    const third = nth(list, 2);

    await user.click(within(first).getByRole("button", { name: "非表示にする" }));

    expect(await within(third).findByText("非表示")).toBeInTheDocument();
    expect(mockedSetCatch).toHaveBeenCalledExactlyOnceWith(sameTarget, true);
    expect(within(first).getByText("非表示")).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "表示に戻す" })).toHaveFocus();
    expect(within(third).getByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(within(other).getByText("表示中")).toBeInTheDocument();
    expect(mockedSetSpot).not.toHaveBeenCalled();

    await user.click(within(third).getByRole("button", { name: "表示に戻す" }));

    expect(await within(first).findByText("表示中")).toBeInTheDocument();
    expect(mockedSetCatch).toHaveBeenLastCalledWith(sameTarget, false);
    expect(within(third).getByText("表示中")).toBeInTheDocument();
  });

  it("釣り場を非表示にすると、その釣り場への通報の行がそろって「非表示」、その釣り場の釣果への通報の行に「釣り場が非表示」が出る（ほかの釣り場は変わらない）", async () => {
    const user = userEvent.setup();
    mockedSetSpot.mockResolvedValue();
    mockedFetchReports.mockResolvedValue(
      response([
        spotReport(1),
        catchReport(2),
        spotReport(3),
        catchReport(4, { spot: spotB }),
        spotReport(5, { targetId: spotB.id, spot: spotB }),
      ]),
    );
    renderPage(adminMe);
    const list = await rows();
    const spotRow = nth(list, 0);
    const catchRow = nth(list, 1);
    const spotRow2 = nth(list, 2);
    const otherCatchRow = nth(list, 3);
    const otherSpotRow = nth(list, 4);

    await user.click(within(spotRow).getByRole("button", { name: "非表示にする" }));

    expect(await within(spotRow2).findByText("非表示")).toBeInTheDocument();
    expect(mockedSetSpot).toHaveBeenCalledExactlyOnceWith(spotA.id, true);
    expect(within(spotRow).getByText("非表示")).toBeInTheDocument();
    // 釣果そのものは表示中のまま。印で、メンバーに見えていないことを示す
    expect(within(catchRow).getByText("表示中")).toBeInTheDocument();
    expect(within(catchRow).getByText("釣り場が非表示")).toBeInTheDocument();
    expect(within(catchRow).getByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(within(otherCatchRow).queryByText("釣り場が非表示")).not.toBeInTheDocument();
    expect(within(otherSpotRow).getByText("表示中")).toBeInTheDocument();

    await user.click(within(spotRow2).getByRole("button", { name: "表示に戻す" }));

    expect(await within(spotRow).findByText("表示中")).toBeInTheDocument();
    expect(mockedSetSpot).toHaveBeenLastCalledWith(spotA.id, false);
    expect(within(catchRow).queryByText("釣り場が非表示")).not.toBeInTheDocument();
  });

  it("切り替えのあとに読んだ続きの行にも、切り替えた状態を効かせる", async () => {
    const user = userEvent.setup();
    mockedSetSpot.mockResolvedValue();
    mockedFetchReports
      .mockResolvedValueOnce(response([spotReport(1)], "cursor-1"))
      .mockResolvedValueOnce(response([catchReport(2), spotReport(3)]));
    renderPage(adminMe);
    const list = await rows();
    const first = nth(list, 0);
    await user.click(within(first).getByRole("button", { name: "非表示にする" }));
    await within(first).findByText("非表示");

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    await screen.findByText("釣り場が非表示");
    const after = screen.getAllByRole("article");
    const catchRow = nth(after, 1);
    const spotRow = nth(after, 2);
    expect(mockedFetchReports).toHaveBeenLastCalledWith("cursor-1");
    expect(within(catchRow).getByText("釣り場が非表示")).toBeInTheDocument();
    expect(within(spotRow).getByText("非表示")).toBeInTheDocument();
  });

  it("0 件なら「通報はありません。」", async () => {
    mockedFetchReports.mockResolvedValue(response([]));
    renderPage(adminMe);

    expect(await screen.findByText("通報はありません。")).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
  });

  it("「もっと見る」で続きの 20 件を読み、下に足す", async () => {
    const user = userEvent.setup();
    const first = Array.from({ length: 20 }, (_, i) => catchReport(i + 1));
    const next = Array.from({ length: 20 }, (_, i) => catchReport(i + 21));
    mockedFetchReports
      .mockResolvedValueOnce(response(first, "cursor-20"))
      .mockResolvedValueOnce(response(next));
    renderPage(adminMe);
    expect(await rows()).toHaveLength(20);
    expect(screen.queryByText("通報はありません。")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    await waitFor(() => {
      expect(screen.getAllByRole("article")).toHaveLength(40);
    });
    expect(mockedFetchReports).toHaveBeenLastCalledWith("cursor-20");
    expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
  });

  it("読めなかったら「読み込めませんでした。」（0 件の文言は出さない）", async () => {
    mockedFetchReports.mockRejectedValue(new TypeError("network"));
    renderPage(adminMe);

    expect(await screen.findByText("読み込めませんでした。")).toBeInTheDocument();
    expect(screen.queryByText("通報はありません。")).not.toBeInTheDocument();
  });
});
