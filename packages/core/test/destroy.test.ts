import { afterEach, describe, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

describe("destroy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("stops listening for drags", () => {
    const scroller = document.createElement("div");
    // jsdom does not implement these
    scroller.scrollTo = vi.fn();
    scroller.scrollBy = vi.fn();
    const add = vi.spyOn(scroller, "addEventListener");
    const remove = vi.spyOn(scroller, "removeEventListener");

    const blossom = Blossom(scroller);
    blossom.hasOverflow.x = true;
    const onPointerDown = add.mock.calls.find(
      ([type]) => type === "pointerdown",
    )?.[1];
    expect(onPointerDown).toBeDefined();

    blossom.destroy();

    expect(remove).toHaveBeenCalledWith("pointerdown", onPointerDown);
  });

  it.each(["", "x mandatory"])(
    "restores inline transitions and scroll-snap-type (%j)",
    (snapType) => {
      vi.stubGlobal(
        "ResizeObserver",
        class {
          observe() {}
          disconnect() {}
        },
      );
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      const scroller = document.createElement("div");
      scroller.scrollTo = vi.fn();
      scroller.scrollBy = vi.fn();
      scroller.style.setProperty("scroll-snap-type", snapType);
      scroller.style.setProperty("transition-duration", "2s", "important");
      vi.spyOn(window, "getComputedStyle").mockReturnValue({
        scrollSnapType: "x mandatory",
        getPropertyValue: () => "",
      } as unknown as CSSStyleDeclaration);
      document.body.append(scroller);

      const blossom = Blossom(scroller);
      blossom.init();
      expect(scroller.style.getPropertyValue("scroll-snap-type")).toBe("none");

      blossom.destroy();
      expect(scroller.style.transitionDuration).toBe("2s");
      expect(scroller.style.getPropertyPriority("transition-duration")).toBe("important");
      expect(scroller.style.transitionProperty).toBe("");
      expect(scroller.style.getPropertyValue("scroll-snap-type")).toBe(
        snapType,
      );
    },
  );
});
