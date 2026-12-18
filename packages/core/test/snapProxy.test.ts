import { describe, expect, it } from "vitest";
import { createSnapProxy } from "../src/snapProxy";
import { createState } from "../src/state";

function setup(count: number) {
  const slides = Array.from({ length: count }, () =>
    document.createElement("div"),
  );
  const state = createState();
  state.scrollerScrollWidth = 1000;
  state.snapTargets = slides;
  const proxy = createSnapProxy(state);
  return {
    slides,
    state,
    proxy,
    hold(target: HTMLElement) {
      state.activeSnapPosition = { target, x: 0 };
      proxy.hold();
    },
  };
}

const align = (el: HTMLElement) => [
  el.style.getPropertyValue("scroll-snap-align"),
  el.style.getPropertyPriority("scroll-snap-align"),
];

describe("snapProxy", () => {
  it("only leaves the active target snappable, with a snap area covering the scroll range", () => {
    const { slides, hold } = setup(3);
    const [a, b, c] = slides;

    hold(b);

    expect(align(a)).toEqual(["none", "important"]);
    expect(align(c)).toEqual(["none", "important"]);
    expect(align(b)).toEqual(["", ""]);
    for (const side of ["right", "left"]) {
      expect(b.style.getPropertyValue(`scroll-margin-${side}`)).toBe("2000px");
      expect(a.style.getPropertyValue(`scroll-margin-${side}`)).toBe("");
    }
  });

  it("moves the snap area to a new active target", () => {
    const { slides, hold } = setup(3);
    const [a, b, c] = slides;
    hold(a);

    hold(c);

    expect(align(a)).toEqual(["none", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("");
    expect(align(b)).toEqual(["none", "important"]);
    expect(align(c)).toEqual(["", ""]);
    expect(c.style.getPropertyValue("scroll-margin-left")).toBe("2000px");
  });

  it("keeps the author's inline styles on the active target and restores them all on release", () => {
    const { slides, proxy, hold } = setup(2);
    const [a, b] = slides;
    a.style.setProperty("scroll-snap-align", "start", "important");
    a.style.setProperty("scroll-margin-left", "12px");
    b.style.setProperty("scroll-snap-align", "center");
    b.style.setProperty("translate", "10px 0");

    hold(a);
    expect(align(a)).toEqual(["start", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("2000px");

    // Other code (e.g. repeat) keeps styling slides while the proxy holds them
    b.style.setProperty("translate", "20px 0");
    // Moving there and back must not lose the originals
    hold(b);
    hold(a);
    proxy.release();

    expect(align(a)).toEqual(["start", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("12px");
    expect(a.style.getPropertyValue("scroll-margin-right")).toBe("");
    expect(align(b)).toEqual(["center", ""]);
    expect(b.style.getPropertyValue("translate")).toBe("20px 0");
  });

  it("does nothing when released without holding", () => {
    const { slides, proxy } = setup(2);

    proxy.release();

    for (const el of slides) expect(el.getAttribute("style")).toBeNull();
  });

  it("takes on new targets after a release", () => {
    const { slides, state, proxy, hold } = setup(2);
    const [a, b] = slides;
    const c = document.createElement("div");
    hold(a);

    // b was removed from the carousel, c was added
    proxy.release();
    state.snapTargets = [a, c];
    hold(c);

    expect(align(b)).toEqual(["", ""]);
    expect(align(a)).toEqual(["none", "important"]);
    expect(c.style.getPropertyValue("scroll-margin-left")).toBe("2000px");
  });
});
