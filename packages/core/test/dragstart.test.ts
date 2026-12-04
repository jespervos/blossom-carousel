import { afterEach, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("prevents native dragging of images and links until destroyed", () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const scroller = document.createElement("div");
  scroller.innerHTML = "<div><img /></div>";
  // jsdom does not implement these
  scroller.scrollTo = vi.fn();
  scroller.scrollBy = vi.fn();
  document.body.append(scroller);
  const dragImage = () => {
    const event = new Event("dragstart", { bubbles: true, cancelable: true });
    scroller.querySelector("img")!.dispatchEvent(event);
    return event.defaultPrevented;
  };

  const blossom = Blossom(scroller);
  blossom.init();
  expect(dragImage()).toBe(true);

  blossom.destroy();
  expect(dragImage()).toBe(false);
});
