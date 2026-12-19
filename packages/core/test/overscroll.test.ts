import { afterEach, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

// 800px of slides in a 100px scroller, so the scroll range is 700px
it.each([
  ["ltr", 0, []],
  ["ltr", 300, []],
  ["ltr", 700, []],
  ["ltr", -20, [20]],
  ["ltr", 720, [-20]],
  ["rtl", 0, []],
  ["rtl", -300, []],
  ["rtl", -700, []],
  ["rtl", 20, [-20]],
  ["rtl", -720, [20]],
])("reports native overscroll in %s at scrollLeft %i", (dir, scrollLeft, expected) => {
  let measure = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const scroller = document.createElement("div");
  scroller.style.direction = dir;
  Object.defineProperties(scroller, {
    clientWidth: { value: 100 },
    scrollWidth: { value: 800 },
    scrollLeft: { value: scrollLeft },
  });
  // jsdom does not implement these
  scroller.scrollTo = vi.fn();
  scroller.scrollBy = vi.fn();
  document.body.append(scroller);
  const overscroll: number[] = [];
  scroller.addEventListener("overscroll", (e) =>
    overscroll.push((e as CustomEvent).detail.left),
  );

  const blossom = Blossom(scroller);
  blossom.init();
  measure();
  scroller.dispatchEvent(new Event("scroll"));
  blossom.destroy();

  expect(overscroll).toEqual(expected);
});
