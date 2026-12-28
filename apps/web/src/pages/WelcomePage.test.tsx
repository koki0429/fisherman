import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, submitOnboarding } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { RequireAuth } from "../auth/RequireAuth";
import { WelcomePage } from "./WelcomePage";

// UT-AU-112〜115（SCR-03 はじめての設定）。詳細設計 auth.md §3.4・§4.6・§6.2
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  submitOnboarding: vi.fn(),
}));

const mockedSubmit = vi.mocked(submitOnboarding);

const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };
const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

// /api/me の応答を呼ばれた順に返す（最後のものを繰り返す）
function stubMe(...bodies: object[]) {
  let calls = 0;
  const fetchFn = vi.fn<typeof fetch>(() => {
    const body = bodies[Math.min(calls, bodies.length - 1)];
    calls += 1;
    return Promise.resolve(Response.json(body));
  });
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

function PathProbe() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderWelcome() {
  render(
    <MemoryRouter initialEntries={["/welcome"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/" element={<p>home page</p>} />
          <Route
            path="/welcome"
            element={
              <RequireAuth>
                <WelcomePage />
              </RequireAuth>
            }
          />
        </Routes>
        <PathProbe />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

// 同意前の利用者で SCR-03 を開き、出るまで待つ
async function openWelcome(...meAfter: object[]) {
  const fetchFn = stubMe(onboardingMe, ...meAfter);
  renderWelcome();
  await screen.findByRole("heading", { name: "はじめての設定" });
  return fetchFn;
}

function checkbox() {
  return screen.getByRole("checkbox", { name: "利用規約とプライバシーポリシーに同意します" });
}

function nameInput() {
  return screen.getByRole("textbox", { name: "表示名" });
}

function submitButton() {
  return screen.getByRole("button", { name: "はじめる" });
}

// 同意にチェックを入れ、表示名を入れて「はじめる」を押す
async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, name: string) {
  if (!(checkbox() as HTMLInputElement).checked) {
    await user.click(checkbox());
  }
  await user.clear(nameInput());
  if (name !== "") {
    // 制御文字などは 1 文字ずつの入力では入らないので、貼り付けで入れる
    await user.click(nameInput());
    await user.paste(name);
  }
  await user.click(submitButton());
}

// 送っている間に失敗させる。押せない間にフォーカスが外れた状態（ブラウザは押せなくなったボタンから
// フォーカスを外すが、jsdom は外さない）を作ってから失敗させ、フォーカスが戻ることを確かめられるようにする
async function submitAndFail(user: ReturnType<typeof userEvent.setup>, error: unknown) {
  let reject!: (reason: unknown) => void;
  const pending = new Promise<void>((_resolve, rej) => {
    reject = rej;
  });
  mockedSubmit.mockReturnValueOnce(pending);
  await fillAndSubmit(user, "太郎");
  expect(submitButton()).toBeDisabled();
  act(() => {
    submitButton().blur();
  });
  expect(submitButton()).not.toHaveFocus();
  await act(async () => {
    reject(error);
    await pending.catch(() => undefined);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  mockedSubmit.mockReset();
});

describe("WelcomePage", () => {
  it("shows the lead, the agreement, the display name field and its help", async () => {
    await openWelcome();

    expect(
      screen.getByText(
        "はじめに、利用規約とプライバシーポリシーをお読みのうえ同意し、投稿に表示する名前を決めてください。",
      ),
    ).toBeInTheDocument();
    expect(checkbox()).not.toBeChecked();
    expect(nameInput()).toHaveValue("");
    // maxLength は使わない（§4.6）
    expect(nameInput()).not.toHaveAttribute("maxlength");
    expect(nameInput()).toHaveAccessibleDescription(
      "1〜20 文字。投稿に表示されます。Google の名前は使いません",
    );
    expect(nameInput()).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // 失敗する前は、ボタンに説明を付けない
    expect(submitButton()).not.toHaveAttribute("aria-describedby");
  });

  // UT-AU-112
  it("cannot be sent until the agreement is checked, then sends and moves to /", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockResolvedValue(undefined);
    const fetchFn = await openWelcome(memberMe);

    expect(submitButton()).toBeDisabled();
    await user.type(nameInput(), " 太郎 ");
    expect(submitButton()).toBeDisabled();
    await user.click(checkbox());
    expect(submitButton()).toBeEnabled();
    await user.click(submitButton());

    expect(await screen.findByText("home page")).toBeInTheDocument();
    expect(pathOf()).toBe("/");
    // 送るのは trim() のあとの値
    expect(mockedSubmit).toHaveBeenCalledTimes(1);
    expect(mockedSubmit).toHaveBeenCalledWith({ acceptTerms: true, displayName: "太郎" });
    // 送ったあとに /api/me を読み直す（表示のときの 1 回 + 読み直しの 1 回）
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls.map(([path]) => path)).toEqual(["/api/me", "/api/me"]);
  });

  it("does not send when Enter is pressed in the name field without the agreement", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockResolvedValue(undefined);
    await openWelcome();

    await user.type(nameInput(), "太郎{Enter}");

    // 押せないボタンしかないフォームは、Enter では送られない
    expect(mockedSubmit).not.toHaveBeenCalled();
    expect(pathOf()).toBe("/welcome");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(nameInput()).toHaveValue("太郎");

    // 同意にチェックを入れたあとなら、同じ Enter で送られる（上の確認が Enter の効かない環境のせいではないこと）
    await user.click(checkbox());
    await user.type(nameInput(), "{Enter}");
    expect(mockedSubmit).toHaveBeenCalledTimes(1);
    expect(mockedSubmit).toHaveBeenCalledWith({ acceptTerms: true, displayName: "太郎" });
  });

  it("unchecking the agreement disables the button again", async () => {
    const user = userEvent.setup();
    await openWelcome();

    await user.click(checkbox());
    expect(submitButton()).toBeEnabled();
    await user.click(checkbox());

    expect(submitButton()).toBeDisabled();
  });

  it("disables the button while sending", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockReturnValue(new Promise<void>(() => undefined));
    await openWelcome();

    await fillAndSubmit(user, "太郎");
    await user.click(submitButton());

    expect(submitButton()).toBeDisabled();
    expect(mockedSubmit).toHaveBeenCalledTimes(1);
  });

  // UT-AU-113（画面での確認。送らない）
  it.each([
    ["empty", "", "表示名を入力してください。"],
    ["spaces only", "\u3000 ", "表示名を入力してください。"],
    // 入力欄（type="text"）は改行を取り除くので、同じ制御文字（Cc）のタブで確かめる
    ["a control character", "太\t郎", "改行や、文字の向きを変える記号などは使えません"],
    ["a direction mark", "a\u202Eb", "改行や、文字の向きを変える記号などは使えません"],
    ["21 characters", "a".repeat(21), "表示名は 20 文字までです。"],
    [
      "too many bytes",
      FAMILY.repeat(4),
      "表示名が長すぎます。絵文字などは 1 文字でも長く数えることがあります。",
    ],
  ])("shows the message for %s and does not send", async (_name, value, message) => {
    const user = userEvent.setup();
    await openWelcome();

    await fillAndSubmit(user, value);

    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(nameInput()).toHaveAttribute("aria-invalid", "true");
    expect(nameInput()).toHaveAccessibleDescription(
      `1〜20 文字。投稿に表示されます。Google の名前は使いません ${message}`,
    );
    expect(mockedSubmit).not.toHaveBeenCalled();
    expect(pathOf()).toBe("/welcome");
    expect(submitButton()).toBeEnabled();
  });

  it("clears the message of the field once the name is valid", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockReturnValue(new Promise<void>(() => undefined));
    await openWelcome();

    await fillAndSubmit(user, "a".repeat(21));
    expect(screen.getByRole("alert")).toHaveTextContent("表示名は 20 文字までです。");
    await fillAndSubmit(user, "a".repeat(20));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(nameInput()).toHaveAttribute("aria-invalid", "false");
    expect(mockedSubmit).toHaveBeenCalledWith({ acceptTerms: true, displayName: "a".repeat(20) });
  });

  // UT-AU-113（サーバーの 400）
  it("shows errorInvalidInput when the server returns 400, and can be sent again", async () => {
    const user = userEvent.setup();
    await openWelcome();

    await submitAndFail(user, new ApiError(400, "invalid_input"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "入力の内容を確かめて、もう一度お試しください。",
    );
    expect(pathOf()).toBe("/welcome");
    expect(submitButton()).toBeEnabled();
    // 押せる状態に戻ったボタンにフォーカスを戻し、文言をボタンの説明にする（§4.6）
    expect(submitButton()).toHaveFocus();
    expect(submitButton()).toHaveAccessibleDescription(
      "入力の内容を確かめて、もう一度お試しください。",
    );
    // 入力の欄の規則の文言ではない
    expect(nameInput()).toHaveAttribute("aria-invalid", "false");

    // もう一度送ると、前の文言を消し、ボタンの説明も外す
    mockedSubmit.mockReturnValue(new Promise<void>(() => undefined));
    await user.click(submitButton());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(submitButton()).not.toHaveAttribute("aria-describedby");
    expect(mockedSubmit).toHaveBeenCalledTimes(2);
  });

  // UT-AU-113（サーバーの 409: 既に同意済み）
  it("reads /api/me again and moves to / when the server returns 409", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockRejectedValue(new ApiError(409, "conflict"));
    const fetchFn = await openWelcome(memberMe);

    await fillAndSubmit(user, "太郎");

    expect(await screen.findByText("home page")).toBeInTheDocument();
    expect(pathOf()).toBe("/");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  // 後からの 401 は handleApiError（§4.6）で /login へ
  it("moves to /login when the server returns 401", async () => {
    const user = userEvent.setup();
    mockedSubmit.mockRejectedValue(new ApiError(401, "unauthorized"));
    await openWelcome();

    await fillAndSubmit(user, "太郎");

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });

  it.each([
    ["a 500 response", new ApiError(500, "internal")],
    ["a 403 response that is not onboarding_required", new ApiError(403, "forbidden")],
    ["a network failure", new TypeError("Failed to fetch")],
  ])("shows errorUnknown for %s and stays", async (_name, error) => {
    const user = userEvent.setup();
    await openWelcome();

    await submitAndFail(user, error);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
    expect(pathOf()).toBe("/welcome");
    expect(submitButton()).toBeEnabled();
    expect(submitButton()).toHaveFocus();
    expect(submitButton()).toHaveAccessibleDescription(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
    expect(nameInput()).toHaveValue("太郎");
  });

  // UT-AU-114
  it("opens the terms and the privacy policy in a new tab", async () => {
    await openWelcome();

    for (const [name, href] of [
      ["利用規約", "/terms"],
      ["プライバシーポリシー", "/privacy"],
    ] as const) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  // UT-AU-115
  it("moves to / when already onboarded", async () => {
    stubMe(memberMe);

    renderWelcome();

    expect(await screen.findByText("home page")).toBeInTheDocument();
    expect(pathOf()).toBe("/");
    expect(screen.queryByRole("heading", { name: "はじめての設定" })).not.toBeInTheDocument();
  });

  it("moves to /login when signed out (RequireAuth)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() =>
        Promise.resolve(Response.json({ status: "error", code: "unauthorized" }, { status: 401 })),
      ),
    );

    renderWelcome();

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });
});
