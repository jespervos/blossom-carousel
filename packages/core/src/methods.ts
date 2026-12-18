import type { CarouselState } from "./state";
import type { AlignOption } from "./types";

export function alignedPosition(
  start: number,
  end: number,
  align: string,
  state: CarouselState,
): number | undefined {
  switch (align) {
    case "start": return start - state.scrollPadding.start;
    case "end": return end - state.scrollerWidth + state.scrollPadding.end;
    case "center": return (start + end) / 2 - state.scrollerWidth / 2;
  }
}

function navigate(
  state: CarouselState,
  step: -1 | 1,
  align?: AlignOption,
): void {
  if (!state.scroller) return;

  const left = state.scroller.scrollLeft;
  const positions = state.snapPositions.length
    ? state.snapPositions
    : state.slidePositions;

  const start = step === 1 ? 0 : positions.length - 1;
  for (let i = start; i >= 0 && i < positions.length; i += step) {
    const { x, width } = positions[i];
    const target = state.hasSnap
      ? x
      : alignedPosition(x, x + (width || 0), align || "start", state);
    if (target === undefined) continue;
    if (step === 1 ? target > left + 1 : target < left - 1) {
      state.scroller.scrollTo({ left: target, behavior: "smooth" });
      return;
    }
  }
}

export function prev(state: CarouselState, { align }: { align?: AlignOption } = {}) {
  navigate(state, -1, align);
}

export function next(state: CarouselState, { align }: { align?: AlignOption } = {}) {
  navigate(state, 1, align);
}
