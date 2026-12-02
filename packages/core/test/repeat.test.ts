import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@bramus/style-observer", () => ({
  default: class {
    observe() {}
    unobserve() {}
  },
  ReturnFormat: { OBJECT: "object" },
}));

import { Blossom } from "../src/index";

// jsdom has no layout: 6 slides of 100px in a 200px wide scroller. While
// `has-repeat` is "true" the scroller is padded 50% on both sides and its
// ::before puts 500000px of room before the slides (see style.css).
const SLIDE = 100;
const COUNT = 6;
const CLIENT = 200;
const PERIOD = SLIDE * COUNT;
const ROOM = 500000;
/** the scroll position that has the first slide's start in the centre */
const HOME = ROOM;

let restore: Array<() => void> = [];

/** stands in for a browser without that event: `name in window` is false */
function removeHandler(name: string) {
  let owner: object | null = window;
  while (owner && !Object.prototype.hasOwnProperty.call(owner, name))
    owner = Object.getPrototypeOf(owner);
  if (!owner) return;
  const holder = owner as Record<string, unknown>;
  const descriptor = Object.getOwnPropertyDescriptor(holder, name)!;
  delete holder[name];
  restore.push(() => Object.defineProperty(holder, name, descriptor));
}

/**
 * `gap`: a flex or grid gap, `reverse`: the slides are laid out last to first,
 * `scrollend`: whether the browser has the scrollend event, `touch`: whether
 * the device has a touch screen
 */
function setup({
  rtl = false,
  styled = true,
  gap = 0,
  reverse = false,
  scrollend = true,
  touch = true,
} = {}) {
  let resize = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  for (const [name, has] of [
    ["onscrollend", scrollend],
    ["ontouchmove", touch],
  ] as const) {
    if (!has) removeHandler(name);
    else if (!(name in window)) vi.stubGlobal(name, null);
  }
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    () =>
      ({
        scrollSnapType: "none",
        marginLeft: "0px",
        marginRight: "0px",
        // the scroller's ::before, once the stylesheet applies
        content: styled ? '""' : "none",
        getPropertyValue: () => "auto",
      }) as unknown as CSSStyleDeclaration,
  );

  const wrapper = document.createElement("div");
  if (rtl) wrapper.dir = "rtl";
  const scroller = document.createElement("div");
  wrapper.append(scroller);
  document.body.append(wrapper);

  const looping = () =>
    styled && scroller.getAttribute("has-repeat") === "true";
  Object.defineProperty(scroller, "clientWidth", { value: CLIENT });
  Object.defineProperty(scroller, "scrollWidth", {
    get: () => (looping() ? 2 * ROOM + 1 : PERIOD),
  });
  scroller.getBoundingClientRect = () => new DOMRect(0, 0, CLIENT, 100);
  const scrollTo = vi.fn((options: ScrollToOptions) => {
    if (options.behavior === "instant") scroller.scrollLeft = options.left!;
  });
  scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
  scroller.scrollBy = vi.fn() as unknown as typeof scroller.scrollBy;

  const slides = Array.from({ length: COUNT }, (_, i) => {
    const slide = document.createElement("div");
    slide.getBoundingClientRect = () => {
      // the gap also comes between the room and the first slide
      const natural =
        (looping() ? CLIENT / 2 + ROOM + gap : 0) +
        (reverse ? COUNT - 1 - i : i) * (SLIDE + gap);
      const shown = natural + (parseFloat(slide.style.translate) || 0);
      return new DOMRect(shown - scroller.scrollLeft, 0, SLIDE, 100);
    };
    scroller.append(slide);
    return slide;
  });

  const blossom = Blossom(scroller, { repeat: true });
  blossom.init();
  resize();

  return {
    blossom,
    scroller,
    slides,
    scrollTo,
    /** the stylesheet arrives and the scroller is measured again */
    style() {
      styled = true;
      resize();
    },
    /** the browser scrolls: the position changes and a scroll event follows */
    scroll(left: number) {
      scroller.scrollLeft = left;
      scroller.dispatchEvent(new Event("scroll"));
    },
    /** the browser reports that the scroll has ended, with the finger off */
    end() {
      scroller.dispatchEvent(new Event("scrollend"));
    },
    touch(type: "touchstart" | "touchend", fingers: number) {
      scroller.dispatchEvent(
        Object.assign(new Event(type), { touches: new Array(fingers) }),
      );
    },
    /** where each slide is shown, from the left edge of the viewport */
    shown: () => slides.map((slide) => slide.getBoundingClientRect().left),
  };
}

