import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createSpot } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { SpotNewPage } from "./SpotNewPage";

// UT-FT-132: SCR-08 釣り場の登録（詳細設計 features.md §3.1・§4.2.2・§4.7.2・§6.2）。
// 地図の画面（F7）がまだないので、緯度・経度は入力欄（?lat=&lng= が初めの値）にした（§11 の 34）
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  createSpot: vi.fn(),
}));

const mockedCreateSpot = vi.mocked(createSpot);

const positionHelp =
  "地図で選んだ位置が入ります。直接入力するときは、数で入力してください（例: 緯度 10.3157、経度 123.8854）。";

const newId = "00000000-0000-4000-8000-000000000123";

let navigate!: NavigateFunction;

function Probe() {
  const location = useLocation();
  const navigateFn = useNavigate();
  useEffect(() => {
    navigate = navigateFn;
  });
  return <output data-testid="path">{`${location.pathname}${location.search}`}</output>;
}

function renderPage(path = "/spots/new") {
  render(
    <MemoryRouter initialEntries={["/start", path]} initialIndex={1}>
      <AuthProvider>
        <Probe />
        <Routes>
          <Route path="/spots/new" element={<SpotNewPage />} />
          <Route path="/spots/:id" element={<p>spot page</p>} />
          <Route path="/start" element={<p>start page</p>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  return {
    lat: screen.getByRole("textbox", { name: "緯度" }),
    lng: screen.getByRole("textbox", { name: "経度" }),
    name: screen.getByRole("textbox", { name: "釣り場の名前" }),
    submit: screen.getByRole("button", { name: "登録する" }),
  };
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

function change(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } });
}

afterEach(() => {
  mockedCreateSpot.mockReset();
});

