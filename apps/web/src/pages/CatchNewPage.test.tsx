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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpotSummary } from "../../shared/api";
import { ApiError, createCatch, fetchSpots } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { CatchNewPage } from "./CatchNewPage";

// UT-FT-113: SCR-06 釣果の投稿（詳細設計 features.md §3.3・§4.2.4・§4.7.2・§6.2）。
// 画面の API は偽物にする（API の実装に頼らない）
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchSpots: vi.fn(),
  createCatch: vi.fn(),
}));

const mockedFetchSpots = vi.mocked(fetchSpots);
const mockedCreateCatch = vi.mocked(createCatch);

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

function spot(n: number, name: string, hidden = false): SpotSummary {
  return { id: uuid(n), name, lat: 10.3, lng: 123.9, fishingStatus: "unknown", hidden };
}

// 名前の順は「あ」→「い」→「う」（並べる前の順は崩しておく）。非表示の釣り場は選択肢に入れない
const spots = [
  spot(3, "うみの桟橋"),
  spot(1, "あさひ港"),
  spot(9, "えびの磯（非表示）", true),
  spot(2, "いしの浜"),
];

let navigate!: NavigateFunction;

function Probe() {
  const location = useLocation();
  const navigateFn = useNavigate();
  useEffect(() => {
    navigate = navigateFn;
  });
  return <output data-testid="path">{`${location.pathname}${location.search}`}</output>;
}

function renderPage(path = "/catches/new") {
  render(
    <MemoryRouter initialEntries={["/start", path]} initialIndex={1}>
      <AuthProvider>
        <Probe />
        <Routes>
          <Route path="/catches/new" element={<CatchNewPage />} />
          <Route path="/" element={<p>timeline page</p>} />
          <Route path="/start" element={<p>start page</p>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

async function renderForm(path?: string) {
  renderPage(path);
  return {
    spotSelect: await screen.findByRole("combobox", { name: "釣り場" }),
    caughtOn: screen.getByLabelText("釣った日"),
    species: screen.getByRole("textbox", { name: "魚の種類" }),
    sizeText: screen.getByRole("textbox", { name: "大きさ（例: 30cm、1.2kg）" }),
    count: screen.getByRole("spinbutton", { name: "数" }),
    body: screen.getByRole("textbox", { name: "本文" }),
    submit: screen.getByRole("button", { name: "投稿する" }),
  };
}

function change(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } });
}

beforeEach(() => {
  // フィリピン時間の 2026-12-28 23:59（UTC では 15:59）。今日の境目は shared/date の UT で確かめる
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T15:59:00.000Z"));
  mockedFetchSpots.mockResolvedValue({ status: "ok", spots });
});

afterEach(() => {
  vi.useRealTimers();
  mockedFetchSpots.mockReset();
  mockedCreateCatch.mockReset();
});

