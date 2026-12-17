import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

let blossom: ReturnType<typeof Blossom> | undefined;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
    const styles = original(el);
    return new Proxy(styles, {
      get(target, prop) {
        if (prop === "scrollSnapType") return "x mandatory";
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
});

afterEach(() => {
  blossom?.destroy();
  blossom = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function usesProxy(css: unknown): boolean {
  vi.stubGlobal("CSS", css);
  const scroller = document.createElement("div");
  scroller.scrollTo = vi.fn();
  scroller.scrollBy = vi.fn();
  document.body.append(scroller);
  blossom = Blossom(scroller);
  blossom.init();
  return scroller.hasAttribute("snap-proxy");
}

it("uses the snap proxy where scroll-state container queries are supported", () => {
  expect(
    usesProxy({
      supports: (prop: string, value: string) =>
        prop === "container-type" && value === "scroll-state",
    }),
  ).toBe(true);
});

it.each([
  ["are not supported", { supports: () => false }],
  ["cannot be detected", undefined],
])("leaves the snap proxy off where they %s", (_, css) => {
  expect(usesProxy(css)).toBe(false);
});
