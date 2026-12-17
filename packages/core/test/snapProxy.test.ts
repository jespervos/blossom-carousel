import { afterEach, describe, expect, it, vi } from "vitest";
import { createSnapProxy, supportsSnapProxy } from "../src/snapProxy";

function slides(count: number): HTMLElement[] {
  return Array.from({ length: count }, () => document.createElement("div"));
}

const align = (el: HTMLElement) => [
  el.style.getPropertyValue("scroll-snap-align"),
  el.style.getPropertyPriority("scroll-snap-align"),
];

describe("snapProxy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("only leaves the active target snappable, with a snap area covering the scroll range", () => {
    const [a, b, c] = slides(3);
    const proxy = createSnapProxy();

    proxy.engage([a, b, c], b, 2000);

    expect(proxy.engaged).toBe(true);
    expect(align(a)).toEqual(["none", "important"]);
    expect(align(c)).toEqual(["none", "important"]);
    expect(align(b)).toEqual(["", ""]);
    expect(b.style.getPropertyValue("scroll-margin-left")).toBe("2000px");
    expect(b.style.getPropertyValue("scroll-margin-right")).toBe("2000px");
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("");
  });

  it("moves the snap area to a new active target", () => {
    const [a, b, c] = slides(3);
    const proxy = createSnapProxy();
    proxy.engage([a, b, c], a, 2000);

    proxy.setActive(c);

    expect(align(a)).toEqual(["none", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("");
    expect(align(c)).toEqual(["", ""]);
    expect(c.style.getPropertyValue("scroll-margin-left")).toBe("2000px");
  });

  it("keeps the author's inline styles on the active target and restores them all on release", () => {
    const [a, b] = slides(2);
    a.style.setProperty("scroll-snap-align", "start", "important");
    a.style.setProperty("scroll-margin-left", "12px");
    b.style.setProperty("scroll-snap-align", "center");
    b.style.setProperty("translate", "10px 0");
    const proxy = createSnapProxy();

    proxy.engage([a, b], a, 2000);
    expect(align(a)).toEqual(["start", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("2000px");

    // Other code (e.g. repeat) keeps styling slides while the proxy is engaged
    b.style.setProperty("translate", "20px 0");
    proxy.release();

    expect(proxy.engaged).toBe(false);
    expect(align(a)).toEqual(["start", "important"]);
    expect(a.style.getPropertyValue("scroll-margin-left")).toBe("12px");
    expect(a.style.getPropertyValue("scroll-margin-right")).toBe("");
    expect(align(b)).toEqual(["center", ""]);
    expect(b.style.getPropertyValue("translate")).toBe("20px 0");
  });

  it("does nothing when moved while released", () => {
    const [a, b] = slides(2);
    const proxy = createSnapProxy();

    proxy.setActive(a);
    proxy.release();

    expect(a.getAttribute("style")).toBeNull();
    expect(b.getAttribute("style")).toBeNull();
  });

  it("restores the previous targets when engaged again", () => {
    const [a, b, c] = slides(3);
    const proxy = createSnapProxy();
    proxy.engage([a, b], a, 2000);

    // b was removed from the carousel, c was added
    proxy.engage([a, c], c, 2000);

    expect(b.style.getPropertyValue("scroll-snap-align")).toBe("");
    expect(align(a)).toEqual(["none", "important"]);
    expect(c.style.getPropertyValue("scroll-margin-left")).toBe("2000px");
  });

  it("is only supported where scroll-state container queries are", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    expect(supportsSnapProxy()).toBe(false);

    vi.stubGlobal("CSS", {
      supports: (prop: string, value: string) =>
        prop === "container-type" && value === "scroll-state",
    });
    expect(supportsSnapProxy()).toBe(true);
  });
});
