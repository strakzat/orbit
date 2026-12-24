import { describe, expect, it } from "vitest";
import { placePreview, shownPart } from "../preview";

const page = { width: 1280, height: 800 };
const win = { width: 500, height: 600 };
const middle = (p: { scale: number; x: number; y: number }, el: { left: number; top: number; width: number; height: number }) => [
  p.x + (el.left + el.width / 2) * p.scale,
  p.y + (el.top + el.height / 2) * p.scale,
];

describe("placePreview", () => {
  it("shows the whole page in the middle without an element", () => {
    const p = placePreview(win, page, null);
    expect(p.scale).toBeCloseTo(468 / 1280);
    expect(p.x).toBeCloseTo(16);
    expect(p.y * 2 + 800 * p.scale).toBeCloseTo(600);
  });

  it("puts a small element in the middle at its own size", () => {
    const el = { left: 600, top: 350, width: 100, height: 40 };
    const p = placePreview(win, page, el);
    expect(p.scale).toBe(1);
    expect(middle(p, el)).toEqual([250, 300]);
  });

  it("keeps the page to the window's edges for an element in a corner", () => {
    expect(placePreview(win, page, { left: 0, top: 0, width: 100, height: 40 })).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("shrinks a wide element, never past the whole page", () => {
    expect(placePreview(win, page, { left: 100, top: 0, width: 808, height: 40 }).scale).toBe(0.5);
    expect(placePreview(win, page, { left: 0, top: 0, width: 1280, height: 800 }).scale).toBeCloseTo(468 / 1280);
  });
});

describe("shownPart", () => {
  it("cuts off what lies outside the page", () => {
    expect(shownPart({ left: -20, top: 700, width: 100, height: 400 }, page)).toEqual({ left: 0, top: 700, width: 80, height: 100 });
    expect(shownPart({ left: 0, top: 900, width: 100, height: 40 }, page)).toBeNull();
  });
});
