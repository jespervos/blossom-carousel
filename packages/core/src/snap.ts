import type { SnapPosition } from "./types.js";
import {
  dispatchScrollSnapChangeEvent,
  dispatchScrollSnapChangingEvent,
} from "./events";
import type { CarouselState } from "./state";
import { FRICTION } from "./constants.js";
import { clamp, getFlatDescendants, project } from "./utils.js";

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

  for (const node of getFlatDescendants(scroller)) {
    const styles = window.getComputedStyle(node as Element);
    const scrollSnapAlign = styles.scrollSnapAlign;
    const el = node as HTMLElement;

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
    const scrollerRect = scroller.getBoundingClientRect();
    snapPositions = positions.map(({ el, align }) => {
      const target = el as HTMLElement;
      const elementRect = target.getBoundingClientRect();
      const clientWidth = target.clientWidth;
      const left = elementRect.left - scrollerRect.left + scroller.scrollLeft;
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

  // A snap position past either end of the scroll range is reached at that
  // end, as with native CSS scroll snapping: the last slides snap to the end
  // of the range, not to the slide before them.
  const maxScroll = (state.scrollerScrollWidth - state.scrollerWidth) * state.dir;
  const minX = Math.min(maxScroll, 0);
  const maxX = Math.max(maxScroll, 0);

  // Filter out duplicates (i.e. in case of multiple rows, or slides that
  // snap to the end of the range)
  const filteredSnapPositions = snapPositions
    .filter((snapPosition) => snapPosition !== null)
    .map((snapPosition) => ({
      ...snapPosition,
      x: clamp(snapPosition.x, minX, maxX),
    }))
    .reduce((acc: SnapPosition[], curr: SnapPosition) => {
      if (acc.length === 0 || acc[acc.length - 1].x !== curr.x) {
        acc.push(curr);
      }
      return acc;
    }, []);

  state.snapPositions = filteredSnapPositions;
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
  const slideX = clamp(
    newSnapPosition.x,
    Math.min((state.scrollerScrollWidth - state.scrollerWidth) * state.dir, 0),
    Math.max((state.scrollerScrollWidth - state.scrollerWidth) * state.dir, 0),
  );
  const distance = slideX - target;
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
