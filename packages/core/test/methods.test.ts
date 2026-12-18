import { describe, expect, it, vi } from "vitest";
import { next, prev } from "../src/methods";
import { createState } from "../src/state";

function createFakeScroller(scrollLeft: number) {
  return {
    scrollLeft,
    scrollTo: vi.fn(),
  } as unknown as HTMLElement;
}

describe("next", () => {
  it.each([
    ["start", 230],
    ["center", 140],
    ["end", 70],
  ] as const)("aligns an unsnapped slide to %s", (align, left) => {
    const state = createState();
    const scroller = createFakeScroller(0);
    state.scroller = scroller;
    state.scrollerWidth = 300;
    state.scrollPadding = { start: 10, end: 30 };
    state.slidePositions = [{ x: 240, target: null, width: 100 }];

    next(state, { align });

    expect(scroller.scrollTo).toHaveBeenCalledWith({ left, behavior: "smooth" });
  });

  it("scrolls to the next slide position", () => {
    const state = createState();
    const scroller = createFakeScroller(100);
    state.scroller = scroller;
    state.slidePositions = [
      { x: 20, target: null, width: 100 },
      { x: 120, target: null, width: 100 },
      { x: 240, target: null, width: 100 },
    ];

    next(state);

    expect(scroller.scrollTo).toHaveBeenCalledWith({
      left: 120,
      behavior: "smooth",
    });
  });

  it("prefers snap positions when they are available", () => {
    const state = createState();
    state.hasSnap = true;
    const scroller = createFakeScroller(10);
    state.scroller = scroller;
    state.slidePositions = [
      { x: 200, target: null, width: 100 },
      { x: 320, target: null, width: 100 },
    ];

    state.snapPositions = [
      { target: null, x: 0 },
      { target: null, x: 80 },
      { target: null, x: 160 },
    ];

    next(state);

    expect(scroller.scrollTo).toHaveBeenCalledWith({
      left: 80,
      behavior: "smooth",
    });
  });

  it("does nothing when there is no next slide", () => {
    const state = createState();
    const scroller = createFakeScroller(240);
    state.scroller = scroller;
    state.slidePositions = [
      { x: 20, target: null, width: 100 },
      { x: 120, target: null, width: 100 },
      { x: 240, target: null, width: 100 },
    ];

    next(state);

    expect(scroller.scrollTo).not.toHaveBeenCalled();
  });
});

describe("prev", () => {
  it("scrolls to the previous slide position", () => {
    const state = createState();
    const scroller = createFakeScroller(240);
    state.scroller = scroller;
    state.slidePositions = [
      { x: 20, target: null, width: 100 },
      { x: 120, target: null, width: 100 },
      { x: 240, target: null, width: 100 },
    ];

    prev(state);

    expect(scroller.scrollTo).toHaveBeenCalledWith({
      left: 120,
      behavior: "smooth",
    });
  });

  it("does nothing when there is no previous slide", () => {
    const state = createState();
    const scroller = createFakeScroller(20);
    state.scroller = scroller;
    state.slidePositions = [
      { x: 20, target: null, width: 100 },
      { x: 120, target: null, width: 100 },
      { x: 240, target: null, width: 100 },
    ];

    prev(state);

    expect(scroller.scrollTo).not.toHaveBeenCalled();
  });
});
