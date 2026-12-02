import "./style.css";
import type { Point, HasOverflow, CarouselOptions, AlignOption } from "./types";

export type { AlignOption, CarouselOptions, HasOverflow } from "./types";
import StyleObserver, { ReturnFormat } from '@bramus/style-observer';
import { createState } from "./state";
import { damp, round, resolveCSSLength } from "./utils";
import { FRICTION, DAMPING } from "./constants";
import { dispatchOverscrollEvent, dispatchScrollEndEvent } from "./events";
import {
  findSnapPositions,
  onScrollSnapChange,
  onSnapChanging,
  dragSnap,
  shouldSnap,
} from "./snap";
import { prev, next } from "./methods";


/** px of scroll range before the slides of a repeating carousel (see style.css) */
const REPEAT_ROOM = 500000;
const REST_EVENTS = ["touchstart", "touchend", "touchcancel", "scrollend"];

const scrollIntoViewInterceptors = new Map<HTMLElement, (target: Element) => void>();
let originalScrollIntoView: typeof Element.prototype.scrollIntoView | null = null;

function registerScrollIntoViewIntercept(
  scroller: HTMLElement,
  onExternalScroll: (target: Element) => void,
): () => void {
  if (scrollIntoViewInterceptors.size === 0) {
    originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (
      arg?: boolean | ScrollIntoViewOptions,
    ): void {
      for (const callback of scrollIntoViewInterceptors.values()) {
        callback(this);
      }
      return originalScrollIntoView!.call(this, arg);
    };
  }

  scrollIntoViewInterceptors.set(scroller, onExternalScroll);

  return () => {
    scrollIntoViewInterceptors.delete(scroller);
    if (scrollIntoViewInterceptors.size === 0 && originalScrollIntoView) {
      Element.prototype.scrollIntoView = originalScrollIntoView;
      originalScrollIntoView = null;
    }
  };
}

