import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeResponse } from "../../shared/api";
import type { ReportTargetType } from "../../shared/domain";
import { ApiError, fetchMe, setCatchVisibility, setSpotVisibility } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { RequireAuth } from "../auth/RequireAuth";
import { VisibilityToggle } from "./VisibilityToggle";

// UT-FT-142: VisibilityToggle（詳細設計 features.md §2.1 #54・§4.7.2・§6.2）。FR-032
// 画面の API は偽物にする（API の実装に頼らない）。運営者かは /api/me（fetchMe）の偽物で決める
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchMe: vi.fn(),
  setCatchVisibility: vi.fn(),
  setSpotVisibility: vi.fn(),
}));

const mockedFetchMe = vi.mocked(fetchMe);
const mockedSetCatch = vi.mocked(setCatchVisibility);
const mockedSetSpot = vi.mocked(setSpotVisibility);

const adminMe: MeResponse = { status: "ok", displayName: "運営", onboarded: true, isAdmin: true };
const memberMe: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const targetId = "00000000-0000-4000-8000-000000000001";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// 切り替えた結果を親の状態にして、もう一度渡す（画面と同じ使い方）
function Harness({ targetType, initial }: { targetType: ReportTargetType; initial: boolean }) {
  const [hidden, setHidden] = useState(initial);
  return (
    <>
      <output data-testid="hidden">{String(hidden)}</output>
      <VisibilityToggle
        targetType={targetType}
        targetId={targetId}
        hidden={hidden}
        onChange={setHidden}
      />
    </>
  );
}

async function renderToggle(
  me: MeResponse | null,
  targetType: ReportTargetType = "catch",
  initial = false,
) {
  const content = <Harness targetType={targetType} initial={initial} />;
  if (me === null) {
    // /api/me を読む前（state が unknown）
    render(
      <MemoryRouter>
        <AuthProvider>{content}</AuthProvider>
      </MemoryRouter>,
    );
    return;
  }
  mockedFetchMe.mockResolvedValue(me);
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<RequireAuth>{content}</RequireAuth>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByTestId("hidden")).toBeInTheDocument();
}

function hiddenValue() {
  return screen.getByTestId("hidden").textContent;
}

afterEach(() => {
  mockedFetchMe.mockReset();
  mockedSetCatch.mockReset();
  mockedSetSpot.mockReset();
});

describe("UT-FT-142: VisibilityToggle", () => {
  it("運営者でないメンバーと、/api/me を読む前には何も出さない", async () => {
    await renderToggle(memberMe);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("/api/me を読む前（ログインの状態が分からない）には何も出さない", async () => {
    await renderToggle(null);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("釣果を非表示にする → setCatchVisibility(id, true) → 「表示に戻す」に変わる → 解除で「非表示にする」", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockResolvedValue();
    await renderToggle(adminMe, "catch", false);

    await user.click(screen.getByRole("button", { name: "非表示にする" }));

    expect(await screen.findByRole("button", { name: "表示に戻す" })).toHaveFocus();
    expect(mockedSetCatch).toHaveBeenCalledExactlyOnceWith(targetId, true);
    expect(hiddenValue()).toBe("true");

    await user.click(screen.getByRole("button", { name: "表示に戻す" }));

    expect(await screen.findByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(mockedSetCatch).toHaveBeenLastCalledWith(targetId, false);
    expect(hiddenValue()).toBe("false");
    expect(mockedSetSpot).not.toHaveBeenCalled();
  });

  it("釣り場は setSpotVisibility で切り替える（非表示の釣り場は「表示に戻す」から）", async () => {
    const user = userEvent.setup();
    mockedSetSpot.mockResolvedValue();
    await renderToggle(adminMe, "spot", true);

    await user.click(screen.getByRole("button", { name: "表示に戻す" }));

    expect(await screen.findByRole("button", { name: "非表示にする" })).toBeInTheDocument();
    expect(mockedSetSpot).toHaveBeenCalledExactlyOnceWith(targetId, false);
    expect(mockedSetCatch).not.toHaveBeenCalled();
  });

  it("送っている間は押せない。終わったら押せる", async () => {
    const user = userEvent.setup();
    const pending = deferred<undefined>();
    mockedSetCatch.mockReturnValue(pending.promise.then(() => undefined));
    await renderToggle(adminMe);

    await user.click(screen.getByRole("button", { name: "非表示にする" }));

    expect(screen.getByRole("button", { name: "非表示にする" })).toBeDisabled();
    await act(async () => {
      pending.resolve(undefined);
      await pending.promise;
    });
    expect(screen.getByRole("button", { name: "表示に戻す" })).toBeEnabled();
  });

  it.each([
    [
      "5xx",
      new ApiError(500, "internal"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
    [
      "通信の失敗",
      new TypeError("network"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
    ["404", new ApiError(404, "not_found"), "見つかりません。"],
    ["403", new ApiError(403, "forbidden"), "この操作はできません。"],
  ])("%s → 文言を出し、状態は元のまま。もう一度押せる", async (_label, error, message) => {
    const user = userEvent.setup();
    mockedSetCatch.mockRejectedValue(error);
    await renderToggle(adminMe);

    await user.click(screen.getByRole("button", { name: "非表示にする" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    const button = screen.getByRole("button", { name: "非表示にする" });
    expect(button).toBeEnabled();
    expect(button).toHaveAccessibleDescription(message);
    expect(hiddenValue()).toBe("false");

    // もう一度押して成功したら、文言を消す
    mockedSetCatch.mockResolvedValue();
    await user.click(button);
    expect(await screen.findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("401 → /login", async () => {
    const user = userEvent.setup();
    mockedSetCatch.mockRejectedValue(new ApiError(401, "unauthorized"));
    await renderToggle(adminMe);

    await user.click(screen.getByRole("button", { name: "非表示にする" }));

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });
});
