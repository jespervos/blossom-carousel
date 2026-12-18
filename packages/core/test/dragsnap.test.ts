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
    if (o.top !== undefined) scroller.scrollTop = o.top;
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

it("only enables dragging for horizontal overflow and stops observing on destroy", () => {
  const { scroller } = setup("x mandatory");
  Object.defineProperties(scroller, {
    clientHeight: { value: SLIDE },
    scrollHeight: { value: SLIDE * COUNT },
  });
  scroller.style.overflowY = "auto";
  scroller.style.overflowX = "hidden";
  scroller.dispatchEvent(new Event("slotchange"));
  expect(blossom!.hasOverflow).toEqual({ x: false, y: false });
  expect(scroller.hasAttribute("has-overflow")).toBe(false);
  expect(scroller.style.transitionProperty).toBe("overflow-x");

  scroller.style.overflowX = "auto";
  scroller.dispatchEvent(new Event("transitionrun"));
  expect(blossom!.hasOverflow.x).toBe(true);

  blossom!.destroy();
  blossom = undefined;
  scroller.dispatchEvent(new Event("transitionrun"));
  expect(scroller.hasAttribute("has-overflow")).toBe(false);
});

it("ignores vertical motion and preserves scrollTop through a horizontal glide", () => {
  const drag = setup("x mandatory");
  drag.scroller.scrollTop = 42;
  drag.down();
  const move = new MouseEvent("pointermove", {
    clientX: 1000, clientY: 100, cancelable: true,
  });
  window.dispatchEvent(move);
  expect(move.defaultPrevented).toBe(false);
  expect(frames).toHaveLength(0);

  drag.move(30);
  drag.move(30);
  drag.up();
  for (let i = 0; i < 400; i++) frame();
  expect(drag.scroller.scrollLeft).toBeGreaterThan(0);
  expect(drag.scroller.scrollTop).toBe(42);
});

it.each(["scrollTo", "scrollBy"] as const)(
  "stops a glide and releases scrollend on external %s",
  (method) => {
    const drag = setup("x mandatory");
    const remove = vi.spyOn(drag.scroller, "removeEventListener");
    drag.down();
    drag.move(30);
    drag.move(30);
    drag.up();
    frame();
    expect(frames.length).toBeGreaterThan(0);

    drag.scroller[method]({ left: 10 });
    expect(frames).toHaveLength(0);
    expect(remove).toHaveBeenCalledWith("scrollend", expect.any(Function), true);
    expect(drag.scroller.getAttribute("has-snap")).toBe("true");
  },
);

