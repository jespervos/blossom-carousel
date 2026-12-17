import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Blossom } from "../src/index";

const SLIDE = 100;
const COUNT = 8;
let frames: FrameRequestCallback[] = [];
let now = 0;
let blossom: ReturnType<typeof Blossom> | undefined;

beforeEach(() => {
  frames = [];
  now = 0;
  // jsdom looks like a touch device, where Blossom leaves dragging to the browser
  Reflect.deleteProperty(window, "ontouchmove");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private measure: () => void) {}
      observe() {
        frames.push(() => this.measure());
      }
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
    frames.push(fn),
  );
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  blossom?.destroy();
  blossom = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function frame() {
  now += 1000 / 60;
  const work = frames;
  frames = [];
  work.forEach((fn) => fn(now));
}

function setup(snapType: string) {
  const scroller = document.createElement("div");
  scroller.style.setProperty("overflow-x", "auto");
  let left = 0;
  const max = SLIDE * (COUNT - 1);
  Object.defineProperties(scroller, {
    clientWidth: { value: SLIDE },
    scrollWidth: { value: SLIDE * COUNT },
    scrollLeft: { get: () => left, set: (x) => (left = x) },
  });
  scroller.scrollTo = ((o: ScrollToOptions) => {
    left = Math.max(0, Math.min(max, o.left ?? 0));
  }) as typeof scroller.scrollTo;
  scroller.scrollBy = vi.fn();
  const rect = (x: number, width: number) =>
    ({ left: x, right: x + width, width, top: 0, bottom: 0, height: 0 }) as DOMRect;
  scroller.getBoundingClientRect = () => rect(0, SLIDE);
  for (let i = 0; i < COUNT; i++) {
    const slide = document.createElement("div");
    slide.id = String(i);
    Object.defineProperty(slide, "clientWidth", { value: SLIDE });
    slide.getBoundingClientRect = () => rect(i * SLIDE - left, SLIDE);
    scroller.append(slide);
  }
  document.body.append(scroller);

  // jsdom does not know the scroll snap properties
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
    const styles = original(el);
    return new Proxy(styles, {
      get(target, prop) {
        if (prop === "scrollSnapAlign")
          return el.parentElement === scroller ? "start" : "none";
        if (prop === "scrollSnapType") return snapType;
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });

  const changing: number[] = [];
  const changed: number[] = [];
  const id = (e: any) =>
    Number((e.snapTargetInline ?? e.detail.snapTargetInline).id);
  scroller.addEventListener("scrollsnapchanging", (e) => changing.push(id(e)));
  scroller.addEventListener("scrollsnapchange", (e) => changed.push(id(e)));

  blossom = Blossom(scroller);
  blossom.init();
  for (let i = 0; i < 3; i++) frame();

  let x = 1000;
  const fire = (type: string, el: EventTarget) =>
    el.dispatchEvent(new MouseEvent(type, { clientX: x, bubbles: true }));
  return {
    scroller,
    changing,
    changed,
    down: () => fire("pointerdown", scroller),
    move(delta: number) {
      x -= delta;
      fire("pointermove", window);
      frame();
    },
    up: () => fire("pointerup", window),
  };
}

it("hands over to each neighbour once during an uneven drag", () => {
  const drag = setup("x mandatory");
  drag.down();
  // One direction, with the stops and bursts of a real mouse
  for (let i = 0; i < 12; i++) {
    for (const delta of [14, 2, 0, 0, 12, 0, 1, 0]) drag.move(delta);
  }

  expect(drag.changing).toEqual([1, 2, 3]);
});

it("reports the slide a free proximity glide stops at", () => {
  const drag = setup("x proximity");
  drag.down();
  drag.move(20);
  // Projected to land past the last slide, too far from it to snap
  drag.move(190);
  drag.up();
  const beforeGlide = drag.changing.at(-1);
  for (let i = 0; i < 400; i++) frame();

  const resting = Math.round(drag.scroller.scrollLeft / SLIDE);
  expect(resting).toBeGreaterThan(beforeGlide!);
  expect(drag.changed).toEqual([resting]);
});

it("reports the new slide soon after the glide stops moving", () => {
  const drag = setup("x mandatory");
  drag.down();
  for (let i = 0; i < 6; i++) drag.move(30);
  drag.up();

  let stillSince = 0;
  let count = 0;
  let previous = drag.scroller.scrollLeft;
  while (!drag.changed.length && count < 400) {
    frame();
    count++;
    const left = drag.scroller.scrollLeft;
    if (Math.abs(left - previous) > 0.1) stillSince = count;
    previous = left;
  }

  expect(drag.changed).toHaveLength(1);
  expect(previous).toBeCloseTo(drag.changed[0] * SLIDE, 0);
  expect(count - stillSince).toBeLessThan(15);
});
