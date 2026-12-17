/**
 * Keeps native scroll snapping on while Blossom drives the scroll position, so
 * `@container scroll-state(snapped: …)` queries keep matching during a drag.
 *
 * Normally Blossom turns `scroll-snap-type` off while it scrolls, because the
 * browser would snap every `scrollTo()` call. Instead, while engaged, only the
 * snap target Blossom considers active keeps its `scroll-snap-align`, and it
 * gets a scroll margin larger than the scroll range. A snap area that covers
 * the snapport makes every scroll position a valid snap position, so the
 * browser leaves `scrollTo()` alone while still reporting that target as
 * snapped.
 */

const PROPERTIES = [
  "scroll-snap-align",
  "scroll-margin-top",
  "scroll-margin-right",
  "scroll-margin-bottom",
  "scroll-margin-left",
] as const;

type Saved = Record<(typeof PROPERTIES)[number], [string, string]>;

export function supportsSnapProxy(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("container-type", "scroll-state")
  );
}

export type SnapProxy = {
  readonly engaged: boolean;
  /** Turn every snap target off except `active`. */
  engage(targets: HTMLElement[], active: HTMLElement | null, margin: number): void;
  /** Make `active` the snapped target. */
  setActive(active: HTMLElement | null): void;
  /** Hand every snap target its own styles back. */
  release(): void;
};

export function createSnapProxy(): SnapProxy {
  const saved = new Map<HTMLElement, Saved>();
  let targets: HTMLElement[] = [];
  let active: HTMLElement | null = null;
  let margin = 0;
  let engaged = false;

  function save(el: HTMLElement): void {
    if (saved.has(el)) return;
    const values = {} as Saved;
    for (const prop of PROPERTIES) {
      values[prop] = [
        el.style.getPropertyValue(prop),
        el.style.getPropertyPriority(prop),
      ];
    }
    saved.set(el, values);
  }

  function restore(el: HTMLElement): void {
    const values = saved.get(el);
    if (!values) return;
    for (const prop of PROPERTIES) {
      const [value, priority] = values[prop];
      if (value) el.style.setProperty(prop, value, priority);
      else el.style.removeProperty(prop);
    }
    saved.delete(el);
  }

  function apply(elements: HTMLElement[]): void {
    for (const el of elements) {
      save(el);
      if (el === active) {
        // Keep the author's alignment, only grow the snap area
        const [align, priority] = saved.get(el)!["scroll-snap-align"];
        if (align) el.style.setProperty("scroll-snap-align", align, priority);
        else el.style.removeProperty("scroll-snap-align");
        for (const prop of PROPERTIES.slice(1)) {
          el.style.setProperty(prop, `${margin}px`, "important");
        }
      } else {
        el.style.setProperty("scroll-snap-align", "none", "important");
        for (const prop of PROPERTIES.slice(1)) {
          const [value, priority] = saved.get(el)![prop];
          if (value) el.style.setProperty(prop, value, priority);
          else el.style.removeProperty(prop);
        }
      }
    }
  }

  function releaseAll(): void {
    for (const el of Array.from(saved.keys())) restore(el);
  }

  return {
    get engaged() {
      return engaged;
    },
    engage(nextTargets, nextActive, nextMargin) {
      // Targets can change between drags (slides added or removed)
      releaseAll();
      targets = nextTargets;
      active = nextActive;
      margin = nextMargin;
      engaged = true;
      apply(targets);
    },
    setActive(nextActive) {
      if (!engaged || nextActive === active) return;
      const previous = active;
      active = nextActive;
      // Only the two targets that changed need new styles
      apply([previous, nextActive].filter((el): el is HTMLElement =>
        !!el && targets.includes(el),
      ));
    },
    release() {
      if (!engaged) return;
      engaged = false;
      releaseAll();
      targets = [];
      active = null;
    },
  };
}
