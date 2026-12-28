import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMapPointer, type LngLat, type MapPointer } from "./pointer";

// UT-FT-121: 長押しとクリックの判定（詳細設計 features.md §2.1 #43・§6.2）。FR-014・FR-020。
// 時計とタイマーは偽物（vi.useFakeTimers）にし、引数で渡す

const here: LngLat = { lat: 10.3157, lng: 123.8854 };
const there: LngLat = { lat: 10.5, lng: 124 };
const pin = { x: 100, y: 100 };
const empty = { x: 300, y: 300 };

let pointer: MapPointer;
let onSelectSpot: ReturnType<typeof vi.fn<(id: string) => void>>;
let onPickLocation: ReturnType<typeof vi.fn<(lngLat: LngLat) => void>>;
let clearTimer: ReturnType<typeof vi.fn<(id: ReturnType<typeof setTimeout>) => void>>;

beforeEach(() => {
  vi.useFakeTimers();
  onSelectSpot = vi.fn<(id: string) => void>();
  onPickLocation = vi.fn<(lngLat: LngLat) => void>();
  clearTimer = vi.fn<(id: ReturnType<typeof setTimeout>) => void>((id) => {
    clearTimeout(id);
  });
  pointer = createMapPointer({
    now: () => Date.now(),
    setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer,
    // (100, 100) にだけピンがある
    spotAt: (point) => (point.x === pin.x && point.y === pin.y ? "spot-1" : null),
    onSelectSpot,
    onPickLocation,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("long press (touch)", () => {
  it("does nothing at 499ms and picks the touched location at 500ms", () => {
    pointer.touchStart({ touches: 1, point: empty, lngLat: here });

    vi.advanceTimersByTime(499);
    expect(onPickLocation).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onPickLocation).toHaveBeenCalledTimes(1);
    expect(onPickLocation).toHaveBeenCalledWith(here);

    // 指を離してもタップ（釣り場）にしない
    pointer.touchEnd();
    expect(onSelectSpot).not.toHaveBeenCalled();
    expect(onPickLocation).toHaveBeenCalledTimes(1);
  });

  it("is a long press on a pin too (the location, not the spot)", () => {
    pointer.touchStart({ touches: 1, point: pin, lngLat: here });
    vi.advanceTimersByTime(500);
    pointer.touchEnd();

    expect(onPickLocation).toHaveBeenCalledWith(here);
    expect(onSelectSpot).not.toHaveBeenCalled();
  });

  it("still picks after moving exactly 10px", () => {
    pointer.touchStart({ touches: 1, point: { x: 0, y: 0 }, lngLat: here });
    pointer.touchMove({ touches: 1, point: { x: 6, y: 8 } });
    vi.advanceTimersByTime(500);

    expect(onPickLocation).toHaveBeenCalledWith(here);
  });

  it("is cancelled by moving 11px (a drag to move the map)", () => {
    pointer.touchStart({ touches: 1, point: { x: 0, y: 0 }, lngLat: here });
    pointer.touchMove({ touches: 1, point: { x: 11, y: 0 } });
    vi.advanceTimersByTime(1000);
    pointer.touchEnd();

    expect(onPickLocation).not.toHaveBeenCalled();
    expect(onSelectSpot).not.toHaveBeenCalled();
    expect(clearTimer).toHaveBeenCalledTimes(1);
  });

  it("is not started with two fingers", () => {
    pointer.touchStart({ touches: 2, point: empty, lngLat: here });
    vi.advanceTimersByTime(1000);
    pointer.touchEnd();

    expect(onPickLocation).not.toHaveBeenCalled();
    expect(onSelectSpot).not.toHaveBeenCalled();
  });

  it("is cancelled when a second finger is put down", () => {
    pointer.touchStart({ touches: 1, point: pin, lngLat: here });
    pointer.touchStart({ touches: 2, point: pin, lngLat: here });
    vi.advanceTimersByTime(1000);
    pointer.touchEnd();

    expect(onPickLocation).not.toHaveBeenCalled();
    expect(onSelectSpot).not.toHaveBeenCalled();
  });

  it("is cancelled when a move reports two fingers", () => {
    pointer.touchStart({ touches: 1, point: empty, lngLat: here });
    pointer.touchMove({ touches: 2, point: empty });
    vi.advanceTimersByTime(1000);

    expect(onPickLocation).not.toHaveBeenCalled();
  });

  it("is cancelled by touchcancel", () => {
    pointer.touchStart({ touches: 1, point: pin, lngLat: here });
    pointer.touchCancel();
    vi.advanceTimersByTime(1000);
    pointer.touchEnd();

    expect(onPickLocation).not.toHaveBeenCalled();
    expect(onSelectSpot).not.toHaveBeenCalled();
  });

  it("ignores moves and ends with no finger down", () => {
    pointer.touchMove({ touches: 1, point: empty });
    pointer.touchEnd();

    expect(onPickLocation).not.toHaveBeenCalled();
    expect(onSelectSpot).not.toHaveBeenCalled();
    expect(clearTimer).not.toHaveBeenCalled();
  });

  it("ends the long press after the location was picked when the finger moves", () => {
    pointer.touchStart({ touches: 1, point: { x: 0, y: 0 }, lngLat: here });
    vi.advanceTimersByTime(500);
    pointer.touchMove({ touches: 1, point: { x: 50, y: 0 } });
    pointer.touchEnd();

    expect(onPickLocation).toHaveBeenCalledTimes(1);
    expect(onSelectSpot).not.toHaveBeenCalled();
  });
});

describe("tap (touch)", () => {
  it("selects the spot when tapping a pin", () => {
    pointer.touchStart({ touches: 1, point: pin, lngLat: here });
    vi.advanceTimersByTime(200);
    pointer.touchEnd();

    expect(onSelectSpot).toHaveBeenCalledWith("spot-1");
    expect(onPickLocation).not.toHaveBeenCalled();
    // 長押しのタイマーは止まっている
    vi.advanceTimersByTime(1000);
    expect(onPickLocation).not.toHaveBeenCalled();
  });

  it("does nothing when tapping where there is no pin", () => {
    pointer.touchStart({ touches: 1, point: empty, lngLat: here });
    pointer.touchEnd();
    vi.advanceTimersByTime(1000);

    expect(onSelectSpot).not.toHaveBeenCalled();
    expect(onPickLocation).not.toHaveBeenCalled();
  });

  it("uses where the finger was put down", () => {
    pointer.touchStart({ touches: 1, point: pin, lngLat: here });
    pointer.touchMove({ touches: 1, point: { x: pin.x + 3, y: pin.y + 4 } });
    pointer.touchEnd();

    expect(onSelectSpot).toHaveBeenCalledWith("spot-1");
  });
});

describe("click (mouse)", () => {
  it("selects the spot when clicking a pin", () => {
    pointer.click({ point: pin, lngLat: here });

    expect(onSelectSpot).toHaveBeenCalledWith("spot-1");
    expect(onPickLocation).not.toHaveBeenCalled();
  });

  it("picks the clicked location where there is no pin", () => {
    pointer.click({ point: empty, lngLat: there });

    expect(onPickLocation).toHaveBeenCalledWith(there);
    expect(onSelectSpot).not.toHaveBeenCalled();
  });

  it("ignores a click within 800ms after a touch and accepts one after 800ms", () => {
    pointer.touchStart({ touches: 1, point: empty, lngLat: here });
    pointer.touchEnd();

    vi.advanceTimersByTime(800);
    pointer.click({ point: empty, lngLat: there });
    expect(onPickLocation).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    pointer.click({ point: empty, lngLat: there });
    expect(onPickLocation).toHaveBeenCalledTimes(1);
    expect(onPickLocation).toHaveBeenCalledWith(there);
  });

  it("counts the guard from the last touch event (move and cancel too)", () => {
    pointer.touchStart({ touches: 2, point: empty, lngLat: here });
    vi.advanceTimersByTime(700);
    pointer.touchMove({ touches: 2, point: empty });
    vi.advanceTimersByTime(700);
    pointer.click({ point: pin, lngLat: here });
    expect(onSelectSpot).not.toHaveBeenCalled();

    pointer.touchCancel();
    vi.advanceTimersByTime(801);
    pointer.click({ point: pin, lngLat: here });
    expect(onSelectSpot).toHaveBeenCalledWith("spot-1");
  });
});

describe("dispose", () => {
  it("stops the long press timer", () => {
    pointer.touchStart({ touches: 1, point: empty, lngLat: here });
    pointer.dispose();
    vi.advanceTimersByTime(1000);

    expect(clearTimer).toHaveBeenCalledTimes(1);
    expect(onPickLocation).not.toHaveBeenCalled();
  });

  it("does nothing when nothing is pressed", () => {
    pointer.dispose();

    expect(clearTimer).not.toHaveBeenCalled();
  });
});
