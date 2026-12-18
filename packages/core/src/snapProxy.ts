import type { CarouselState } from "./state";
import { overrideStyles } from "./utils";

/**
 * Keeps native scroll snapping on while Blossom drives the scroll position, so
 * `@container scroll-state(snapped: …)` queries keep matching during a drag.
 *
 * Normally Blossom turns `scroll-snap-type` off while it scrolls, because the
 * browser would snap every `scrollTo()` call. Instead, while held, only the
 * snap target Blossom considers active keeps its `scroll-snap-align`, and it
 * gets a scroll margin larger than the scroll range. A snap area that covers
 * the snapport makes every scroll position a valid snap position, so the
 * browser leaves `scrollTo()` alone while still reporting that target as
 * snapped.
 */

export type SnapProxy = {
  /** Make the active snap position's target the only snappable one. */
  hold(): void;
  /** Hand every snap target its own styles back. */
  release(): void;
};

export function createSnapProxy(state: CarouselState): SnapProxy {
  let undo: (() => void)[] = [];
  let active: HTMLElement | null;

  return {
    hold() {
      const { target } = state.activeSnapPosition;
      // The snap area has to cover the snapport at every scroll position
      const margin = `${2 * state.scrollerScrollWidth}px`;

      state.snapTargets.forEach((el, i) => {
        // After the first time, only the two targets that changed need new styles
        if (undo[i] && (el === active) === (el === target)) return;
        undo[i]?.();
        undo[i] = overrideStyles(
          el,
          el === target
            ? {
                "scroll-margin-right": margin,
                "scroll-margin-left": margin,
              }
            : { "scroll-snap-align": "none" },
        );
      });
      active = target;
    },
    release() {
      undo.forEach((restore) => restore());
      undo = [];
    },
  };
}
