import { afterEach, describe, expect, it, vi } from "vitest";
import { findSnapPositions } from "../src/snap";
import { createState } from "../src/state";
import { getDescendants, getSlides } from "../src/utils";

/** A carousel in a shadow root whose slides come through a `<slot>`. */
function createSlottedCarousel(content = "<slot></slot>") {
  const host = document.createElement("div");
  host.innerHTML = "<div><span></span></div><div></div><div></div>";
  host.attachShadow({ mode: "open" }).innerHTML =
    `<section>${content}</section>`;
  document.body.append(host);

  return {
    scroller: host.shadowRoot!.querySelector("section")!,
    slides: Array.from(host.children) as HTMLElement[],
  };
}

/** jsdom does not compute `scroll-snap-align`. */
function stubSnapAlign(aligned: Element[]) {
  vi.spyOn(window, "getComputedStyle").mockImplementation(
    (el) =>
      ({
        scrollSnapAlign: aligned.includes(el) ? "start" : "none",
      }) as CSSStyleDeclaration,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("getSlides", () => {
  it("returns the children of the scroller", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML = "<div></div><div></div>";

    expect(getSlides(scroller)).toEqual(Array.from(scroller.children));
  });

  it("returns the elements a slot projects instead of the slot", () => {
    const { scroller, slides } = createSlottedCarousel();

    expect(getSlides(scroller)).toEqual(slides);
  });
});

describe("getDescendants", () => {
  it("returns elements at every depth, in document order", () => {
    const root = document.createElement("div");
    root.innerHTML = "<ul><li><p></p></li><li></li></ul><div></div>";

    expect(getDescendants(root)).toEqual(
      Array.from(root.querySelectorAll("*")),
    );
  });

  it("looks through a slot inside a wrapper", () => {
    const { scroller, slides } = createSlottedCarousel(
      "<div><div><slot></slot></div></div>",
    );

    const descendants = getDescendants(scroller);

    expect(descendants).toEqual(expect.arrayContaining(slides));
    expect(descendants.some((el) => el.localName === "slot")).toBe(false);
  });

  it("returns the fallback content of an empty slot once", () => {
    const host = document.createElement("div");
    host.attachShadow({ mode: "open" }).innerHTML =
      "<section><slot><p></p></slot></section>";
    const scroller = host.shadowRoot!.querySelector("section")!;

    expect(getDescendants(scroller).map((el) => el.localName)).toEqual(["p"]);
  });
});

describe("findSnapPositions", () => {
  it("finds slides and nested snap targets that come through a slot", () => {
    const { scroller, slides } = createSlottedCarousel();
    const targets = [slides[0].firstElementChild!, slides[1], slides[2]];
    stubSnapAlign(targets);
    targets.forEach((target, index) => {
      vi.spyOn(target, "getBoundingClientRect").mockReturnValue({
        left: index * 300,
      } as DOMRect);
    });

    const state = createState();
    state.scrollerScrollWidth = 900;
    findSnapPositions(scroller, state);

    expect(state.snapPositions.map(({ target }) => target)).toEqual(targets);
  });

  it("ignores a carousel inside the shadow root of a slide", () => {
    const scroller = document.createElement("div");
    scroller.innerHTML = "<div></div>";
    const slide = scroller.firstElementChild as HTMLElement;
    slide.attachShadow({ mode: "open" }).innerHTML = "<p></p>";
    stubSnapAlign([slide, slide.shadowRoot!.firstElementChild!]);

    const state = createState();
    findSnapPositions(scroller, state);

    expect(state.snapPositions.map(({ target }) => target)).toEqual([slide]);
  });
});
