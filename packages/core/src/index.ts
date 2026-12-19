import "./style.css";
import type { HasOverflow, CarouselOptions, AlignOption } from "./types";

export type { AlignOption, CarouselOptions, HasOverflow } from "./types";
import { createState } from "./state";
import { damp, getSlides, overrideStyles, round, resolveCSSLength } from "./utils";
import { FRICTION, DAMPING } from "./constants";
import { dispatchOverscrollEvent, dispatchScrollEndEvent } from "./events";
import {
  findSnapPositions,
  onScrollSnapChange,
  onSnapChanging,
  dragSnap,
  shouldSnap,
  snapSelect,
} from "./snap";
import { createSnapProxy, type SnapProxy } from "./snapProxy";
import { prev, next } from "./methods";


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
  // While dragging, this holds the function that restores native scrolling.
  let dragLock: (() => void) | undefined;
  let pointerStart = 0;
  let target = 0;
  let velocity = 0;
  let dragDistance = 0;
  let overflowX = false;
  const hasOverflow: HasOverflow = {
    y: false,
    get x() {
      return overflowX;
    },
    set x(value) {
      if (value === overflowX) return;
      overflowX = value;
      if (value) {
        scroller.setAttribute("has-overflow", "true");
        scroller.addEventListener("pointerdown", onPointerDown);
        scroller.addEventListener("wheel", onWheel, { passive: true });
      } else {
        scroller.removeAttribute("has-overflow");
        scroller.removeEventListener("pointerdown", onPointerDown);
        scroller.removeEventListener("wheel", onWheel);
        setTicking(false);
      }
    },
  };
  let raf: number | undefined;
  const cleanups: (() => void)[] = [];

  // Keep each initialization listener paired with its exact removal options.
  type Events = HTMLElementEventMap & {
    scrollsnapchange: Event;
    scrollsnapchanging: Event;
  };
  function listen<K extends keyof Events>(
    element: HTMLElement | Window,
    type: K,
    handler: (event: Events[K]) => void,
    capture = false,
  ) {
    element.addEventListener(type, handler as EventListener, capture);
    cleanups.push(() =>
      element.removeEventListener(type, handler as EventListener, capture),
    );
  }

  let paddingStart = 0;
  let paddingEnd = 0;
  // Keeps native snapping on while dragging so scroll-state(snapped) queries match
  let snapProxy: SnapProxy | null = null;
  // Whether the glide after a drag is heading for a chosen snap position
  let isGlidingToSnap = false;

  function init() {
    scroller.setAttribute("blossom-carousel", "true");
    scroller.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((el) => {
      listen(el, "click", onLinkClick);
    });
    listen(window, "keydown", onKeydown);
    listen(window, "pointerdown", onPress, true);
    listen(scroller, "scroll", onScroll);

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(scroller);

    const mutationObserver = new MutationObserver(onResize);
    mutationObserver.observe(scroller, {
      childList: true,
      subtree: true,
    });

    cleanups.push(
      () => resizeObserver.disconnect(),
      () => mutationObserver.disconnect(),
    );

    // The MutationObserver does not see slides that come through a <slot>
    listen(scroller, "slotchange", onResize);
    listen(scroller, "dragstart", onDragStart);

    // Discrete transitions report overflow changes even without a resize.
    // Save longhands individually so partial inline transitions survive destroy().
    cleanups.push(overrideStyles(scroller, {
      "transition-property": "overflow-x",
      "transition-duration": "0.001ms",
      "transition-timing-function": "step-start",
      "transition-delay": "0s",
      "transition-behavior": "allow-discrete",
    }));
    listen(scroller, "transitionrun", onTransition);

    const hasMouse = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;

    const { scrollSnapType } = window.getComputedStyle(scroller);
    state.hasSnap = scrollSnapType !== "none";
    state.snapMandatory = scrollSnapType.includes("mandatory");
    scroller.style.setProperty("--snap-type", scrollSnapType);
    if (hasMouse) {
      const inlineSnapType = scroller.style.getPropertyValue("scroll-snap-type");
      scroller.style.setProperty("scroll-snap-type", "none");
      cleanups.push(() =>
        scroller.style.setProperty("scroll-snap-type", inlineSnapType),
      );

      if (
        state.hasSnap &&
        window.CSS?.supports?.("container-type", "scroll-state")
      ) {
        snapProxy = createSnapProxy(state);
        scroller.setAttribute("snap-proxy", "true");
        listen(scroller, "scrollsnapchanging", onNativeSnapEvent, true);
        listen(scroller, "scrollsnapchange", onNativeSnapEvent, true);
      }
    }

    scroller.setAttribute("has-snap", ticking ? "false" : "true");
    scroller.setAttribute("has-repeat", options.repeat ? "true" : "false");

    cleanups.push(
      registerScrollIntoViewIntercept(scroller, (target) => {
        if (scroller.contains(target)) setTicking(false);
      }),
    );
  }

  function destroy() {
    scroller.removeAttribute("blossom-carousel");
    cleanups.forEach((cleanup) => cleanup());
    cleanups.length = 0;

    // Stop dragging: this also removes the pointerdown and wheel listeners
    hasOverflow.x = false;
    setTicking(false);

    // Hand scroll snapping back to the browser
    snapProxy = null;
    scroller.removeAttribute("snap-proxy");

    stopDragging();
    scroller.scrollTo = originalScrollTo;
    scroller.scrollBy = originalScrollBy;
  }

  function onLinkClick(e: MouseEvent): void {
    if (dragDistance > 10) {
      e.preventDefault();
    }
  }

  function onTransition(event: Event) {
    if (event.target === scroller) {
      updateOverflow();
    }
  }

  function updateOverflow(styles = window.getComputedStyle(scroller)) {
    // Ignore transitions and resizes caused by our own overflow override.
    if (dragLock) return;
    hasOverflow.x =
      !("ontouchmove" in window) &&
      state.scrollerScrollWidth > state.scrollerWidth &&
      ["auto", "scroll"].includes(styles.getPropertyValue("overflow-x"));
  }

  function onResize(): void {
    state.scrollerScrollWidth = scroller.scrollWidth;
    state.scrollerWidth = scroller.clientWidth;

    const styles = window.getComputedStyle(scroller);
    updateOverflow(styles);
    paddingEnd = resolveCSSLength(scroller, styles.paddingInlineEnd);
    paddingStart = resolveCSSLength(scroller, styles.paddingInlineStart);
    state.scrollPadding.start = resolveCSSLength(scroller, styles.scrollPaddingInlineStart);
    state.scrollPadding.end = resolveCSSLength(scroller, styles.scrollPaddingInlineEnd);
    state.dir = styles.direction === "rtl" ? -1 : 1;
    state.end =
      (state.scrollerScrollWidth - state.scrollerWidth - 4) * state.dir;

    if (state.hasSnap) {
      // Measure the author's snap styles, not the proxy's
      snapProxy?.release();
      findSnapPositions(scroller, state);
      if (ticking) snapProxy?.hold();
    } else {
      state.slidePositions = Array.from(scroller.children).map((el) => {
        const rect = (el as HTMLElement).getBoundingClientRect();
        const scrollerRect = scroller.getBoundingClientRect();
        const left = rect.left - scrollerRect.left + scroller.scrollLeft;
        return {
          target: el as HTMLElement,
          x: left - state.scrollPadding.start,
          width: rect.width,
        };
      });
    }
    if (options.repeat) onRepeat();
  }

  // Native image and link dragging would end the drag. style.css turns it off
  // too, but Firefox ignores that and it cannot reach slotted slides.
  function onDragStart(e: DragEvent): void {
    e.preventDefault();
  }

  function onScroll() {
    if (dragLock) {
      // A native snap frame may already be queued when the pointer goes down.
      if (ticking && raf === undefined) scrollInstantly(virtualScroll);
      return;
    }

    if (options.repeat) return onRepeat();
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

  let virtualScroll = 0;

  // Firefox may not finish a drag released outside the window with a click.
  // A new press means that click is not coming, so do not block the next one.
  function onPress(): void {
    dragDistance = 0;
    window.removeEventListener("click", preventClick, true);
  }

  function onPointerDown(e: PointerEvent): void {
    // A context menu (Ctrl+click on macOS) can swallow the pointerup event.
    if (e.button || e.ctrlKey) return;
    virtualScroll = target = scroller.scrollLeft;
    pointerStart = e.clientX;
    velocity = dragDistance = 0;
    // Stop native momentum at the source. Hidden still permits scrollTo().
    dragLock ??= overrideStyles(scroller, { "overflow-x": "hidden" });
    isGlidingToSnap = false;

    // Freeze native momentum at the grabbed position before the first move.
    setTicking(true);
    scrollInstantly(target);

    // Not passive, so only listen while the lock is held.
    scroller.addEventListener("wheel", onLockedWheel);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(e: PointerEvent): void {
    const delta = pointerStart - e.clientX;
    if (!overflowX || !delta) return;
    e.preventDefault();
    target += delta;
    velocity += delta;
    pointerStart = e.clientX;
    dragDistance += Math.abs(delta);
    if (dragDistance > 10 && raf === undefined) {
      setTicking(true);
      lastTick = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function stopDragging() {
    scroller.removeEventListener("wheel", onLockedWheel);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    dragLock?.();
    dragLock = undefined;
  }

  function onPointerUp(e: PointerEvent): void {
    stopDragging();
    updateOverflow();
    const hasDragged = e.type === "pointerup" && dragDistance > 10;
    if (hasDragged) {
      window.addEventListener("click", preventClick, {
        capture: true,
        once: true,
      });
    }
    // A press that never moved the carousel has nothing to settle.
    if (raf === undefined) return setTicking(false);
    // A click or cancel during a glide still settles, so that the rubber band
    // springs back and the scroll end events fire.
    velocity = hasDragged ? velocity * 2 : 0;

    const isPastEdge =
      target * state.dir < 0 || target * state.dir > state.end * state.dir;
    if (shouldSnap(target, velocity, FRICTION, state) || isPastEdge) {
      velocity = dragSnap(target, velocity, FRICTION, state);
      isGlidingToSnap = true;
    }
  }

  function onWheel(e: WheelEvent): void {
    if (!dragLock && isHorizontal(e)) setTicking(false);
  }

  // Ignore residual horizontal input until release. Leave vertical scrolling native.
  function onLockedWheel(e: WheelEvent): void {
    if (isHorizontal(e)) e.preventDefault();
  }

  function isHorizontal(e: WheelEvent): boolean {
    return Math.abs(e.deltaX) > Math.abs(e.deltaY);
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      setTicking(false);
  }

  /*********************
   ***** SNAP PROXY ****
   *********************/

  // While the proxy holds a target the browser fires its own snap events when
  // that target changes. Blossom dispatches its own, at the right moments.
  // Listens on the scroller: from a shadow root these never reach the window.
  function onNativeSnapEvent(e: Event): void {
    if (e.isTrusted && e.target === scroller && ticking) {
      e.stopImmediatePropagation();
    }
  }

  /*********************
   ******* REPEAT ******
   *********************/

  function onRepeat(scrollStart = scroller.scrollLeft): void {
    const range = state.scrollerScrollWidth - state.scrollerWidth;
    const slides = getSlides(scroller);
    const middle = slides.length / 2;

    function offsetSlides(start: number, step: 1 | -1, threshold: number) {
      let offset = 0;
      for (let i = start; step > 0 ? i < middle : i >= middle; i += step) {
        const slide = slides[i];
        slide.style.translate = `${offset > threshold ? 0 : step * range}px 0`;
        offset += slide.clientWidth;
      }
    }

    offsetSlides(slides.length - 1, -1, paddingStart - scrollStart);
    offsetSlides(0, 1, scrollStart - (range - paddingEnd));

    if (dragLock) return;

    const left =
      scrollStart > state.end ? 4 : scrollStart < 4 ? state.end : null;
    if (!left) return;
    scrollInstantly(left);
  }

  /******************
   ***** Ticker *****
   ******************/

  function onScrollEnd(e: Event) {
    if (ticking) {
      e.stopPropagation();
    }
  }

  // The snap hold starts on press. Only schedule frames after crossing the
  // drag threshold, so a plain click never synthesizes scrollend.
  let ticking = false;
  function setTicking(value: boolean) {
    if (ticking === value) return;
    // Keep native snapping enabled while the proxy holds the active target.
    scroller.setAttribute("has-snap", !value || snapProxy ? "true" : "false");

    if (value) {
      if (snapProxy) {
        // Start from the target the scroller rests on
        state.activeSnapPosition = snapSelect(
          scroller.scrollLeft,
          0,
          FRICTION,
          state,
        );
        snapProxy.hold();
      }
      scroller.addEventListener("scrollend", onScrollEnd, true);
    } else {
      snapProxy?.release();
      if (raf !== undefined) cancelAnimationFrame(raf);
      raf = undefined;
      scroller.removeEventListener("scrollend", onScrollEnd, true);
    }

    ticking = value;
  }

  let frameDelta = 0;
  let lastTick = 0;
  function tick(t: number): void {
    raf = requestAnimationFrame(tick);
    frameDelta = t - lastTick;

    velocity *= FRICTION;
    if (!dragLock) target += velocity;
    virtualScroll = damp(
      virtualScroll,
      target,
      dragLock ? FRICTION : DAMPING,
      frameDelta,
    );

    if (options.repeat) {
      if (virtualScroll > state.end) {
        virtualScroll = target = 4;
      }
      if (virtualScroll < 4) {
        virtualScroll = target = state.end;
      }
    }

    // Stop once what is left of the glide is too small to see. Waiting for the
    // velocity to reach zero would delay scrollend and scrollsnapchange.
    const hasSettled =
      !dragLock &&
      Math.abs(velocity) < 0.05 &&
      Math.abs(target - virtualScroll) < 0.25 &&
      rubberBandOffset === 0;
    if (hasSettled) virtualScroll = target;

    scrollInstantly(virtualScroll);

    // Like native scrolling, go by position alone until a snap position is
    // chosen on release. Velocity is uneven while dragging, so a projected
    // position would swing back and forth between two neighbouring slides.
    if (state.hasSnap && !isGlidingToSnap) {
      onSnapChanging(target, 0, FRICTION, state);
    }
    // An event listener may have stopped the ticker just now
    if (ticking) snapProxy?.hold();

    if (hasSettled) {
      setTicking(false);
      dispatchScrollEndEvent(scroller);
      if (state.hasSnap) {
        onScrollSnapChange(state);
      }
    }

    if (!options.repeat) {
      applyRubberBanding(round(virtualScroll, 2));
    } else {
      onRepeat(virtualScroll);
    }

    lastTick = t;
  }

  let rubberBandOffset = 0;
  function applyRubberBanding(left: number): void {
    const edge = state.end;

    let targetOffset = 0;
    if (left * state.dir <= 0) {
      targetOffset = dragLock ? left * -0.2 : 0;
    } else if (left * state.dir > edge * state.dir) {
      targetOffset = dragLock ? (left - edge) * -0.2 : 0;
    }
    rubberBandOffset = damp(
      rubberBandOffset,
      targetOffset,
      dragLock ? 0.8 : DAMPING,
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

  const originalScrollTo = scroller.scrollTo;
  const internalScrollTo = originalScrollTo.bind(scroller);
  const originalScrollBy = scroller.scrollBy;

  function scrollInstantly(left: number) {
    internalScrollTo({ left, behavior: "instant" });
  }

  function externalScroll(method: typeof scroller.scrollTo) {
    return function (...args: unknown[]) {
      setTicking(false);
      Reflect.apply(method, scroller, args);
    };
  }
  scroller.scrollTo = externalScroll(originalScrollTo);
  scroller.scrollBy = externalScroll(originalScrollBy);

  /******************************
   ********* UTILS **************
   ******************************/

  function preventClick(e: MouseEvent): void {
    e.preventDefault();
    e.stopPropagation();
  }

  return {
    snap: true,
    hasOverflow,
    init,
    destroy,
    /** @deprecated Scroll the element with native methods such as `scrollBy`. */
    prev: (opts?: { align?: AlignOption }) => prev(state, opts),
    /** @deprecated Scroll the element with native methods such as `scrollBy`. */
    next: (opts?: { align?: AlignOption }) => next(state, opts),
  };
};
