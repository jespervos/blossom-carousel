export function lerp(x: number, y: number, t: number): number {
  return (1 - t) * x + t * y;
}

export function damp(x: number, y: number, t: number, delta: number): number {
  return lerp(x, y, 1 - Math.exp(Math.log(1 - t) * (delta / (1000 / 60))));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round(value: number, precision: number = 0): number {
  const multiplier = Math.pow(10, precision);
  return Math.round(value * multiplier) / multiplier;
}

export function project(
  target: number,
  velocity: number,
  friction: number
): number {
  return target + velocity / (1 - friction);
}

export function resolveCSSLength(parent: Element, value: string): number {
  const num = parseFloat(value);
  if (!isNaN(num) && !value.includes("%")) return num;
  if (value === "auto" || value === "normal" || !value) return 0;
  const container = document.createElement("div");
  container.style.position = "absolute";
  container.style.visibility = "hidden";
  container.style.width = `${(parent as HTMLElement).clientWidth}px`;
  const temp = document.createElement("div");
  temp.style.width = value;
  container.appendChild(temp);
  document.body.appendChild(container);
  const resolved = temp.getBoundingClientRect().width;
  container.remove();
  return resolved;
}

/** How far `el` sits from the scrollport's inline-start edge when unscrolled. */
export function inlineOffset(
  scroller: HTMLElement,
  el: Element,
  dir: number,
): number {
  const a = scroller.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const borderLeft = scroller.clientLeft;
  const borderRight = scroller.offsetWidth - scroller.clientWidth - borderLeft;
  const offset =
    dir < 0 ? a.right - borderRight - b.right : b.left - a.left - borderLeft;
  return offset + scroller.scrollLeft * dir;
}

/** The scroller's direct children, looking through a native `<slot>`. */
export function getSlides(scroller: Element): HTMLElement[] {
  return Array.from(scroller.children).flatMap((child) =>
    child instanceof HTMLSlotElement
      ? child.assignedElements({ flatten: true })
      : child,
  ) as HTMLElement[];
}

/** Every element inside `root`, with native `<slot>`s replaced by their content. */
export function getDescendants(root: Element): HTMLElement[] {
  const slotted =
    root instanceof HTMLSlotElement ? root.assignedElements() : [];
  const children = slotted.length ? slotted : Array.from(root.children);
  return children.flatMap((child) => [
    ...(child instanceof HTMLSlotElement ? [] : [child as HTMLElement]),
    ...getDescendants(child),
  ]);
}

/** Force inline styles on `el`. Returns a function that puts the old ones back. */
export function overrideStyles(
  el: HTMLElement,
  styles: Record<string, string>,
): () => void {
  const old = Object.keys(styles).map((prop) => [
    prop,
    el.style.getPropertyValue(prop),
    el.style.getPropertyPriority(prop),
  ] as const);
  for (const prop in styles) el.style.setProperty(prop, styles[prop], "important");
  // Setting an empty value removes the property
  return () => old.forEach((args) => el.style.setProperty(...args));
}
