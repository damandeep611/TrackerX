import { describe, expect, it } from "vitest";
import { moveWindow, windowPieces } from "@/lib/usual-hours";

const nineToSix = { from: 540, minutes: 540 };
const night = { from: 1320, minutes: 300 };

describe("usual hours", () => {
  it("moves one end and leaves the other", () => {
    expect(moveWindow(nineToSix, "start", 52)).toEqual({ from: 585, minutes: 495 });
    expect(moveWindow(nineToSix, "end", -61)).toEqual({ from: 540, minutes: 480 });
    expect(moveWindow(nineToSix, "start", 0)).toBe(nineToSix);
  });
  it("lands on quarter hours from a time typed in", () => {
    expect(moveWindow({ from: 545, minutes: 60 }, "all", 15)).toEqual({ from: 555, minutes: 60 });
  });
  it("keeps an hour at least and 16 hours at most", () => {
    expect(moveWindow(nineToSix, "start", 900)).toEqual({ from: 1020, minutes: 60 });
    expect(moveWindow(nineToSix, "end", 900, true)).toEqual({ from: 540, minutes: 960 });
    expect(moveWindow({ from: 300, minutes: 900 }, "start", -300)).toEqual({ from: 240, minutes: 960 });
    expect(moveWindow({ from: 540, minutes: 20 }, "end", 15).minutes).toBe(30);
  });
  it("stays on the bar while dragging, crosses midnight by key", () => {
    expect(moveWindow(nineToSix, "all", 900)).toEqual({ from: 900, minutes: 540 });
    expect(moveWindow({ from: 900, minutes: 540 }, "end", 30)).toEqual({ from: 900, minutes: 540 });
    expect(moveWindow({ from: 900, minutes: 540 }, "end", 15, true)).toEqual({ from: 900, minutes: 555 });
    expect(moveWindow(night, "end", -600)).toEqual({ from: 1320, minutes: 120 });
    expect(moveWindow(night, "all", -600)).toEqual({ from: 1140, minutes: 300 });
  });
  it("draws a night in two pieces", () => {
    expect(windowPieces(nineToSix)).toEqual([{ left: 0.375, width: 0.375 }]);
    expect(windowPieces(night)).toEqual([{ left: 1320 / 1440, width: 120 / 1440 }, { left: 0, width: 180 / 1440 }]);
  });
});
