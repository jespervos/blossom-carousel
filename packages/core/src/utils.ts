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
  if (!isNaN(num) && !value.includes("calc")) return num;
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

/**
 * The element children of `node` in the flat tree: the elements assigned to
 * a `<slot>`, else the children of its open shadow root, else its children.
 */
function getFlatChildren(node: Element): Element[] {
  if (node instanceof HTMLSlotElement) {
    return node.assignedElements({ flatten: true });
  }
  return Array.from((node.shadowRoot ?? node).children);
}

/**
 * Every element below `root` in the flat tree, in tree order. Unlike a
 * TreeWalker, it also finds the elements a `<slot>` in `root` projects (for
 * example when the carousel is inside a web component's shadow root and the
 * slides come from the light DOM).
 */
export function getFlatDescendants(root: Element): Element[] {
  const descendants: Element[] = [];
  const visit = (node: Element) => {
    for (const child of getFlatChildren(node)) {
      descendants.push(child);
      visit(child);
    }
  };
  visit(root);
  return descendants;
}

/**
 * The slides of `scroller`: its children in the flat tree. Elements with
 * `display: contents` (such as a `<slot>`) have no box, so their own
 * children count as slides instead.
 */
export function getSlides(scroller: Element): HTMLElement[] {
  const slides: HTMLElement[] = [];
  const visit = (node: Element) => {
    for (const child of getFlatChildren(node)) {
      if (window.getComputedStyle(child).display === "contents") {
        visit(child);
      } else {
        slides.push(child as HTMLElement);
      }
    }
  };
  visit(scroller);
  return slides;
}
