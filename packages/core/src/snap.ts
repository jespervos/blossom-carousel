import type { SnapPosition } from "./types.js";
import {
  dispatchScrollSnapChangeEvent,
  dispatchScrollSnapChangingEvent,
} from "./events";
import type { CarouselState } from "./state";
import { FRICTION } from "./constants.js";
import { clamp, getDescendants, inlineOffset, project } from "./utils.js";

export type SnapStore = {
  positions: SnapPosition[];
  activePosition: SnapPosition;
};

export function createSnapStore(): SnapStore {
  return {
    positions: [],
    activePosition: { target: null, x: 0, y: 0 },
  };
}

type PositionRestore = {
  el: HTMLElement;
  value: string;
  priority: string;
};

function restorePosition(restores: PositionRestore[]): void {
  for (const { el, value, priority } of restores) {
    if (value) {
      el.style.setProperty("position", value, priority);
    } else {
      el.style.removeProperty("position");
    }
  }
}

export function findSnapPositions(
  scroller: HTMLElement,
  state: CarouselState,
): void {
  let positions: { align: string; el: HTMLElement | Element }[] = [];
  const stickyRestores: PositionRestore[] = [];

  // Snap targets can be at any depth, not only direct children
  for (const el of getDescendants(scroller)) {
    const styles = window.getComputedStyle(el);
    const scrollSnapAlign = styles.scrollSnapAlign;

    if (scrollSnapAlign !== "none") {
      positions.push({
        align: scrollSnapAlign,
        el,
      });
    }

    // Temporarily disable sticky positioning to get correct bounding rects
    if (styles.position === "sticky") {
      stickyRestores.push({
        el,
        value: el.style.getPropertyValue("position"),
        priority: el.style.getPropertyPriority("position"),
      });
      el.style.setProperty("position", "static", "important");
    }
  }

  let snapPositions: Array<SnapPosition | null>;

  try {
    snapPositions = positions.map(({ el, align }) => {
      const target = el as HTMLElement;
      const clientWidth = target.clientWidth;
      const left = inlineOffset(scroller, target, state.dir);
      const styles = window.getComputedStyle(target);
      const marginStart = parseFloat(styles.scrollMarginInlineStart) || 0;
      const marginEnd = parseFloat(styles.scrollMarginInlineEnd) || 0;
      const snapAreaStart = left - marginStart;
      const snapAreaEnd = left + clientWidth + marginEnd;

      switch (align) {
        case "start":
          return {
            target,
            x: snapAreaStart - state.scrollPadding.start,
            y: 0,
          };
        case "end":
          return {
            target,
            x: snapAreaEnd - state.scrollerWidth + state.scrollPadding.end,
            y: 0,
          };
        case "center":
          return {
            target,
            x: (snapAreaStart + snapAreaEnd) / 2 - state.scrollerWidth / 2,
            y: 0,
          };
        default:
          return null;
      }
    });
  } finally {
    restorePosition(stickyRestores);
  }

  // Like native scroll snapping, slides past the end snap to the end
  const maxScroll = Math.max(
    state.scrollerScrollWidth - state.scrollerWidth,
    0,
  );

  // Filter out duplicates (i.e. in case of multiple rows)
  const filteredSnapPositions = snapPositions
    .filter((snapPosition) => snapPosition !== null)
    .map((snapPosition) => ({
      ...snapPosition,
      // Back to a scrollLeft, which is negative in RTL
      x: clamp(snapPosition.x, 0, maxScroll) * state.dir,
    }))
    .reduce((acc: SnapPosition[], curr: SnapPosition) => {
      if (acc.length === 0 || acc[acc.length - 1].x !== curr.x) {
        acc.push(curr);
      }
      return acc;
    }, []);

  state.snapPositions = filteredSnapPositions;
  state.snapTargets = positions.map(({ el }) => el as HTMLElement);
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
  const nearestDistance = state.snapPositions.reduce(
    (distance, position) => Math.min(distance, Math.abs(position.x - restingX)),
    Number.POSITIVE_INFINITY,
  );

  return nearestDistance <= proximityThreshold;
}

export function dragSnap(
  target: number,
  velocity: number,
  friction: number,
  state: CarouselState,
): number {
  const newSnapPosition = snapSelect(target, velocity, friction, state);
  if (newSnapPosition.x !== state.activeSnapPosition.x) {
    dispatchScrollSnapChangingEvent(state.scroller, {
      snapTargetInline: (newSnapPosition || state.activeSnapPosition).target,
      snapTargetBlock: (newSnapPosition || state.activeSnapPosition).target,
    });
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
    ? state.snapPositions.reduce((prev, curr) =>
        Math.abs(curr.x - restingX) < Math.abs(prev.x - restingX) ? curr : prev,
      )
    : {
        target: null,
        x: clamp(restingX, Math.min(state.end, 0), Math.max(state.end, 0)),
        y: 0,
      };
}

export function onScrollSnapChange(state: CarouselState): void {
  dispatchScrollSnapChangeEvent(state.scroller, {
    snapTargetInline: state.activeSnapPosition.target,
    snapTargetBlock: state.activeSnapPosition.target,
  });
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
    dispatchScrollSnapChangingEvent(state.scroller, {
      snapTargetInline: (newSnapPosition || state.activeSnapPosition).target,
      snapTargetBlock: (newSnapPosition || state.activeSnapPosition).target,
    });
  }
}
