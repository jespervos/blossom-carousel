import { Blossom } from "../src/index";
// Document styles do not reach into a shadow root, so the slotted carousel
// adopts Blossom's stylesheet and the carousel layout itself.
import blossomStyles from "../src/style.css?inline";

class SlottedCarousel extends HTMLElement {
  carousel: HTMLElement;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        ${blossomStyles}
        .carousel {
          display: grid;
          grid-auto-flow: column;
          grid-auto-columns: 320px;
          gap: 1rem;
          scroll-snap-type: x mandatory;
        }
      </style>
      <div class="carousel"><slot></slot></div>
    `;
    this.carousel = root.querySelector(".carousel")!;
  }
}

customElements.define("slotted-carousel", SlottedCarousel);

/**
 * Logs each place a carousel comes to rest after a drag. Without snap
 * positions, Blossom's glide rests between two slides, and native CSS snapping
 * moves the carousel onto a slide only later: a second line.
 */
function report(scroller: HTMLElement, output: HTMLOutputElement) {
  const slides = Array.from(
    document.querySelectorAll<HTMLElement>(`#${output.htmlFor} .slide`),
  );
  const start = performance.now();
  let lines: string[] = [];
  scroller.addEventListener("pointerdown", () => {
    lines = [];
    output.textContent = "";
  });
  scroller.addEventListener("scrollend", () => {
    const left = scroller.getBoundingClientRect().left;
    const onSlide = slides.some(
      (slide) => Math.abs(slide.getBoundingClientRect().left - left) < 1,
    );
    const time = Math.round(performance.now() - start);
    lines.push(
      `${time}ms: rest at ${Math.round(scroller.scrollLeft)}px, ${
        onSlide ? "on a slide" : "between two slides"
      }`,
    );
    output.textContent = lines.join("\n");
  });
}

const light = document.getElementById("light")!;
const slotted = document.querySelector<SlottedCarousel>("#slotted")!.carousel;

for (const scroller of [light, slotted]) {
  Blossom(scroller).init();
  report(
    scroller,
    document.querySelector<HTMLOutputElement>(
      `output[for="${scroller === light ? "light" : "slotted"}"]`,
    )!,
  );
}
