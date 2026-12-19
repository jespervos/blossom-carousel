# Changelog

All notable changes to `@blossom-carousel/web` are documented in this file.

## 1.7.2 (2026-12-19)

### Fixed

- Updated to [core 1.4.1](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md). `overscroll` no longer fires during normal scrolling in right-to-left carousels ([#55](https://github.com/jespervos/blossom-carousel/pull/55)), and the first click after releasing a drag outside the window is no longer ignored in Firefox ([#56](https://github.com/jespervos/blossom-carousel/pull/56)).

## 1.7.1 (2026-12-18)

### Changed

- Updated to [core 1.4.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which is about 27% smaller and lets a mouse drag take over immediately from a trackpad flick ([#54](https://github.com/jespervos/blossom-carousel/pull/54)). Only the primary mouse button starts a drag, and Ctrl+click no longer does.

## 1.7.0 (2026-12-17)

### Added

- `@container scroll-state(snapped: …)` queries keep matching during a mouse drag and the glide after it, in browsers that support them ([#53](https://github.com/jespervos/blossom-carousel/pull/53)).
- Slides that come through a native `<slot>` snap correctly, at any depth ([#52](https://github.com/jespervos/blossom-carousel/pull/52)).

### Changed

- Updated to [core 1.3.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which also fixes drag snapping at the end of a carousel and in right-to-left carousels, and dragging by images and links in Firefox. `scrollsnapchanging` fires once per slide during a drag, and `scrollsnapchange` sooner after it.

### Fixed

- `document.createElement("blossom-carousel")` works.

## 1.6.2 (2026-11-24)

### Fixed

- TypeScript types resolve under `"moduleResolution": "node16"` and `"nodenext"`. The declarations used extensionless relative imports, which those modes reject, so most exports were typed as `any` ([#48](https://github.com/jespervos/blossom-carousel/issues/48)). Declarations now ship as one self-contained `dist/index.d.ts`.
- `require("@blossom-carousel/web")` gets CommonJS type declarations (`dist/index.d.cts`) instead of the ESM ones.
- Types that came from the internal navigation package are now included in the published declarations. They pointed at `@blossom-carousel/navigation`, which isn't published, so they were `any` under every module resolution mode.

## 1.6.1 (2026-11-04)

### Fixed

- `require("@blossom-carousel/web")` works. The `require` export and `main` pointed at `dist/blossom-carousel-web.umd.cjs`, which the build never emitted. The UMD bundle is now published under that name. `dist/blossom-carousel-web.umd.js` is still shipped for CDN script tags, and the new `unpkg` and `jsdelivr` fields point at it.
- `<blossom-prev>` and `<blossom-next>` no longer overwrite a custom `aria-label`. An `aria-label` on an author-provided `<button>` is kept. An `aria-label` on the `<blossom-prev>` or `<blossom-next>` element itself is moved onto the inner button, including when it's set after the element connects. The "Previous slide" and "Next slide" defaults only apply when neither is set.

## 1.6.0 (2026-10-10)

### Added

- Added `goTo(index, options?)` on `<blossom-carousel>`. It scrolls to the slide at a zero-based index, counting elements marked with `data-blossom-slide`.
- Added a `behavior` attribute (`"smooth"`, `"instant"`, or `"auto"`) on `<blossom-prev>`, `<blossom-next>`, `<blossom-dots>`, and `<blossom-dot>`. Scrolling stays smooth when the attribute is omitted. On `<blossom-dots>` it applies to every dot; a `<blossom-dot>` prototype can override it.
- `prev` and `next` accept `{ behavior }`.
- Calling `prev`, `next`, or `goTo` dispatches the same `command` event as the matching navigation control.

### Changed

- `prev` and `next` scroll with native snapping. Alignment follows each slide's CSS `scroll-snap-align` (or pages the scrollport when nothing snaps). `{ behavior }` controls the animation, and `"smooth"` is the default.

## 1.5.1 (2026-09-07)

### Fixed

- Pointed the TypeScript `types` export at `dist/index.d.ts` so consumers resolve declarations after the 1.5.0 bundle layout change.

## 1.5.0 (2026-09-02)

### Added

- `<blossom-next>` and `<blossom-prev>` keep author-provided HTML such as SVG icons instead of flattening children to text.

### Fixed

- Empty or whitespace-only content still falls back to the default `Next` / `Previous` labels.
- Reconnecting the custom elements reuses the existing inner button instead of nesting another one.

## 1.4.2 (2026-07-28)

### Fixed

- Improved SSR compatibility by making custom-element modules safe to import in non-browser runtimes.
- Guarded `customElements.define(...)` calls to avoid duplicate registrations.

## 1.4.1 (2026-07-24)

### Changed

- Updated build-time `@blossom-carousel/core` dependency to `^1.1.8`.

## 1.4.0 (2026-07-15)

### Added

- Added `<blossom-dot>` custom element as a hidden prototype cloned into `<blossom-dots>` for uniform custom markup across all dots.
- Added `renderDot` property on `<blossom-dots>` — a callback `(index, active, forId)` for per-slide dot content (e.g. thumbnails); takes priority over the `<blossom-dot>` prototype.

### Changed

- **Breaking:** Default dot styling hooks moved from `.blossom-dots` / `.blossom-dot` classes to `data-blossom-dots`, `data-blossom-dot`, and `data-blossom-dot-marker` attributes; update selectors when overriding default dot styles.
- Default dots now render a `<span data-blossom-dot-marker>` inside the button so custom dot content and themed markers can coexist; dot sizing and opacity custom properties target the marker.

## 1.3.2 (2026-06-27)

### Changed

- Added default `aria-controls` to Previous and Next navigation controls.
- Added default `aria-current` behavior for dot navigation controls based on active slide state.
- Added default `touch-action: manipulation` on navigation buttons to prevent double-tap zoom on touch devices.
- Updated navigation control styles to use zero-specificity defaults (`:where(...)`) so consumers can override styles more easily.

## 1.3.0 (2026-06-17)

### Added

- Added native navigation controls (`BlossomPrev`, `BlossomNext`, `BlossomDots`).
- Added framework examples and documentation updates for navigation controls.

### Changed

- Normalized RTL navigation geometry and optimized scroll reads in the navigation hot path.