describe("UT-FT-132: SpotNewPage", () => {
  it("?lat=&lng= を位置の初めの値にし、名前を入れて登録すると 201 → /spots/:id（replace）", async () => {
    const user = userEvent.setup();
    mockedCreateSpot.mockResolvedValue({ status: "ok", id: newId });
    const fields = renderPage("/spots/new?lat=9.9426&lng=123.3962");

    expect(screen.getByRole("heading", { level: 1, name: "釣り場の登録" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "位置（緯度・経度）" })).toBeInTheDocument();
    expect(fields.lat).toHaveValue("9.9426");
    expect(fields.lng).toHaveValue("123.3962");
    expect(fields.lat).toHaveAttribute("inputMode", "decimal");
    expect(fields.lat).toHaveAccessibleDescription(positionHelp);
    expect(fields.lng).toHaveAccessibleDescription(positionHelp);
    expect(fields.name).toHaveAccessibleDescription("50 文字まで");
    expect(fields.name).not.toHaveAttribute("maxLength");
    expect(fields.name).not.toHaveAttribute("aria-describedby", expect.stringContaining("error"));

    await user.type(fields.name, "  Moalboal の桟橋 ");
    await user.click(fields.submit);

    // 名前は trim() のあと、緯度・経度は数にして小数 6 桁に丸めたもの
    expect(mockedCreateSpot).toHaveBeenCalledExactlyOnceWith({
      name: "Moalboal の桟橋",
      lat: 9.9426,
      lng: 123.3962,
    });
    expect(await screen.findByText("spot page")).toBeInTheDocument();
    expect(pathOf()).toBe(`/spots/${newId}`);
    // replace なので、戻ると登録の画面ではなく、その前の画面
    await act(async () => {
      await navigate(-1);
    });
    expect(pathOf()).toBe("/start");
  });

  it("緯度・経度を直接入力でき、小数 6 桁に丸めて送る（負の数も）", async () => {
    const user = userEvent.setup();
    mockedCreateSpot.mockResolvedValue({ status: "ok", id: newId });
    const fields = renderPage();

    expect(fields.lat).toHaveValue("");
    expect(fields.lng).toHaveValue("");
    change(fields.lat, " -10.12345678 ");
    change(fields.lng, "123");
    change(fields.name, "桟橋");
    await user.click(fields.submit);

    expect(mockedCreateSpot).toHaveBeenCalledExactlyOnceWith({
      name: "桟橋",
      lat: -10.123457,
      lng: 123,
    });
  });

  it.each([
    [
      "なし",
      "",
      "",
      "緯度は −90〜90 の数で入力してください。",
      "経度は −180〜180 の数で入力してください。",
    ],
    [
      "abc",
      "abc",
      "1e2",
      "緯度は −90〜90 の数で入力してください。",
      "経度は −180〜180 の数で入力してください。",
    ],
    [
      "範囲の外",
      "91",
      "-180.000001",
      "緯度は −90〜90 の数で入力してください。",
      "経度は −180〜180 の数で入力してください。",
    ],
    [
      "16 進",
      "0x10",
      "+1",
      "緯度は −90〜90 の数で入力してください。",
      "経度は −180〜180 の数で入力してください。",
    ],
  ])(
    "位置が %s → 項目の下に理由を出し、最初のだめな項目（緯度）にフォーカス。送らない",
    async (_label, lat, lng, latMessage, lngMessage) => {
      const user = userEvent.setup();
      const fields = renderPage();
      change(fields.lat, lat);
      change(fields.lng, lng);
      change(fields.name, "桟橋");

      await user.click(fields.submit);

      expect(fields.lat).toHaveAttribute("aria-invalid", "true");
      expect(fields.lat).toHaveAccessibleDescription(`${positionHelp} ${latMessage}`);
      expect(fields.lng).toHaveAccessibleDescription(`${positionHelp} ${lngMessage}`);
      expect(fields.name).toHaveAttribute("aria-invalid", "false");
      expect(fields.lat).toHaveFocus();
      expect(mockedCreateSpot).not.toHaveBeenCalled();
    },
  );

  it("経度だけがだめ → 経度の下にだけ理由を出し、経度にフォーカス。送らない", async () => {
    const user = userEvent.setup();
    const fields = renderPage();
    change(fields.lat, "10.3157");
    change(fields.lng, "180.5");
    change(fields.name, "桟橋");

    await user.click(fields.submit);

    expect(fields.lat).toHaveAttribute("aria-invalid", "false");
    expect(fields.lat).toHaveAccessibleDescription(positionHelp);
    expect(fields.lng).toHaveAttribute("aria-invalid", "true");
    expect(fields.lng).toHaveAccessibleDescription(
      `${positionHelp} 経度は −180〜180 の数で入力してください。`,
    );
    expect(fields.name).toHaveAttribute("aria-invalid", "false");
    expect(fields.lng).toHaveFocus();
    expect(mockedCreateSpot).not.toHaveBeenCalled();
  });

  it("境界: 緯度 90・−90、経度 180・−180 は通る", async () => {
    const user = userEvent.setup();
    mockedCreateSpot.mockResolvedValue({ status: "ok", id: newId });
    const fields = renderPage("/spots/new?lat=-90&lng=180");
    change(fields.name, "北の端");

    await user.click(fields.submit);

    expect(mockedCreateSpot).toHaveBeenCalledExactlyOnceWith({
      name: "北の端",
      lat: -90,
      lng: 180,
    });
  });

  it("名前の規則: 空 → 「入力してください。」、51 文字 → 「50 文字までです。」、改行 → 使えない文字、フォーカスは名前", async () => {
    const user = userEvent.setup();
    const fields = renderPage("/spots/new?lat=10&lng=123");

    await user.click(fields.submit);
    expect(fields.name).toHaveAccessibleDescription("50 文字まで 入力してください。");
    expect(fields.name).toHaveFocus();
    expect(fields.lat).toHaveAttribute("aria-invalid", "false");

    change(fields.name, "あ".repeat(51));
    await user.click(fields.submit);
    expect(screen.getByRole("alert")).toHaveTextContent("50 文字までです。");

    change(fields.name, "a\tb");
    await user.click(fields.submit);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "改行や、文字の向きを変える記号などは使えません。",
    );

    change(fields.name, "𠮷".repeat(50));
    await user.click(fields.submit);
    // 50 文字の「𠮷」は 200 バイト（上限 150 バイト）
    expect(screen.getByRole("alert")).toHaveTextContent(
      "長すぎます。絵文字などは 1 文字でも長く数えることがあります。",
    );
    expect(mockedCreateSpot).not.toHaveBeenCalled();
  });

  it("送っている間は押せない。429 → 上限の文言で入力が残り、もう一度押せる", async () => {
    const user = userEvent.setup();
    let reject!: (reason: unknown) => void;
    mockedCreateSpot.mockReturnValue(
      new Promise((_resolve, rejectFn) => {
        reject = rejectFn;
      }),
    );
    const fields = renderPage("/spots/new?lat=10&lng=123");
    change(fields.name, "桟橋");

    await user.click(fields.submit);
    expect(fields.submit).toBeDisabled();
    await user.click(fields.submit);
    expect(mockedCreateSpot).toHaveBeenCalledTimes(1);

    await act(async () => {
      reject(new ApiError(429, "rate_limited"));
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      /^今日の釣り場の変更の上限（1 日 250 項目）/u,
    );
    expect(fields.submit).toBeEnabled();
    expect(fields.submit).toHaveAccessibleDescription(/^今日の釣り場の変更の上限/u);
    expect(fields.name).toHaveValue("桟橋");
    expect(fields.lat).toHaveValue("10");
    expect(pathOf()).toBe("/spots/new?lat=10&lng=123");
  });

  it.each([
    ["400", new ApiError(400, "invalid_input"), "入力の内容を確かめて、もう一度お試しください。"],
    [
      "500",
      new ApiError(500, "internal"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
    [
      "通信の失敗",
      new TypeError("Failed to fetch"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
  ])("%s → 文言を出す", async (_label, error, message) => {
    const user = userEvent.setup();
    mockedCreateSpot.mockRejectedValue(error);
    const fields = renderPage("/spots/new?lat=10&lng=123");
    change(fields.name, "桟橋");

    await user.click(fields.submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(pathOf()).toBe("/spots/new?lat=10&lng=123");
  });

  it("401 → /login（handleApiError）", async () => {
    const user = userEvent.setup();
    mockedCreateSpot.mockRejectedValue(new ApiError(401, "unauthorized"));
    const fields = renderPage("/spots/new?lat=10&lng=123");
    change(fields.name, "桟橋");

    await user.click(fields.submit);

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });
});