it("takes over a moving trackpad scroll on press and keeps the first drag delta", () => {
  const drag = setup("x mandatory");
  const wheel = (deltaX: number, deltaY = 0, cancelable = true) => {
    const event = new WheelEvent("wheel", { deltaX, deltaY, cancelable });
    drag.scroller.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(wheel(50)).toBe(false);
  drag.scroller.scrollLeft = 265;
  drag.down();
  expect(drag.scroller.scrollLeft).toBe(265);
  // An already queued native scroll can still arrive after pointerdown.
  drag.scroller.scrollLeft = 278;
  drag.scroller.dispatchEvent(new Event("scroll"));
  expect(drag.scroller.scrollLeft).toBe(265);
  expect(wheel(32)).toBe(true);
  expect(wheel(0, 40)).toBe(false);

  drag.move(-30);
  const first = drag.scroller.scrollLeft;
  expect(first).toBeLessThan(265);
  expect(wheel(20, 2)).toBe(true);
  // A non-cancelable momentum event must not stop the animation either.
  wheel(12, 0, false);
  frame();
  expect(drag.scroller.scrollLeft).toBeLessThan(first);
  drag.up();
  expect(wheel(40)).toBe(false);
  expect(frames).toHaveLength(0);
});

it.each(["pointerup", "pointercancel"])(
  "releases the hold on %s without starting a glide for a click",
  (type) => {
    const drag = setup("x mandatory");
    const end = vi.fn();
    drag.scroller.addEventListener("scrollend", end);
    drag.down();
    window.dispatchEvent(new MouseEvent(type));
    frame();
    expect(frames).toHaveLength(0);
    expect(end).not.toHaveBeenCalled();
    expect(drag.changed).toEqual([]);
    const wheel = new WheelEvent("wheel", { deltaX: 20, cancelable: true });
    drag.scroller.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
  },
);

it.each(["pointerup", "pointercancel", "destroy"])(
  "locks native horizontal scrolling during the drag and restores it on %s",
  (action) => {
    const drag = setup("x mandatory");
    const { scroller } = drag;
    scroller.style.setProperty("overflow-x", "scroll", "important");
    scroller.style.overflowY = "auto";
    scroller.scrollLeft = 265;
    drag.down();
    expect(scroller.style.overflowX).toBe("hidden");
    expect(scroller.style.overflowY).toBe("auto");

    // Neither the overflow transition nor remeasurement should disable dragging.
    scroller.dispatchEvent(new Event("transitionrun"));
    scroller.dispatchEvent(new Event("slotchange"));
    expect(blossom!.hasOverflow.x).toBe(true);
    drag.move(-35);
    expect(scroller.scrollLeft).toBeLessThan(265);
    expect(scroller.style.overflowX).toBe("hidden");

    if (action === "destroy") {
      blossom!.destroy();
      blossom = undefined;
    } else {
      window.dispatchEvent(new MouseEvent(action));
    }
    expect(scroller.style.overflowX).toBe("scroll");
    expect(scroller.style.getPropertyPriority("overflow-x")).toBe("important");
    expect(scroller.style.overflowY).toBe("auto");
  },
);

it.each(["pointerup", "pointercancel"])(
  "settles and reports the end of a glide that a press interrupts (%s)",
  (type) => {
    const drag = setup("x mandatory");
    const end = vi.fn();
    drag.scroller.addEventListener("scrollend", end);
    drag.down();
    for (let i = 0; i < 5; i++) drag.move(60);
    drag.up();
    frame();
    expect(end).not.toHaveBeenCalled();

    drag.down();
    frame();
    window.dispatchEvent(new MouseEvent(type));
    for (let i = 0; i < 300; i++) frame();
    expect(end).toHaveBeenCalledTimes(1);
    expect(drag.changed).toHaveLength(1);
    expect(drag.scroller.scrollLeft).toBeCloseTo(drag.changed[0] * SLIDE, 0);
    expect(frames).toHaveLength(0);
  },
);

it("springs back from the edge after a click during the bounce", () => {
  const drag = setup("x mandatory");
  drag.down();
  for (let i = 0; i < 5; i++) drag.move(-60);
  drag.up();
  frame();
  expect(drag.scroller.style.transform).not.toBe("");

  drag.down();
  frame();
  drag.up();
  for (let i = 0; i < 300; i++) frame();
  expect(drag.scroller.style.transform).toBe("");
});

it("only swallows the click that follows a drag", () => {
  const drag = setup("x mandatory");
  const click = () => {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    drag.scroller.dispatchEvent(event);
    return event.defaultPrevented;
  };
  drag.down();
  for (let i = 0; i < 5; i++) drag.move(60);
  drag.up();
  expect(click()).toBe(true);

  // Pressing during the glide is a plain click
  frame();
  drag.down();
  drag.up();
  expect(click()).toBe(false);

  // No click follows a canceled drag
  drag.down();
  drag.move(60);
  window.dispatchEvent(new MouseEvent("pointercancel"));
  expect(click()).toBe(false);
});

it.each([{ button: 2 }, { ctrlKey: true }])(
  "leaves a press that opens the context menu alone (%j)",
  (init) => {
    const { scroller } = setup("x mandatory");
    scroller.dispatchEvent(new MouseEvent("pointerdown", init));
    expect(scroller.style.overflowX).toBe("auto");
    const wheel = new WheelEvent("wheel", { deltaX: 20, cancelable: true });
    scroller.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
  },
);

it("only blocks native wheel scrolling while the pointer is down", () => {
  const add = vi.spyOn(HTMLElement.prototype, "addEventListener");
  const remove = vi.spyOn(HTMLElement.prototype, "removeEventListener");
  const drag = setup("x mandatory");
  const blocking = () =>
    add.mock.calls.filter(
      ([type, , options]) =>
        type === "wheel" && !(options as AddEventListenerOptions)?.passive,
    );
  expect(blocking()).toHaveLength(0);
  drag.down();
  expect(blocking()).toHaveLength(1);
  drag.up();
  expect(remove).toHaveBeenCalledWith("wheel", blocking()[0][1]);
});
