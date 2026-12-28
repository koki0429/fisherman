import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmAction } from "./dialogs";

// UT-FT-112（confirmAction）。詳細設計 features.md §2.1 #32
afterEach(() => {
  vi.restoreAllMocks();
});

describe("confirmAction", () => {
  it.each([true, false])("returns %s from window.confirm with the message", (answer) => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(answer);

    expect(confirmAction("この投稿を削除しますか？")).toBe(answer);
    expect(confirm).toHaveBeenCalledExactlyOnceWith("この投稿を削除しますか？");
  });
});
