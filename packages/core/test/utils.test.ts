import { afterEach, describe, expect, it, vi } from "vitest";
import { clamp, lerp, project, resolveCSSLength, round } from "../src/utils";

describe("clamp", () => {
  it("returns the value when it is already in range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("limits values below and above the range", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});

describe("lerp", () => {
  it("returns the start and end values at the edges", () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 1)).toBe(20);
  });

  it("returns the midpoint at t = 0.5", () => {
    expect(lerp(10, 20, 0.5)).toBe(15);
  });
});

describe("round", () => {
  it("rounds to the requested precision", () => {
    expect(round(3.14159, 2)).toBe(3.14);
    expect(round(3.14159, 3)).toBe(3.142);
  });
});

describe("project", () => {
  it("projects the resting position from target, velocity, and friction", () => {
    expect(project(100, 50, 0.5)).toBe(200);
  });
});

describe("resolveCSSLength", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["24px", 24],
    ["0", 0],
    ["auto", 0],
    ["normal", 0],
    ["10%", 60],
    ["calc(10% + 5px)", 65],
  ])("resolves %s", (value, expected) => {
    const parent = document.createElement("div");
    vi.spyOn(parent, "clientWidth", "get").mockReturnValue(600);
    // jsdom has no layout, so size the measured element from its styles
    vi.spyOn(
      HTMLElement.prototype,
      "getBoundingClientRect",
    ).mockImplementation(function (this: HTMLElement) {
      const [, percent, px = 0] = this.style.width.match(/([\d.]+)%(?: \+ (\d+)px)?/)!;
      const width = parseFloat(this.parentElement!.style.width);
      return { width: (width * +percent) / 100 + +px } as DOMRect;
    });

    expect(resolveCSSLength(parent, value)).toBe(expected);
  });
});
