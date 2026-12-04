import { describe, expect, it } from "vitest";
import { BlossomCarousel } from "./index";

describe("blossom-carousel", () => {
  it("can be created from JavaScript", () => {
    // Browsers reject a custom element whose constructor sets attributes.
    const carousel = document.createElement("blossom-carousel");

    expect(carousel).toBeInstanceOf(BlossomCarousel);
  });
});
