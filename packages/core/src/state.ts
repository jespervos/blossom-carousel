import type { SnapPosition } from "./types";

export type CarouselState = {
  scroller: HTMLElement | null;
  end: number;
  scrollerScrollWidth: number;
  scrollerWidth: number;
  scrollPadding: { start: number; end: number };
  slidePositions: Array<{
    x: number;
    target: HTMLElement | null;
    width: number;
  }>;
  hasSnap: boolean;
  snapMandatory?: boolean;
  snapPositions: SnapPosition[];
  /** Every element with a scroll-snap-align, including duplicates filtered out of snapPositions. */
  snapTargets: HTMLElement[];
  activeSnapPosition: SnapPosition;
  dir: number;
};

export function createState(): CarouselState {
  return {
    scroller: null,
    end: 300,
    scrollerScrollWidth: 300,
    scrollerWidth: 300,
    scrollPadding: { start: 0, end: 0 },
    slidePositions: [],
    hasSnap: false,
    snapMandatory: false,
    snapPositions: [],
    snapTargets: [],
    activeSnapPosition: { target: null, x: 0 },
    dir: 1,
  };
}
