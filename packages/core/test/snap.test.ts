import { afterEach, describe, expect, it, vi } from "vitest";
import { findSnapPositions, shouldSnap, snapSelect } from "../src/snap";
import { createState } from "../src/state";

describe("shouldSnap", () => {
  it("returns false when snapping is disabled", () => {
    const state = createState();
    state.snapPositions = [{ target: null, x: 100, y: 0 }];

    expect(shouldSnap(90, 0, 0.5, state)).toBe(false);
  });

  it("returns false when snap positions have not been discovered yet", () => {
    const state = createState();
    state.hasSnap = true;

    expect(shouldSnap(90, 0, 0.5, state)).toBe(false);
  });

  it("returns true when snap is mandatory", () => {
    const state = createState();
    state.hasSnap = true;
    state.snapMandatory = true;

    state.snapPositions = [{ target: null, x: 250, y: 0 }];

    expect(shouldSnap(0, 0, 0.5, state)).toBe(true);
  });

  it("returns true when the resting position is close to a snap point", () => {
    const state = createState();
    state.hasSnap = true;
    state.scrollerWidth = 300;
    state.scrollPadding = { start: 0, end: 0 };

    state.snapPositions = [{ target: null, x: 150, y: 0 }];

    expect(shouldSnap(140, 0, 0.5, state)).toBe(true);
  });

  it("returns false when the resting position is too far away", () => {
    const state = createState();
    state.hasSnap = true;
    state.scrollerWidth = 300;
    state.scrollPadding = { start: 0, end: 0 };

    state.snapPositions = [{ target: null, x: 250, y: 0 }];

    expect(shouldSnap(0, 0, 0.5, state)).toBe(false);
  });
});

describe("snapSelect", () => {
  it("selects the nearest snap position", () => {
    const state = createState();
    state.snapPositions = [
      { target: null, x: 0, y: 0 },
      { target: null, x: 100, y: 0 },
      { target: null, x: 240, y: 0 },
    ];

    const selected = snapSelect(180, 0, 0.5, state);

    expect(selected).toBe(state.snapPositions[2]);
  });

  it("uses the projected resting position when choosing a snap", () => {
    const state = createState();
    state.snapPositions = [
      { target: null, x: 100, y: 0 },
      { target: null, x: 220, y: 0 },
    ];

    const selected = snapSelect(100, 60, 0.5, state);

    expect(selected).toBe(state.snapPositions[1]);
  });

  it("clamps the fallback position when no snap points exist", () => {
    const state = createState();
    state.end = -200;

    expect(snapSelect(500, 0, 0.5, state)).toEqual({
      target: null,
      x: 0,
      y: 0,
    });
  });

  it("clamps to the lower bound when the fallback goes past the end", () => {
    const state = createState();
    state.end = -200;

    expect(snapSelect(-500, 0, 0.5, state)).toEqual({
      target: null,
      x: -200,
      y: 0,
    });
  });
});

describe("findSnapPositions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Four 320px slides with a 16px gap in a 500px scroller, so the scroll range
   * is 828px. In RTL the slides run leftwards from the scroller's right edge.
   */
  function findPositions(
    dir: 1 | -1,
    {
      align = "start",
      scrolled = 0,
      padding = { start: 0, end: 0 },
      margin = { start: 0, end: 0 },
    } = {},
  ): number[] {
    const rect = (start: number, width: number) => {
      const left = 100 + (dir === 1 ? start : 500 - start - width);
      return { left, right: left + width, width } as DOMRect;
    };
    const scroller = document.createElement("div");
    scroller.innerHTML = "<div></div>".repeat(4);
    scroller.scrollLeft = scrolled * dir;
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(0, 500));
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      scrollSnapAlign: align,
      scrollMarginInlineStart: `${margin.start}px`,
      scrollMarginInlineEnd: `${margin.end}px`,
    } as CSSStyleDeclaration);
    Array.from(scroller.children).forEach((slide, index) => {
      vi.spyOn(slide, "clientWidth", "get").mockReturnValue(320);
      vi.spyOn(slide, "getBoundingClientRect").mockReturnValue(
        rect(index * 336 - scrolled, 320),
      );
    });

    const state = createState();
    state.dir = dir;
    state.scrollerScrollWidth = 1328;
    state.scrollerWidth = 500;
    state.scrollPadding = padding;
    findSnapPositions(scroller, state);
    // Adding 0 turns -0 into 0
    return state.snapPositions.map(({ x }) => x * dir + 0);
  }

  // Positions are distances from the start: scrollLeft is their negative in RTL
  describe.each([
    ["LTR", 1],
    ["RTL", -1],
  ] as const)("in %s", (_, dir) => {
    it.each([
      ["start", [0, 336, 672, 828]],
      ["center", [0, 246, 582, 828]],
      ["end", [0, 156, 492, 828]],
    ])("aligns slides to the %s, within the scroll range", (align, expected) => {
      expect(findPositions(dir, { align })).toEqual(expected);
    });

    it("finds the same positions when already scrolled", () => {
      expect(findPositions(dir, { scrolled: 400 })).toEqual([0, 336, 672, 828]);
    });

    it.each([
      ["start", [0, 306, 642, 828]],
      ["end", [0, 196, 532, 828]],
    ])("applies scroll padding and margin to %s", (align, expected) => {
      const padding = { start: 20, end: 40 };
      const margin = { start: 10, end: 0 };
      expect(findPositions(dir, { align, padding, margin })).toEqual(expected);
    });
  });
});
