import { afterEach, describe, expect, it, vi } from "vitest";
import { findSnapPositions } from "../src/snap";
import { createState } from "../src/state";
import { getFlatDescendants, getSlides } from "../src/utils";

/**
 * A carousel inside a shadow root whose only child is a `<slot>`; the slides
 * are light DOM children of the shadow host.
 */
function createSlottedCarousel(count: number) {
  const host = document.createElement("div");
  for (let i = 0; i < count; i++) {
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.innerHTML = "<span>content</span>";
    host.append(slide);
  }
  document.body.append(host);

  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<div class="carousel"><slot></slot></div>`;
  const scroller = root.querySelector<HTMLElement>(".carousel")!;
  const slides = Array.from(host.querySelectorAll<HTMLElement>(".slide"));

  return { host, scroller, slides };
}

/**
 * jsdom has no layout and does not give `<slot>` its `display: contents`,
 * so stub the computed styles the carousel reads.
 */
function stubStyles(styles: (el: Element) => Partial<CSSStyleDeclaration>) {
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
    const computed = original(el);
    const base = {
      display: el instanceof HTMLSlotElement ? "contents" : "block",
      position: "static",
      scrollSnapAlign: "none",
      scrollMarginInlineStart: "0px",
      scrollMarginInlineEnd: "0px",
    };
    return new Proxy(computed, {
      get(target, prop: string) {
        const value = { ...base, ...styles(el) } as Record<string, unknown>;
        return prop in value ? value[prop] : Reflect.get(target, prop);
      },
    });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("getFlatDescendants", () => {
  it("includes the elements a slot projects, and their descendants", () => {
    const { scroller, slides } = createSlottedCarousel(2);

    const descendants = getFlatDescendants(scroller);

    expect(descendants).toContain(slides[0]);
    expect(descendants).toContain(slides[1]);
    expect(descendants).toContain(slides[0].querySelector("span"));
  });
});

describe("getSlides", () => {
  it("returns the slotted elements, not the slot", () => {
    const { scroller, slides } = createSlottedCarousel(3);
    stubStyles(() => ({}));

    expect(getSlides(scroller)).toEqual(slides);
  });

  it("returns the children of a carousel without a slot", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML = `<div></div><div></div>`;
    document.body.append(scroller);
    stubStyles(() => ({}));

    expect(getSlides(scroller)).toEqual(Array.from(scroller.children));
  });
});

describe("findSnapPositions", () => {
  it("finds the snap positions of slotted slides", () => {
    const { scroller, slides } = createSlottedCarousel(3);
    stubStyles((el) =>
      slides.includes(el as HTMLElement) ? { scrollSnapAlign: "start" } : {},
    );
    slides.forEach((slide, index) => {
      vi.spyOn(slide, "getBoundingClientRect").mockReturnValue({
        left: index * 300,
      } as DOMRect);
    });
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      left: 0,
    } as DOMRect);

    const state = createState();
    state.scrollerScrollWidth = 900;
    state.scrollerWidth = 300;
    findSnapPositions(scroller, state);

    expect(state.snapPositions.map(({ x }) => x)).toEqual([0, 300, 600]);
    expect(state.snapPositions.map(({ target }) => target)).toEqual(slides);
  });
});

describe("findSnapPositions at the end of the scroll range", () => {
  it("clamps positions past the end, as native scroll snapping does", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML = "<div></div><div></div><div></div><div></div>";
    document.body.append(scroller);
    const slides = Array.from(scroller.children) as HTMLElement[];
    stubStyles((el) =>
      slides.includes(el as HTMLElement) ? { scrollSnapAlign: "start" } : {},
    );
    slides.forEach((slide, index) => {
      vi.spyOn(slide, "getBoundingClientRect").mockReturnValue({
        left: index * 300,
      } as DOMRect);
    });
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      left: 0,
    } as DOMRect);

    // 4 slides of 300px in a 500px scroller: the scroll range ends at 700.
    const state = createState();
    state.scrollerScrollWidth = 1200;
    state.scrollerWidth = 500;
    findSnapPositions(scroller, state);

    // The 4th slide starts at 900, past the end: it snaps to 700 too.
    expect(state.snapPositions.map(({ x }) => x)).toEqual([0, 300, 600, 700]);
  });
});