describe("UT-FT-113: CatchNewPage", () => {
  it("読み込み中は「読み込み中…」だけを出す", () => {
    mockedFetchSpots.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "釣果の投稿" })).toBeInTheDocument();
    expect(screen.getByText("読み込み中…")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("button", { name: "投稿する" })).not.toBeInTheDocument();
  });

  it("釣り場は名前の順（非表示は出さない）、釣った日の初めの値と max はフィリピン時間の今日、文字の上限の説明", async () => {
    const fields = await renderForm();

    expect(
      Array.from(fields.spotSelect.querySelectorAll("option")).map((option) => [
        option.textContent,
        option.value,
      ]),
    ).toEqual([
      ["釣り場を選んでください", ""],
      ["あさひ港", uuid(1)],
      ["いしの浜", uuid(2)],
      ["うみの桟橋", uuid(3)],
    ]);
    expect(fields.spotSelect).toHaveValue("");
    expect(fields.caughtOn).toHaveAttribute("type", "date");
    expect(fields.caughtOn).toHaveValue("2026-12-28");
    expect(fields.caughtOn).toHaveAttribute("max", "2026-12-28");
    expect(fields.count).toHaveAttribute("min", "1");
    expect(fields.count).toHaveAttribute("max", "999");
    expect(fields.count).toHaveAttribute("step", "1");
    expect(fields.species).toHaveAccessibleDescription("50 文字まで");
    expect(fields.sizeText).toHaveAccessibleDescription("50 文字まで");
    expect(fields.body).toHaveAccessibleDescription("500 文字まで");
    expect(fields.body.tagName).toBe("TEXTAREA");
    // maxLength は使わない（§4.7.2）
    expect(fields.species).not.toHaveAttribute("maxLength");
    expect(fields.body).not.toHaveAttribute("maxLength");
    expect(fields.spotSelect).not.toHaveAttribute("aria-invalid", "true");
    expect(fields.spotSelect).not.toHaveAttribute("aria-describedby");
    expect(mockedFetchSpots).toHaveBeenCalledTimes(1);
  });

  it("?spotId= が一覧にあれば、その釣り場を選んだ状態にする", async () => {
    const fields = await renderForm(`/catches/new?spotId=${uuid(2)}`);

    expect(fields.spotSelect).toHaveValue(uuid(2));
  });

  it.each([
    ["一覧にない ID", uuid(404)],
    ["非表示の釣り場の ID", uuid(9)],
  ])("?spotId= が %s なら選ばない", async (_name, id) => {
    const fields = await renderForm(`/catches/new?spotId=${id}`);

    expect(fields.spotSelect).toHaveValue("");
  });

  it("釣り場を選ばずに押すと、項目の下に理由を出して釣り場にフォーカスし、送らない", async () => {
    const user = userEvent.setup();
    const fields = await renderForm();

    await user.click(fields.submit);

    expect(screen.getByRole("alert")).toHaveTextContent("選んでください。");
    expect(fields.spotSelect).toHaveFocus();
    expect(fields.spotSelect).toHaveAttribute("aria-invalid", "true");
    expect(fields.spotSelect).toHaveAccessibleDescription("選んでください。");
    expect(mockedCreateCatch).not.toHaveBeenCalled();
  });

  it("規則に合わない項目ごとに理由を出し、最初のだめな項目にフォーカスする", async () => {
    const user = userEvent.setup();
    const fields = await renderForm();
    await user.selectOptions(fields.spotSelect, uuid(1));
    change(fields.caughtOn, "");
    change(fields.species, "ア".repeat(51));
    change(fields.sizeText, "25\tcm");
    change(fields.count, "1.5");
    change(fields.body, "朝\tまずめ");

    await user.click(fields.submit);

    expect(fields.caughtOn).toHaveFocus();
    expect(fields.caughtOn).toHaveAccessibleDescription("入力してください。");
    expect(fields.species).toHaveAccessibleDescription("50 文字まで 50 文字までです。");
    expect(fields.sizeText).toHaveAccessibleDescription(
      "50 文字まで 改行や、文字の向きを変える記号などは使えません。",
    );
    expect(fields.count).toHaveAccessibleDescription("1〜999 の整数で入力してください。");
    expect(fields.body).toHaveAccessibleDescription(
      "500 文字まで タブや、文字の向きを変える記号などは使えません。",
    );
    expect(fields.spotSelect).toHaveAttribute("aria-invalid", "false");
    expect(screen.getAllByRole("alert")).toHaveLength(5);
    expect(mockedCreateCatch).not.toHaveBeenCalled();
  });

  it("数の欄に読めない値（「1e」など。ブラウザは空に見せる）があれば、数なしで送らずに理由を出す", async () => {
    const user = userEvent.setup();
    const fields = await renderForm();
    await user.selectOptions(fields.spotSelect, uuid(1));
    // ブラウザは読めない値を value では空にし、validity.badInput だけで知らせる（jsdom は作らないので偽物にする）
    vi.spyOn(fields.count as HTMLInputElement, "validity", "get").mockReturnValue({
      badInput: true,
    } as ValidityState);
    expect(fields.count).toHaveValue(null);

    await user.click(fields.submit);

    expect(fields.count).toHaveFocus();
    expect(fields.count).toHaveAttribute("aria-invalid", "true");
    expect(fields.count).toHaveAccessibleDescription("1〜999 の整数で入力してください。");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(mockedCreateCatch).not.toHaveBeenCalled();
  });

  it("今日より後の釣った日・長すぎる本文（バイト数）の理由", async () => {
    const user = userEvent.setup();
    const fields = await renderForm();
    await user.selectOptions(fields.spotSelect, uuid(1));
    change(fields.caughtOn, "2026-12-29");
    // 4 バイトの文字 500 個（文字数は上限の内側、バイト数は 1,500 を超える）
    change(fields.body, "𠮷".repeat(500));

    await user.click(fields.submit);

    expect(fields.caughtOn).toHaveFocus();
    expect(fields.caughtOn).toHaveAccessibleDescription("今日より後の日付は選べません。");
    expect(fields.body).toHaveAccessibleDescription(
      "500 文字まで 長すぎます。絵文字などは 1 文字でも長く数えることがあります。",
    );
    expect(mockedCreateCatch).not.toHaveBeenCalled();
  });

  it("正しい入力なら送り、送っている間は押せない。201 → / に移る（replace）", async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    mockedCreateCatch.mockReturnValue(
      new Promise((resolve) => {
        finish = () => {
          resolve({ status: "ok", id: uuid(77) });
        };
      }),
    );
    const fields = await renderForm(`/catches/new?spotId=${uuid(3)}`);
    await user.type(fields.species, " アジ ");
    await user.type(fields.count, "3");
    change(fields.body, "朝まずめに\r\n釣れた");
    // 前の失敗の理由は、正しく直して送ると消える
    change(fields.caughtOn, "");
    await user.click(fields.submit);
    expect(screen.getByRole("alert")).toHaveTextContent("入力してください。");
    expect(mockedCreateCatch).not.toHaveBeenCalled();
    change(fields.caughtOn, "2026-12-27");

    await user.click(fields.submit);

    expect(mockedCreateCatch).toHaveBeenCalledExactlyOnceWith({
      spotId: uuid(3),
      caughtOn: "2026-12-27",
      species: "アジ",
      sizeText: null,
      count: 3,
      body: "朝まずめに\n釣れた",
    });
    expect(fields.submit).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fields.caughtOn).toHaveAttribute("aria-invalid", "false");

    await act(async () => {
      finish();
      await Promise.resolve();
    });

    expect(await screen.findByText("timeline page")).toBeInTheDocument();
    expect(screen.getByTestId("path")).toHaveTextContent(/^\/$/u);
    // replace で移ったので、戻ると投稿の画面ではなく、その前の画面になる
    await act(async () => {
      await navigate(-1);
    });
    expect(screen.getByTestId("path")).toHaveTextContent("/start");
  });

  it.each([
    [
      "400（釣り場が非表示にされた場合も含む）",
      new ApiError(400, "invalid_input"),
      "入力の内容を確かめて、もう一度お試しください。",
    ],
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
  ])("%s なら文言を出し、入力を残して押せる状態に戻す", async (_name, error, message) => {
    const user = userEvent.setup();
    mockedCreateCatch.mockRejectedValue(error);
    const fields = await renderForm(`/catches/new?spotId=${uuid(1)}`);
    await user.type(fields.species, "アジ");

    await user.click(fields.submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(fields.submit).toBeEnabled();
    expect(fields.submit).toHaveAccessibleDescription(message);
    expect(fields.species).toHaveValue("アジ");
    expect(screen.getByTestId("path")).toHaveTextContent("/catches/new");
  });

  it("投稿の 401 なら /login に移る", async () => {
    const user = userEvent.setup();
    mockedCreateCatch.mockRejectedValue(new ApiError(401, "unauthorized"));
    const fields = await renderForm(`/catches/new?spotId=${uuid(1)}`);

    await user.click(fields.submit);

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });

  it.each([
    ["0 件", []],
    ["非表示だけ", [spot(9, "えびの磯", true)]],
  ])("釣り場が %s なら文言と地図へのリンクだけを出す", async (_name, list) => {
    mockedFetchSpots.mockResolvedValue({ status: "ok", spots: list });
    renderPage();

    expect(
      await screen.findByText("釣り場がまだありません。地図から釣り場を登録してください。"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "地図" })).toHaveAttribute("href", "/map");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "投稿する" })).not.toBeInTheDocument();
  });

  it("API-030 の 401 なら /login に移る", async () => {
    mockedFetchSpots.mockRejectedValue(new ApiError(401, "unauthorized"));
    renderPage();

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });

  it("API-030 の 5xx なら errorUnknown を出し、入力欄を出さない", async () => {
    mockedFetchSpots.mockRejectedValue(new ApiError(503, "unknown"));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
