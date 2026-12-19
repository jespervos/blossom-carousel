# Changelog

All notable changes to `@blossom-carousel/core` are documented in this file.

## 1.4.1 (2026-12-19)

### Fixed

- `overscroll` no longer fires during normal scrolling in right-to-left carousels ([#55](https://github.com/jespervos/blossom-carousel/pull/55)).
- The first click after releasing a drag outside the window is no longer ignored in Firefox ([#56](https://github.com/jespervos/blossom-carousel/pull/56)).

## 1.4.0 (2026-12-18)

### Changed

- The bundle is about 27% smaller: 4.0 kB minified and gzipped, down from 5.4 kB. Core no longer has any runtime dependencies ([#54](https://github.com/jespervos/blossom-carousel/pull/54)).
- Pressing the carousel while it still scrolls from a trackpad flick stops it right there, so a drag takes over immediately. Native horizontal scrolling is locked until release.
- Only the primary mouse button starts a drag. Ctrl+click, which opens the context menu on macOS, no longer does.
- Blossom only drags horizontally and no longer writes `scrollTop`. Unfinished support for vertical dragging is removed.

### Deprecated

- `hasOverflow.y`. It is always `false`.

### Fixed

- The first movement of a drag is no longer lost.
- Native snap events during a drag are also intercepted inside a shadow root.

## 1.3.0 (2026-12-17)

### Added

- `@container scroll-state(snapped: …)` queries keep matching during a mouse drag and the glide after it, in browsers that support them ([#53](https://github.com/jespervos/blossom-carousel/pull/53)).
- Slides that come through a native `<slot>` snap correctly, at any depth ([#52](https://github.com/jespervos/blossom-carousel/pull/52)).

### Changed

- During a drag, `scrollsnapchanging` follows the scroll position instead of a position projected from the drag velocity. It fires once per slide, where it could go back and forth between two neighbours.
- `scrollsnapchange` and `scrollend` fire sooner after a drag, once the carousel has visibly settled.
- In Firefox, elements with `draggable="true"` inside a carousel can no longer be dragged on their own, as in Chrome and Safari.

### Deprecated

- `prev()` and `next()`. Scroll the element with native methods such as `scrollBy` instead.

### Fixed

- A drag near the end settles at the end, instead of jumping back a slide.
- Drags in right-to-left carousels land on the right slide. The direction comes from computed styles, so it also works with CSS `direction` and inside a shadow root.
- Carousels can be dragged by images and links in Firefox.
- `destroy()` stops a drag in progress and restores `scroll-snap-type`.

## 1.2.0 (2026-11-24)

### Added

- Exported the `CarouselOptions`, `HasOverflow`, and `AlignOption` types.

### Fixed

- TypeScript types resolve under `"moduleResolution": "node16"` and `"nodenext"`. The declarations used extensionless relative imports, which those modes reject, so most exports were typed as `any` ([#48](https://github.com/jespervos/blossom-carousel/issues/48)). Declarations now ship as one self-contained `dist/index.d.ts`.
- `require("@blossom-carousel/core")` gets CommonJS type declarations (`dist/index.d.cts`) instead of the ESM ones.
- The `align` option of `prev` and `next` is typed as `"start" | "center" | "end"` instead of `any`.

## 1.1.10 (2026-11-04)

### Fixed

- The `options` argument of `Blossom(element, options)` is optional in the TypeScript signature, so the documented `Blossom(element)` call compiles. It defaults to `{}`.

## 1.1.9 (2026-10-18)

### Fixed

- Pointed the TypeScript `types` export at `dist/index.d.ts`, matching the declarations the build emits. The declaration root is now pinned so that path no longer follows the TypeScript version (#22, #33, #37).

## 1.1.8 (2026-07-24)

### Fixed

- Reset the internal animation target on `pointerdown` to prevent jumpy re-dragging while deceleration is still in progress. [#27](https://github.com/jespervos/blossom-carousel/pull/27)([@alachie](https://github.com/alachie))

## 1.1.7 (2026-06-02)

### Fixed

- Changed the wheel event listener to `{ passive: true }` to avoid blocking scroll.
- Corrected the package `types` field to point at the emitted `dist/src/index.d.ts`.

## 1.1.6 (2026-05-29)

### Fixed

- Fixed an issue where overscroll would not clamp to the carousel boundaries on non-snap carousels.

## 1.1.5 (2026-05-17)

### Fixed

- Fixed an issue where elements with `position: sticky` would compute their sticky position as a snap position instead of their real offset.

## 1.1.4 (2026-05-03)

### Added

- Added scroll-margin support.

## 1.1.3 (2026-04-20)

### Added

- Added `resolveCSSLength()` utility to resolve arbitrary CSS length values (including `calc()`) to pixels.

### Changed

- Wrapped default styles in `@layer blossom-carousel` so they can be overridden without `!important` (e.g. by Tailwind utilities).
- Consolidated snap state (`snapPositions`, `activeSnapPosition`) into `CarouselState`, removing the separate `SnapStore`.

## 1.1.0 (2026-04-07)

### Added

- Added `prev()` and `next()` methods for programmatic carousel navigation, including optional alignment support.
- Added support for `scroll-snap-type: proximity` for softer, native snap behavior.
- Added `scrollLock` handling using `@bramus/style-observer` so overflow/style changes are picked up automatically.

### Changed

- Improved the TreeWalker-based snap discovery logic to better detect snap targets in more complex layouts.