describe("repeat", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    restore.forEach((put) => put());
    restore = [];
    document.body.innerHTML = "";
  });

  it("starts among the slides, in the middle of the scroll range", () => {
    const { scroller, scrollTo, shown } = setup();

    expect(scroller.scrollLeft).toBe(HOME);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    // the first slide starts in the centre, the last ones come before it
    expect(shown()).toEqual([100, 200, 300, -200, -100, 0]);
  });

  it("only moves slides, never the scroll, while a scroll is under way", () => {
    const { scroll, scrollTo, shown } = setup();
    scrollTo.mockClear();

    // three and a half loops on, a slide's width at a time
    for (let left = HOME; left <= HOME + 3.5 * PERIOD; left += SLIDE) {
      scroll(left);
      // the viewport stays filled, with the slides in order
      expect(shown().sort((a, b) => a - b)).toEqual([
        -200, -100, 0, 100, 200, 300,
      ]);
    }

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("moves a slide a whole loop at a time, and only out of view", () => {
    const { scroll, slides, shown } = setup();

    const before = shown();
    scroll(HOME + SLIDE);
    const after = shown();

    slides.forEach((_, i) => {
      const moved = after[i] - (before[i] - SLIDE);
      expect(Math.abs(moved) === 0 || Math.abs(moved) === PERIOD).toBe(true);
      // a slide that moved was out of view before and is out of view after
      if (moved) {
        expect(before[i] + SLIDE <= 0 || before[i] >= CLIENT).toBe(true);
        expect(after[i] + SLIDE <= 0 || after[i] >= CLIENT).toBe(true);
      }
    });
  });

  it("keeps the gap between the last slide and the first", () => {
    const GAP = 20;
    const { scroll, scroller, shown } = setup({ gap: GAP });

    expect(scroller.scrollLeft).toBe(HOME + GAP);
    // the last slide ends a gap before the first one starts
    expect(shown()).toEqual([100, 220, 340, -260, -140, -20]);

    // and the slides stay evenly spaced all the way round
    const loop = COUNT * (SLIDE + GAP);
    for (let left = HOME; left <= HOME + 2.5 * loop; left += 60) {
      scroll(left);
      const places = shown().sort((a, b) => a - b);
      places.slice(1).forEach((place, i) => {
        expect(place - places[i]).toBe(SLIDE + GAP);
      });
    }
  });

  it("finds the gap whatever order the slides are laid out in", () => {
    const { shown } = setup({ gap: 20, reverse: true });

    expect(shown()).toEqual([-20, -140, -260, 340, 220, 100]);
  });

  it("puts the scroll back among the slides once it has ended, unseen", () => {
    const { end, scroll, scroller, scrollTo, shown } = setup();
    scrollTo.mockClear();

    scroll(HOME + 2 * PERIOD + 30);
    end();
    const before = shown();
    vi.advanceTimersByTime(149);
    expect(scrollTo).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(scrollTo).toHaveBeenCalledWith({
      left: HOME + 30,
      behavior: "instant",
    });
    expect(scroller.scrollLeft).toBe(HOME + 30);
    expect(shown()).toEqual(before);
  });

  it("goes back the other way too", () => {
    const { end, scroll, scroller, shown } = setup();

    scroll(HOME - PERIOD - 30);
    end();
    const before = shown();
    vi.advanceTimersByTime(150);

    expect(scroller.scrollLeft).toBe(HOME + PERIOD - 30);
    expect(shown()).toEqual(before);
  });

  it("leaves a scroll that reads a fraction short of the loop's start where it is", () => {
    const { end, scroll, scrollTo } = setup();
    scrollTo.mockClear();

    // browsers round the scroll position
    scroll(HOME - 0.5);
    end();
    vi.advanceTimersByTime(150);

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("waits for the scroll to end, however long it has been quiet", () => {
    const { end, scroll, scrollTo } = setup();
    scrollTo.mockClear();

    // a finger that caught the carousel while it was moving and now rests on
    // it: the page is not told about that touch
    scroll(HOME + PERIOD + 30);
    vi.advanceTimersByTime(5000);
    expect(scrollTo).not.toHaveBeenCalled();

    end();
    vi.advanceTimersByTime(150);
    expect(scrollTo).toHaveBeenCalledWith({
      left: HOME + 30,
      behavior: "instant",
    });
  });

  it("leaves the scroll alone while a finger is down", () => {
    const { end, scroll, scrollTo, touch } = setup();
    scrollTo.mockClear();

    touch("touchstart", 1);
    scroll(HOME + PERIOD + 30);
    end();
    vi.advanceTimersByTime(1000);
    expect(scrollTo).not.toHaveBeenCalled();

    // lifted: the momentum that follows still keeps it away
    touch("touchend", 0);
    vi.advanceTimersByTime(100);
    scroll(HOME + PERIOD + 90);
    vi.advanceTimersByTime(1000);
    expect(scrollTo).not.toHaveBeenCalled();

    end();
    vi.advanceTimersByTime(150);
    expect(scrollTo).toHaveBeenCalledWith({
      left: HOME + 90,
      behavior: "instant",
    });
  });

  it("keeps out of the way of a scroll that is about to start", () => {
    const { end, scroll, scroller, scrollTo } = setup();
    scrollTo.mockClear();

    scroll(HOME + PERIOD + 30);
    end();
    vi.advanceTimersByTime(140);
    // a smooth scroll from outside, just before the rest is due
    scroller.scrollTo({ left: HOME + PERIOD + 330, behavior: "smooth" });
    vi.advanceTimersByTime(1000);
    expect(scrollTo).toHaveBeenCalledTimes(1);

    // until that one has ended too
    end();
    vi.advanceTimersByTime(150);
    expect(scrollTo).toHaveBeenLastCalledWith({
      left: HOME + 30,
      behavior: "instant",
    });
  });

  it("stays a normal carousel in RTL", () => {
    const { scroller, scrollTo, slides } = setup({ rtl: true });

    expect(scroller.getAttribute("has-repeat")).toBe("false");
    expect(scrollTo).not.toHaveBeenCalled();
    expect(slides.every((slide) => !slide.style.translate)).toBe(true);
  });

  it("waits for the stylesheet before it gives up on looping", () => {
    const { scroller, scrollTo, style } = setup({ styled: false });

    expect(scroller.getAttribute("has-repeat")).toBe("true");
    expect(scrollTo).not.toHaveBeenCalled();

    style();
    expect(scroller.scrollLeft).toBe(HOME);
  });

  it("puts the slides back in their places when destroyed", () => {
    const { blossom, scroll, slides } = setup();

    scroll(HOME + PERIOD);
    expect(slides.some((slide) => slide.style.translate)).toBe(true);

    blossom.destroy();
    expect(slides.every((slide) => !slide.style.translate)).toBe(true);
  });

  it("takes a quiet scroll for one that has ended where there is no touch screen", () => {
    const { scroll, scroller, scrollTo, shown } = setup({ touch: false });
    expect("ontouchmove" in window).toBe(false);
    expect("onscrollend" in window).toBe(true);
    scrollTo.mockClear();

    // no finger can be resting on it unseen, and scrollend can come early
    scroll(HOME + 2 * PERIOD + 30);
    const before = shown();
    vi.advanceTimersByTime(149);
    expect(scrollTo).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(scrollTo).toHaveBeenCalledWith({
      left: HOME + 30,
      behavior: "instant",
    });
    expect(scroller.scrollLeft).toBe(HOME + 30);
    expect(shown()).toEqual(before);
  });

  describe("in a browser without scrollend", () => {
    it("takes the scroll going quiet for its end", () => {
      const { scroll, scroller, scrollTo, shown } = setup({ scrollend: false });
      expect("onscrollend" in window).toBe(false);
      scrollTo.mockClear();

      scroll(HOME + 2 * PERIOD + 30);
      const before = shown();
      vi.advanceTimersByTime(149);
      expect(scrollTo).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(scrollTo).toHaveBeenCalledWith({
        left: HOME + 30,
        behavior: "instant",
      });
      expect(scroller.scrollLeft).toBe(HOME + 30);
      expect(shown()).toEqual(before);
    });

    it("leaves the scroll alone while a finger is down", () => {
      const { scroll, scrollTo, touch } = setup({ scrollend: false });
      scrollTo.mockClear();

      touch("touchstart", 1);
      scroll(HOME + PERIOD + 30);
      vi.advanceTimersByTime(1000);
      expect(scrollTo).not.toHaveBeenCalled();

      // lifted: the momentum that follows still keeps it away
      touch("touchend", 0);
      vi.advanceTimersByTime(100);
      scroll(HOME + PERIOD + 90);
      vi.advanceTimersByTime(149);
      expect(scrollTo).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(scrollTo).toHaveBeenCalledWith({
        left: HOME + 90,
        behavior: "instant",
      });
    });

    it("keeps out of the way of a scroll that is about to start", () => {
      const { scroll, scroller, scrollTo } = setup({ scrollend: false });
      scrollTo.mockClear();

      scroll(HOME + PERIOD + 30);
      vi.advanceTimersByTime(140);
      // a smooth scroll from outside, just before the rest is due
      scroller.scrollTo({ left: HOME + PERIOD + 330, behavior: "smooth" });
      vi.advanceTimersByTime(149);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(scrollTo).toHaveBeenLastCalledWith({
        left: HOME + 30,
        behavior: "instant",
      });
    });
  });
});
