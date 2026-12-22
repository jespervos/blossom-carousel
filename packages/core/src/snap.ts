import { alignedPosition } from "./methods";
import type { SnapPosition } from "./types.js";
import {
  dispatchScrollSnapChangeEvent,
  dispatchScrollSnapChangingEvent,
} from "./events";
import type { CarouselState } from "./state";
import { FRICTION } from "./constants.js";
import {
  clamp,
  getDescendants,
  inlineOffset,
  overrideStyles,
  project,
} from "./utils.js";

export type SnapStore = {
  positions: SnapPosition[];
  activePosition: SnapPosition;
};

export function createSnapStore(): SnapStore {
  return {
    positions: [],
    activePosition: { target: null, x: 0 },
  };
}

export function findSnapPositions(
  scroller: HTMLElement,
  state: CarouselState,
): void {
  const targets: HTMLElement[] = [];
  const stickyRestores: (() => void)[] = [];

  // Snap targets can be at any depth, not only direct children
  for (const el of getDescendants(scroller)) {
    const styles = window.getComputedStyle(el);
    if (styles.scrollSnapAlign !== "none") targets.push(el);

    // Temporarily disable sticky positioning to get correct bounding rects
    if (styles.position === "sticky") {
      stickyRestores.push(overrideStyles(el, { position: "static" }));
    }
  }

  const snapPositions: SnapPosition[] = [];
  const maxScroll = Math.max(state.scrollerScrollWidth - state.scrollerWidth, 0);
  try {
    for (const target of targets) {
      const { width } = target.getBoundingClientRect();
      const left = inlineOffset(scroller, target, state.dir);
      const styles = window.getComputedStyle(target);
      const marginStart = parseFloat(styles.scrollMarginInlineStart) || 0;
      const marginEnd = parseFloat(styles.scrollMarginInlineEnd) || 0;
      const snapAreaStart = left - marginStart;
      const snapAreaEnd = left + width + marginEnd;

      let x = alignedPosition(
        snapAreaStart,
        snapAreaEnd,
        styles.scrollSnapAlign,
        state,
      );
      if (x === undefined) continue;
      // Clamp before deduplicating adjacent positions, including in RTL.
      x = clamp(x, 0, maxScroll) * state.dir;
      if (snapPositions[snapPositions.length - 1]?.x !== x)
        snapPositions.push({ target, x });
    }
  } finally {
    stickyRestores.forEach((restore) => restore());
  }
  state.snapPositions = snapPositions;
  // The proxy needs every target, even when several share a position.
  state.snapTargets = targets;
}

export function shouldSnap(
  target: number,
  velocity: number,
  friction: number,
  state: CarouselState,
): boolean {
  if (!state.hasSnap || !state.snapPositions.length) {
    return false;
  }

  if (state.snapMandatory) {
    return true;
  }

  const restingX = project(target, velocity, friction);
  const snapportWidth = Math.max(
    state.scrollerWidth - state.scrollPadding.start - state.scrollPadding.end,
    0,
  );
  const proximityThreshold = snapportWidth / 3;
  const nearest = nearestSnap(state.snapPositions, restingX);
  return Math.abs(nearest.x - restingX) <= proximityThreshold;
}

function nearestSnap(positions: SnapPosition[], x: number): SnapPosition {
  return positions.reduce((prev, curr) =>
    Math.abs(curr.x - x) < Math.abs(prev.x - x) ? curr : prev,
  );
}

function snapDetail({ target }: SnapPosition) {
  return { snapTargetInline: target, snapTargetBlock: target };
}

export function dragSnap(
  target: number,
  velocity: number,
  friction: number,
  state: CarouselState,
): number {
  const newSnapPosition = snapSelect(target, velocity, friction, state);
  if (newSnapPosition.x !== state.activeSnapPosition.x) {
    dispatchScrollSnapChangingEvent(state.scroller, snapDetail(newSnapPosition));
  }
  state.activeSnapPosition = newSnapPosition;
  const distance = newSnapPosition.x - target;
  const force = distance * (1 - FRICTION) * (1 / FRICTION);
  return force;
}

export function snapSelect(
  target: number,
  velocity: number,
  friction: number,
  state: CarouselState,
): SnapPosition {
  const restingX = project(target, velocity, friction);
  return state.snapPositions.length
    ? nearestSnap(state.snapPositions, restingX)
    : {
        target: null,
        x: clamp(restingX, Math.min(state.end, 0), Math.max(state.end, 0)),
      };
}

export function onScrollSnapChange(state: CarouselState): void {
  dispatchScrollSnapChangeEvent(state.scroller, snapDetail(state.activeSnapPosition));
}

export function onSnapChanging(
  target: number,
  velocity: number,
  friction: number,
  state: CarouselState,
): void {
  const newSnapPosition = snapSelect(target, velocity, friction, state);
  if (newSnapPosition.x !== state.activeSnapPosition.x) {
    state.activeSnapPosition = newSnapPosition;
    dispatchScrollSnapChangingEvent(state.scroller, snapDetail(newSnapPosition));
  }
}
