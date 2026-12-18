# Changelog

All notable changes to `@blossom-carousel/vue` are documented in this file.

## 1.9.1 (2026-12-18)

### Changed

- Updated to [core 1.4.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which is about 27% smaller and lets a mouse drag take over immediately from a trackpad flick ([#54](https://github.com/jespervos/blossom-carousel/pull/54)). Only the primary mouse button starts a drag, and Ctrl+click no longer does.

## 1.9.0 (2026-12-17)

### Added

- `@container scroll-state(snapped: …)` queries keep matching during a mouse drag and the glide after it, in browsers that support them ([#53](https://github.com/jespervos/blossom-carousel/pull/53)).

### Changed

- Updated to [core 1.3.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which also fixes drag snapping at the end of a carousel and in right-to-left carousels, and dragging by images and links in Firefox. `scrollsnapchanging` fires once per slide during a drag, and `scrollsnapchange` sooner after it.

## 1.8.2 (2026-11-24)

### Fixed

- TypeScript types resolve under `"moduleResolution": "node16"` and `"nodenext"`. The declarations used extensionless relative imports, which those modes reject, so most exports were typed as `any` ([#48](https://github.com/jespervos/blossom-carousel/issues/48)). Declarations now ship as one self-contained `dist/index.d.ts`. It also replaces the `./BlossomCarousel.vue` style imports that only resolved with a `*.vue` module shim.
- `require("@blossom-carousel/vue")` gets CommonJS type declarations (`dist/index.d.cts`) instead of the ESM ones.
- Types that came from the internal navigation package (the options of `prev`, `next`, and `goTo` on a `BlossomCarousel` ref) are now included in the published declarations. They pointed at `@blossom-carousel/navigation`, which isn't published, so they were `any` under every module resolution mode.

## 1.8.1 (2026-10-25)

### Fixed

- The published bundles are compiled in production mode. The 1.8.0 bundles included development-only code and absolute `__file` paths from the build machine.

## 1.8.0 (2026-10-18)

### Added

- Exported `useBlossomNavigation`, the new name for `useNavigation`. It avoids a clash with the `useNavigation` hooks of other libraries.

### Deprecated

- `useNavigation` is now a deprecated alias of `useBlossomNavigation`. It keeps working and will be removed in a future major version.

## 1.7.0 (2026-10-10)

### Added

- Added `goTo(index, options?)` on the carousel template ref. It scrolls to the slide at a zero-based index, counting elements marked with `data-blossom-slide`.
- Added a `behavior` prop (`"smooth"`, `"instant"`, or `"auto"`) on `BlossomPrev`, `BlossomNext`, `BlossomDots`, and `BlossomDot`. Scrolling stays smooth when the prop is omitted. On `BlossomDots` it applies to every dot; a `BlossomDot` can override it.
- `prev` and `next` accept `{ behavior }`.
- Programmatic navigation uses native scrolling, so `prev`, `next`, and `goTo` work on touch devices where the drag engine is not loaded.
- Calling `prev`, `next`, or `goTo` dispatches the same `command` event as the matching navigation control.

### Changed

- `prev` and `next` scroll with native snapping. Alignment follows each slide's CSS `scroll-snap-align` (or pages the scrollport when nothing snaps). `{ behavior }` controls the animation, and `"smooth"` is the default.

## 1.6.1 (2026-09-07)

### Fixed

- Pointed the TypeScript `types` export at `dist/index.d.ts` so consumers resolve declarations after the 1.6.0 bundle layout change (#33).

## 1.6.0 (2026-09-02)

### Added

- Exported `useNavigation` and the `NavigationState` type so custom Vue controls can read `canPrev`, `canNext`, `activeIndex`, and `count`.
- `useNavigation` now accepts a `MaybeRef<string | undefined>`, so callers can pass a plain id such as `useId()` without wrapping it in `ref()`.

## 1.5.3 (2026-07-28)

### Fixed

- Hardened SSR safety in navigation hookup by guarding DOM access when `document` is unavailable.

## 1.5.2 (2026-07-24)

### Changed

- Updated `@blossom-carousel/core` dependency to `^1.1.8`.

## 1.5.1 (2026-07-15)

### Fixed

- Forward HTML attributes (e.g. `class`) from `BlossomDots` to its root element.

## 1.5.0 (2026-07-15)

### Added

- Added `BlossomDot` for fully custom dot buttons with navigation and accessibility attributes wired automatically.
- Added custom dot rendering on `BlossomDots` via the default slot — render a `<BlossomDot>` to replace the default marker and control markup per slide.

### Changed

- **Breaking:** Default dot styling hooks moved from `.blossom-dots` / `.blossom-dot` classes to `data-blossom-dots`, `data-blossom-dot`, and `data-blossom-dot-marker` attributes; update selectors when overriding default dot styles.
- **Breaking:** Slot content on `BlossomDots` now replaces the entire default dot button — render `<BlossomDot>` explicitly instead of injecting content into the built-in marker.
- Default dots now render a `<span data-blossom-dot-marker>` inside the button so custom dot content and themed markers can coexist; dot sizing and opacity custom properties target the marker.

## 1.4.0 (2026-07-08)

### Added

- Added SSR dot seeding: `BlossomCarousel` walks its slot vnodes during setup to count marked slides and stores the total in a per-id registry, so a sibling `BlossomDots` renders the correct number of dots on the server and avoids flashing an empty list during hydration.

## 1.3.2 (2026-06-27)

### Changed

- Added default `aria-controls` to Previous and Next navigation controls.
- Added default `aria-current` behavior for dot navigation controls based on active slide state.
- Added default `touch-action: manipulation` on navigation buttons to prevent double-tap zoom on touch devices.
- Updated navigation control styles to use zero-specificity defaults (`:where(...)`) so consumers can override styles more easily.

## 1.3.0 (2026-06-17)

### Added

- Added navigation controls (`BlossomPrev`, `BlossomNext`, `BlossomDots`).
- Added framework examples and documentation updates for navigation controls.

### Changed

- Normalized RTL navigation geometry and optimized scroll reads in the navigation hot path.