export const Blossom = (scroller: HTMLElement, options: CarouselOptions = {}) => {
  const state = createState();
  state.scroller = scroller;
  let snap = <boolean>true;
  const pointerStart: Point = { x: 0, y: 0 };
  const target: Point = { x: 0, y: 0 };
  const velocity: Point = { x: 0, y: 0 };
  const distanceMovedSincePointerDown: Point = new Proxy(
    { x: 0, y: 0 },
    {
      set(target, prop: keyof Point, value) {
        const old = target[prop];
        if (old === value) return true;

        target[prop] = value;

        if (target.x >= 10 || target.y >= 10) {
          isTicking.value = true;
        }

        return true;
      },
    },
  );
  const hasOverflow: HasOverflow = new Proxy(
    { x: false, y: false },
    {
      set(target, prop: keyof HasOverflow, value) {
        const old = target[prop];
        if (old === value) return true;

        target[prop] = value;

        if (target.x || target.y) {
          scroller.setAttribute("has-overflow", "true");
          scroller.addEventListener("pointerdown", onPointerDown);
          scroller.addEventListener("wheel", onWheel, { passive: true });
        } else {
          scroller.removeAttribute("has-overflow");
          scroller.removeEventListener("pointerdown", onPointerDown);
          scroller.removeEventListener("wheel", onWheel);
        }

        return true;
      },
    },
  );
  let raf: number | null = null;
  let links: NodeListOf<HTMLAnchorElement> | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let mutationObserver: MutationObserver | null = null;
  let restoreScrollMethods: () => void;
  let styleObserver: StyleObserver | null = null;
  let hasTouch = false;

  function init() {
    scroller?.setAttribute("blossom-carousel", "true");
    links = scroller?.querySelectorAll("a[href]") || null;
    links?.forEach((el) => {
      el.addEventListener("click", onLinkClick);
    });
    window.addEventListener("keydown", onKeydown);
    scroller.addEventListener("scroll", onScroll);
    if (options?.repeat) {
      REST_EVENTS.forEach((type) =>
        scroller.addEventListener(type, onRest, { passive: true }),
      );
    }

    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(scroller);

    mutationObserver = new MutationObserver(onMutation);
    mutationObserver.observe(scroller, {
      attributes: false,
      childList: true,
      subtree: true,
    });

    styleObserver = new StyleObserver(
      (values) => {
        hasOverflow.x =
        !hasTouch &&
        state.scrollerScrollWidth > state.scrollerWidth &&
        ["auto", "scroll"].includes((typeof values["overflow-x"] === "string" ? values["overflow-x"] : values["overflow-x"].value));
        hasOverflow.y =
        !hasTouch &&
        state.scrollerScrollHeight > state.scrollerHeight &&
        ["auto", "scroll"].includes((typeof values["overflow-y"] === "string" ? values["overflow-y"] : values["overflow-y"].value));
      },                                                 
      {
        properties: ['overflow-x', 'overflow-y'],
        returnFormat: ReturnFormat.OBJECT,
      }
    );
    styleObserver.observe(scroller);

    const hasMouse = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;

    state.dir = scroller.closest('[dir="rtl"]') ? -1 : 1;

    const { scrollSnapType } = window.getComputedStyle(scroller);
    state.hasSnap = scrollSnapType !== "none";
    state.snapMandatory = scrollSnapType.includes("mandatory");
    scroller.style.setProperty("--snap-type", scrollSnapType);
    if (hasMouse) {
      scroller.style.setProperty("scroll-snap-type", "none");
    }

    scroller.setAttribute("has-snap", snap ? "true" : "false");
    scroller.setAttribute("has-repeat", options?.repeat ? "true" : "false");
    // before the ResizeObserver first reports: it may not find its target
    // resized again from its own callback
    if (options?.repeat) measureRepeat();

    restoreScrollMethods = registerScrollIntoViewIntercept(scroller, (target) => {
      if (target === scroller || scroller.contains(target))
        isTicking.value = false;
    });
  }

  function destroy() {
    scroller.removeAttribute("blossom-carousel");
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    styleObserver?.unobserve(scroller);
    if (raf) cancelAnimationFrame(raf);

    window.removeEventListener("keydown", onKeydown);
    scroller.removeEventListener("scroll", onScroll);
    REST_EVENTS.forEach((type) => scroller.removeEventListener(type, onRest));
    window.clearTimeout(restTimer);
    loopSlides.forEach(({ el }) => (el.style.translate = ""));

    links?.forEach((el) => {
      el.removeEventListener("click", onLinkClick);
    });

    restoreScrollMethods?.();
    scroller.scrollTo = originalScrollTo;
    scroller.scrollBy = originalScrollBy;
  }

  function onLinkClick(e: MouseEvent): void {
    if (distanceMovedSincePointerDown.x > 10) {
      e.preventDefault();
    }
  }

  function onResize(): void {
    if (!scroller) return;
    if (options?.repeat) measureRepeat();

    hasTouch = "ontouchmove" in window;
    state.scrollerScrollWidth = scroller.scrollWidth;
    state.scrollerWidth = scroller.clientWidth;
    state.scrollerScrollHeight = scroller.scrollHeight;
    state.scrollerHeight = scroller.clientHeight;

    const styles = window.getComputedStyle(scroller);
    hasOverflow.x =
      !hasTouch &&
      state.scrollerScrollWidth > state.scrollerWidth &&
      ["auto", "scroll"].includes(styles.getPropertyValue("overflow-x"));
    hasOverflow.y =
      !hasTouch &&
      state.scrollerScrollHeight > state.scrollerHeight &&
      ["auto", "scroll"].includes(styles.getPropertyValue("overflow-y"));
    state.padding.end = resolveCSSLength(scroller, styles.paddingInlineEnd);
    state.padding.start = resolveCSSLength(scroller, styles.paddingInlineStart);
    state.scrollPadding.start = resolveCSSLength(scroller, styles.scrollPaddingInlineStart);
    state.scrollPadding.end = resolveCSSLength(scroller, styles.scrollPaddingInlineEnd);
    state.dir = scroller.closest('[dir="rtl"]') ? -1 : 1;
    state.end =
      (state.scrollerScrollWidth - state.scrollerWidth - 4) * state.dir;

    if (state.hasSnap) {
      findSnapPositions(scroller, state);
    } else {
      state.slidePositions = Array.from(scroller.children).map((el) => {
        const rect = (el as HTMLElement).getBoundingClientRect();
        const scrollerRect = scroller.getBoundingClientRect();
        const left = rect.left - scrollerRect.left + scroller.scrollLeft;
        return {
          target: el as HTMLElement,
          x: left - state.scrollPadding.start,
          y: 0,
          width: rect.width,
          height: rect.height,
        };
      });
    }
    if (options?.repeat) onRepeat(null, null);
  }

  function onMutation(): void {
    onResize();
  }

  function onScroll() {
    if (period) {
      onRepeat(null, null);
      restSoon();
      return;
    }

    if (state.isDragging || !scroller) return;

    const scrollStart = scroller.scrollLeft;

    if (scrollStart < 0) {
      dispatchOverscrollEvent(scroller, { left: scrollStart * -1 });
    } else if (scrollStart > state.scrollerScrollWidth - state.scrollerWidth) {
      dispatchOverscrollEvent(scroller, {
        left:
          scrollStart * -1 + state.scrollerScrollWidth - state.scrollerWidth,
      });
    }
  }

  /*********************
   **** Drag events ****
   *********************/

  const virtualScroll: Point = {
    x: 0,
    y: 0,
  };

  function onPointerDown(e: PointerEvent): void {
    if (!scroller) return;

    if (hasOverflow.x) {
      virtualScroll.x = scroller.scrollLeft;
      target.x = scroller.scrollLeft;
      pointerStart.x = e.clientX;
      velocity.x = 0;
    }

    if (hasOverflow.y) {
      virtualScroll.y = scroller.scrollTop;
      target.y = scroller.scrollTop;
      pointerStart.y = e.clientY;
      velocity.y = 0;
    }

    distanceMovedSincePointerDown.x = 0;
    state.isDragging = true;

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  function onPointerMove(e: PointerEvent): void {
    e.preventDefault();

    if (hasOverflow.x) {
      const deltaX = pointerStart.x - e.clientX;
      target.x += deltaX;
      velocity.x += deltaX;
      pointerStart.x = e.clientX;
      distanceMovedSincePointerDown.x += Math.abs(deltaX);
    }

    if (hasOverflow.y) {
      const deltaY = pointerStart.y - e.clientY;
      target.y += deltaY;
      velocity.y += deltaY;
      pointerStart.y = e.clientY;
      distanceMovedSincePointerDown.y += Math.abs(deltaY);
    }
  }

  function onPointerUp(): void {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);

    state.isDragging = false;

    if (distanceMovedSincePointerDown.x <= 10) return;
    if (hasOverflow.x) velocity.x *= 2;
    if (hasOverflow.y) velocity.y *= 2;

    if (shouldSnap(target.x, velocity.x, FRICTION, state) || target.x < 0 || target.x > state.end) {
      velocity.x = dragSnap(target.x, velocity.x, FRICTION, state);
    }
    preventGlobalClick();
  }

  function onWheel(e: WheelEvent): void {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      isTicking.value = false;
      if (state.isDragging || !scroller) return;
      if (hasOverflow.x) virtualScroll.x = scroller.scrollLeft;
      if (hasOverflow.y) virtualScroll.y = scroller.scrollTop;
    }
  }

  function onKeydown(e: KeyboardEvent): void {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      isTicking.value = false;
  }

  /*********************
   ******* REPEAT ******
   *********************/

  // The scroll range is many loops long, with the slides in the middle of it
  // (see style.css). While a scroll is under way only slides are moved, a
  // whole loop at a time and out of view. The scroll itself is only put back
  // among the slides once it has come to rest: a touch scroll doesn't survive
  // being moved. On a touch screen that is when the browser's scrollend says
  // so, as iOS doesn't report a finger that lands on a moving carousel.
  // Elsewhere, and without scrollend, it is when the scroll has gone quiet.

  /** one loop's length; 0 while the carousel doesn't loop */
  let period = 0;
  /** the scroll position that has the start of the loop in the centre */
  let home = 0;
  let loopSlides: Array<{ el: HTMLElement; left: number; right: number }> = [];
  let touching = false;
  let restTimer = 0;

  function measureRepeat(): void {
    if (scroller.getAttribute("has-repeat") !== "true" || !scroller.clientWidth)
      return;

    const slides = Array.from(scroller.children) as HTMLElement[];
    // measured in their own places
    slides.forEach((slide) => (slide.style.translate = ""));
    const origin =
      scroller.getBoundingClientRect().left +
      scroller.clientLeft -
      scroller.scrollLeft;
    let start = Infinity;
    let end = -Infinity;
    loopSlides = [];
    for (const el of slides) {
      const { left, right, width } = el.getBoundingClientRect();
      if (!width) continue;
      start = Math.min(start, left - origin);
      end = Math.max(end, right - origin);
      loopSlides.push({ el, left: left - origin, right: right - origin });
    }
    // the first slide follows the last after the same gap as the second
    // follows the first
    let lead = -Infinity;
    let next = Infinity;
    for (const { left, right } of loopSlides) {
      if (left < start + 1) lead = Math.max(lead, right);
      else next = Math.min(next, left);
    }
    period = loopSlides.length
      ? end - start + (next < Infinity ? next - lead : 0)
      : 0;
    if (!period) return;

    // without the room before the slides (RTL, a grid with columns of its
    // own) the carousel stays a normal one. not while the room is only
    // missing because the stylesheet has yet to load
    if (state.dir === -1 || start < REPEAT_ROOM / 2) {
      if (window.getComputedStyle(scroller, "::before").content !== "none")
        scroller.setAttribute("has-repeat", "false");
      period = 0;
      return;
    }

    home = start - scroller.clientWidth / 2;
    // on load the scroll is still in the room before the slides
    if (scroller.scrollLeft < REPEAT_ROOM / 2) {
      __scrollingInternally = true;
      scroller.scrollTo({
        left: home + scroller.scrollLeft,
        behavior: "instant" as ScrollBehavior,
      });
    }
  }

  function onRepeat(_: null | undefined, x: number | null): void {
    if (!scroller || !period) return;

    const centre = (x ?? scroller.scrollLeft) + state.scrollerWidth / 2;
    // every slide is shown in the loop nearest the centre of the viewport, so
    // it only ever moves while it is out of view
    for (const { el, left, right } of loopSlides) {
      const shift = period * Math.round((centre - (left + right) / 2) / period);
      if (Math.abs((parseFloat(el.style.translate) || 0) - shift) > 0.1)
        el.style.translate = shift ? `${shift}px` : "";
    }
  }

  function onRest(e: Event): void {
    if ("touches" in e) touching = (e as TouchEvent).touches.length > 0;
    restSoon(true);
  }

  /**
   * Puts the rest off. It is set again for a touch or scrollend (`ended`), and
   * for any scroll event where going quiet is as much as there is to go by:
   * without a touch screen, or where the browser has no scrollend.
   */
  function restSoon(ended?: boolean): void {
    window.clearTimeout(restTimer);
    if (period && (ended || !hasTouch || !("onscrollend" in window)))
      restTimer = window.setTimeout(onRepeatRest, 150);
  }

  function onRepeatRest(): void {
    if (!period || touching || state.isDragging || isTicking.value) return;

    // whole loops on from the slides' own places looks the same: back to them
    // (a scroll position at the very start of the loop can read a fraction short)
    const lap = Math.floor((scroller.scrollLeft - home + 1) / period);
    if (!lap) return;
    const left = scroller.scrollLeft - lap * period;
    onRepeat(null, left);
    __scrollingInternally = true;
    scroller.scrollTo({ left, behavior: "instant" as ScrollBehavior });
  }

  /******************
   ***** Ticker *****
   ******************/

  function onScrollEnd(e: Event) {
    if (isTicking.value) {
      e.stopPropagation();
    }
  }

  type TickingState = { value: boolean };
  const isTicking: TickingState = new Proxy(
    { value: false },
    {
      set(ticking: TickingState, prop: keyof TickingState, value: boolean) {
        snap = !value;
        // something else is about to scroll: the repeat rest keeps out of its way
        if (!value) restSoon();
        const old = ticking[prop];
        if (old === value) return true;

        if (!scroller) return false;

        scroller.setAttribute("has-snap", snap ? "true" : "false");

        // start ticker
        if (value && !isTicking.value) {
          lastTick = performance.now();
          if (hasOverflow.x) target.x = scroller.scrollLeft;
          if (hasOverflow.y) target.y = scroller.scrollTop;

          scroller.addEventListener("scrollend", onScrollEnd, {
            capture: true,
            passive: false,
          });

          if (!raf) {
            raf = requestAnimationFrame(tick);
          }
        }
        // stop ticker
        else if (!value) {
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          scroller.removeEventListener("scrollend", onScrollEnd);
        }

        ticking[prop] = value;

        return true;
      },
    },
  );

  let frameDelta = 0;
  let lastTick = 0;
  function tick(t: number): void {
    raf = requestAnimationFrame(tick);
    frameDelta = t - lastTick;

    if (!scroller) return;

    if (hasOverflow.x) {
      velocity.x *= FRICTION;
      if (!state.isDragging) {
        target.x += velocity.x;
        virtualScroll.x = damp(virtualScroll.x, target.x, DAMPING, frameDelta);
      } else {
        virtualScroll.x = damp(virtualScroll.x, target.x, FRICTION, frameDelta);
      }
    }

    if (hasOverflow.y) {
      velocity.y *= FRICTION;
      if (!state.isDragging) {
        target.y += velocity.y;
        virtualScroll.y = damp(virtualScroll.y, target.y, DAMPING, frameDelta);
      } else {
        virtualScroll.y = damp(virtualScroll.y, target.y, FRICTION, frameDelta);
      }
    }

    if (period) {
      // the ticker runs the scroll itself, so it can move it at the seam
      const lap = Math.floor((virtualScroll.x - home) / period);
      virtualScroll.x -= lap * period;
      target.x -= lap * period;
    }

    __scrollingInternally = true;
    scroller.scrollTo({
      left: virtualScroll.x,
      top: virtualScroll.y,
      behavior: "instant" as ScrollBehavior,
    });

    if (state.isDragging && state.hasSnap) {
      onSnapChanging(target.x, velocity.x, FRICTION, state);
    }

    if (!state.isDragging && round(velocity.x, 12) === 0) {
      isTicking.value = false;
      dispatchScrollEndEvent(scroller);
      if (state.hasSnap) {
        onScrollSnapChange(state);
      }
    }

    if (!period) {
      applyRubberBanding(round(virtualScroll.x, 2));
    } else {
      onRepeat(null, virtualScroll.x);
    }

    lastTick = t;
  }

  let rubberBandOffset = 0;
  function applyRubberBanding(left: number): void {
    if (!scroller) return;

    //TODO: add support for vertical rubber banding
    const edge = state.end;

    let targetOffset = 0;
    if (left * state.dir <= 0) {
      targetOffset = state.isDragging ? left * -0.2 : 0;
    } else if (left * state.dir > edge * state.dir) {
      targetOffset = state.isDragging ? (left - edge) * -0.2 : 0;
    }
    rubberBandOffset = damp(
      rubberBandOffset,
      targetOffset,
      state.isDragging ? 0.8 : DAMPING,
      frameDelta,
    );

    if (Math.abs(rubberBandOffset) > 0.01) {
      const evt = dispatchOverscrollEvent(scroller, { left: rubberBandOffset });
      if (evt.defaultPrevented) return;
      scroller.style.transform = `translateX(${round(rubberBandOffset, 3)}px)`;
      return;
    }

    scroller.style.transform = "";
    rubberBandOffset = 0;
  }

  /******************************
   ********* METHODS **************
   ******************************/

  let __scrollingInternally = false;

  const originalScrollTo = scroller.scrollTo;
  const originalScrollBy = scroller.scrollBy;

  const scrollTo = scroller.scrollTo.bind(scroller);
  scroller.scrollTo = function (...args: any[]) {
    const internal = __scrollingInternally === true;
    if (!internal) isTicking.value = false;
    __scrollingInternally = false;
    scrollTo(...args);
  };

  const scrollBy = scroller.scrollBy.bind(scroller);
  scroller.scrollBy = function (...args: any[]) {
    const internal = __scrollingInternally === true;
    if (!internal) isTicking.value = false;
    __scrollingInternally = false;
    scrollBy(...args);
  };

  /******************************
   ********* UTILS **************
   ******************************/

  function preventGlobalClick(): void {
    const clickPreventHandler = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      window.removeEventListener("click", clickPreventHandler, true);
    };
    // Use capture phase to catch the event before it reaches the element
    window.addEventListener("click", clickPreventHandler, true);
  }

  return {
    snap,
    hasOverflow,
    init,
    destroy,
    prev: (opts?: { align?: AlignOption }) => prev(state, opts),
    next: (opts?: { align?: AlignOption }) => next(state, opts),
  };
};
