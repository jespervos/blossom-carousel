import { afterEach, describe, expect, it, vi } from "vitest";
import { getActiveMarkerIndex } from "./markers";
import { pageScroll } from "./scroll";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe.each([
  ["LTR", 1],
  ["RTL", -1],
] as const)("in %s", (_, dir) => {
  /** Six 300px slides, with 20px borders, in a 600px wide scrollport. */
  function createScroller({
    align = "start",
    scrolled = 0,
    padding = "0px",
    border = { start: 0, end: 0 },
  }) {
    const rect = (start: number, width: number) => {
      const left = 100 + (dir === 1 ? start : 600 - start - width);
      return { left, right: left + width, width } as DOMRect;
    };
    const scroller = document.createElement("div");
    scroller.innerHTML = "<div></div>".repeat(6);
    document.body.append(scroller);
    scroller.scrollLeft = scrolled * dir;
    const outerWidth = border.start + 600 + border.end;
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
      rect(-border.start, outerWidth),
    );
    vi.spyOn(scroller, "offsetWidth", "get").mockReturnValue(outerWidth);
    vi.spyOn(scroller, "clientWidth", "get").mockReturnValue(600);
    vi.spyOn(scroller, "scrollWidth", "get").mockReturnValue(1800);
    vi.spyOn(scroller, "clientLeft", "get").mockReturnValue(
      dir === 1 ? border.start : border.end,
    );
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      direction: dir === 1 ? "ltr" : "rtl",
      scrollSnapAlign: align,
      scrollPaddingInlineStart: padding,
      scrollPaddingInlineEnd: padding,
    } as CSSStyleDeclaration);
    const slides = Array.from(scroller.children) as HTMLElement[];
    slides.forEach((slide, index) => {
      slide.scrollIntoView = vi.fn();
      vi.spyOn(slide, "clientWidth", "get").mockReturnValue(260);
      vi.spyOn(slide, "getBoundingClientRect").mockReturnValue(
        rect(index * 300 - scrolled, 300),
      );
    });
    return { scroller, slides };
  }

  // Each case rests where the browser snaps the slide before or after the third
  it.each([
    ["next", "a scroller border", { scrolled: 300, border: { start: 20, end: 10 } }],
    ["next", "percentage padding", { scrolled: 240, padding: "10%" }],
    ["prev", "bordered slides", { scrolled: 600, align: "end" }],
    ["prev", "percentage padding", { scrolled: 660, padding: "10%", align: "end" }],
  ] as const)("pages to the %s slide with %s", (direction, _, options) => {
    const { scroller, slides } = createScroller(options);

    pageScroll(scroller, direction);

    const scrolledTo = slides.findIndex(
      (slide) => vi.mocked(slide.scrollIntoView).mock.calls.length,
    );
    expect(scrolledTo).toBe(2);
  });

  it("marks the snapped slide as active with percentage padding", () => {
    const { scroller, slides } = createScroller({ scrolled: 240, padding: "10%" });

    expect(getActiveMarkerIndex(scroller, slides)).toBe(1);
  });
});
