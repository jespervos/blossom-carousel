import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

let blossom: ReturnType<typeof Blossom>;
let scroller: HTMLElement;
let button: HTMLElement;
let onClick: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  scroller = document.createElement("div");
  // jsdom does not implement these
  scroller.scrollTo = vi.fn();
  scroller.scrollBy = vi.fn();
  button = document.createElement("button");
  onClick = vi.fn();
  button.addEventListener("click", onClick);
  document.body.append(scroller, button);
  blossom = Blossom(scroller);
  blossom.init();
  blossom.hasOverflow.x = true;
});

afterEach(() => {
  blossom.destroy();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function pointer(target: EventTarget, type: string, clientX = 0) {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX }));
}

function drag() {
  pointer(scroller, "pointerdown", 100);
  pointer(window, "pointermove", 50);
}

function press() {
  pointer(button, "pointerdown");
  pointer(button, "pointerup");
  button.click();
}

it("blocks the click that ends a drag", () => {
  drag();
  pointer(button, "pointerup", 50);
  button.click();
  expect(onClick).not.toHaveBeenCalled();

  press();
  expect(onClick).toHaveBeenCalledOnce();
});

it("keeps the next click when a drag ends without a click", () => {
  drag();
  pointer(window, "pointerup", 50);
  press();
  expect(onClick).toHaveBeenCalledOnce();
});

it("keeps the next click when a drag ends without a pointerup", () => {
  drag();
  press();
  expect(onClick).toHaveBeenCalledOnce();
});
