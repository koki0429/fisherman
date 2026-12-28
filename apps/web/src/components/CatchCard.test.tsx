import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatchItem, MeResponse } from "../../shared/api";
import { createReport, fetchMe, setCatchVisibility } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { RequireAuth } from "../auth/RequireAuth";
import { CatchCard } from "./CatchCard";

// UT-FT-141（CatchCard の F9 の変更）。詳細設計 features.md §2.1 #35・§4.7.2・§6.2。FR-030・FR-032
// 削除と表示の UT は TimelinePage.test.tsx（UT-FT-111・112）。画面の API は偽物にする
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchMe: vi.fn(),
  createReport: vi.fn(),
  setCatchVisibility: vi.fn(),
}));

const mockedFetchMe = vi.mocked(fetchMe);
const mockedCreateReport = vi.mocked(createReport);
const mockedSetCatch = vi.mocked(setCatchVisibility);

const adminMe: MeResponse = { status: "ok", displayName: "運営", onboarded: true, isAdmin: true };
const memberMe: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };

const catchId = "00000000-0000-4000-8000-000000000001";

function catchItem(overrides: Partial<CatchItem> = {}): CatchItem {
  return {
    id: catchId,
    spot: { id: "00000000-0000-4000-8000-0000000000a1", name: "Moalboal の桟橋" },
    authorName: "次郎",
    caughtOn: "2026-12-27",
    species: null,
    sizeText: null,
    count: null,
    body: null,
    createdAt: Date.UTC(2026, 11, 27),
    isMine: false,
    hidden: false,
    spotHidden: false,
    ...overrides,
  };
}

async function renderCard(me: MeResponse, item: CatchItem) {
  mockedFetchMe.mockResolvedValue(me);
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/"
            element={
              <RequireAuth>
                <CatchCard item={item} onRemoved={vi.fn()} />
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  return screen.findByRole("article");
}

afterEach(() => {
  mockedFetchMe.mockReset();
  mockedCreateReport.mockReset();
  mockedSetCatch.mockReset();
});

describe("UT-FT-141: CatchCard の通報と非表示の切り替え", () => {
  it("メンバー: 他人の投稿には「通報」を出し、非表示の切り替えと印は出さない", async () => {
    const card = await renderCard(memberMe, catchItem());

    expect(within(card).getByRole("button", { name: "通報" })).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "非表示にする" })).not.toBeInTheDocument();
    expect(within(card).queryByText("非表示")).not.toBeInTheDocument();
    expect(within(card).queryByText("釣り場が非表示")).not.toBeInTheDocument();
  });

  it("「通報」には、釣果を通報することの説明が付く（釣り場の「通報」と読み分ける）", async () => {
    const card = await renderCard(memberMe, catchItem());

    expect(within(card).getByRole("button", { name: "通報" })).toHaveAccessibleDescription(
      "この釣果を通報します。",
    );
  });

  it.each([
    ["hidden: true", { hidden: true }],
    ["spotHidden: true", { spotHidden: true }],
    ["両方", { hidden: true, spotHidden: true }],
  ])(
    "運営者: 非表示の釣果（%s）には「通報」を出さない（API-050 が 400 のため）",
    async (_label, overrides) => {
      const card = await renderCard(adminMe, catchItem(overrides));

      expect(
        within(card).getByRole("button", { name: /^(非表示にする|表示に戻す)$/ }),
      ).toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "通報" })).not.toBeInTheDocument();
    },
  );

  it("運営者: 表示中の他人の釣果には「通報」を出し、非表示にしたら消え、表示に戻したらまた出す", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockResolvedValue();
    const card = await renderCard(adminMe, catchItem());
    expect(within(card).getByRole("button", { name: "通報" })).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "非表示にする" }));

    expect(await within(card).findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "通報" })).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "表示に戻す" }));

    expect(await within(card).findByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "通報" })).toBeInTheDocument();
  });

  it("メンバー: 自分の投稿には「通報」を出さない（「削除」だけ）", async () => {
    const card = await renderCard(memberMe, catchItem({ isMine: true }));

    expect(within(card).queryByRole("button", { name: "通報" })).not.toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "削除" })).toBeInTheDocument();
  });

  it("他人の投稿の「通報」から、この釣果を通報できる", async () => {
    const user = userEvent.setup();
    mockedCreateReport.mockResolvedValue();
    const card = await renderCard(memberMe, catchItem());

    await user.click(within(card).getByRole("button", { name: "通報" }));
    const dialog = within(card).getByRole("dialog", { name: "通報する" });
    await user.click(within(dialog).getByRole("radio", { name: "違法の疑い" }));
    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await within(card).findByText("通報しました。運営者が確認します。")).toBeInTheDocument();
    expect(mockedCreateReport).toHaveBeenCalledExactlyOnceWith({
      targetType: "catch",
      targetId: catchId,
      reason: "illegal",
      memo: null,
    });
  });

  it("運営者: 自分の投稿にも切り替えを出す（通報は出さない）", async () => {
    const card = await renderCard(adminMe, catchItem({ isMine: true }));

    expect(within(card).getByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "通報" })).not.toBeInTheDocument();
  });

  it("運営者: hidden: true → 「非表示」の印と「表示に戻す」。押すと setCatchVisibility(id, false) で印が消える", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockResolvedValue();
    const card = await renderCard(adminMe, catchItem({ hidden: true }));

    expect(within(card).getByText("非表示")).toBeInTheDocument();
    expect(within(card).queryByText("釣り場が非表示")).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "表示に戻す" }));

    expect(await within(card).findByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(mockedSetCatch).toHaveBeenCalledExactlyOnceWith(catchId, false);
    expect(within(card).queryByText("非表示")).not.toBeInTheDocument();
  });

  it("運営者: hidden: false・spotHidden: true → 「釣り場が非表示」の印と「非表示にする」。押すと setCatchVisibility(id, true)", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockResolvedValue();
    const card = await renderCard(adminMe, catchItem({ spotHidden: true }));

    expect(within(card).getByText("釣り場が非表示")).toBeInTheDocument();
    expect(within(card).queryByText("非表示")).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "非表示にする" }));

    expect(await within(card).findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(mockedSetCatch).toHaveBeenCalledExactlyOnceWith(catchId, true);
    // 両方の印が出る
    expect(within(card).getByText("非表示")).toBeInTheDocument();
    expect(within(card).getByText("釣り場が非表示")).toBeInTheDocument();
  });
});
