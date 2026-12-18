# Changelog

All notable changes to `@blossom-carousel/svelte` are documented in this file.

## 2.4.1 (2026-12-18)

### Changed

- Updated to [core 1.4.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which is about 27% smaller and lets a mouse drag take over immediately from a trackpad flick ([#54](https://github.com/jespervos/blossom-carousel/pull/54)). Only the primary mouse button starts a drag, and Ctrl+click no longer does.

## 2.4.0 (2026-12-17)

### Added

- `@container scroll-state(snapped: …)` queries keep matching during a mouse drag and the glide after it, in browsers that support them ([#53](https://github.com/jespervos/blossom-carousel/pull/53)).

### Changed

- Updated to [core 1.3.0](https://github.com/jespervos/blossom-carousel/blob/main/packages/core/CHANGELOG.md), which also fixes drag snapping at the end of a carousel and in right-to-left carousels, and dragging by images and links in Firefox. `scrollsnapchanging` fires once per slide during a drag, and `scrollsnapchange` sooner after it.

## 2.3.1 (2026-11-24)

### Fixed

- The declarations no longer contain `import "./style.css"`, which TypeScript reports as an error (TS2882) when `skipLibCheck` is off. The stylesheet is still imported by the JavaScript entry.
- The package no longer ships a compiled test file from the internal navigation package, which imported `vitest`.

## 2.3.0 (2026-10-18)

### Added

- Exported `useBlossomNavigation` and the `NavigationState` type, matching the React and Vue packages. Call it during component initialization with a carousel id, or a getter that returns one, to read reactive `canPrev`, `canNext`, `activeIndex`, and `count`.

## 2.2.0 (2026-10-10)

### Added

- Added `goTo(index, options?)` on the carousel instance. It scrolls to the slide at a zero-based index, counting elements marked with `data-blossom-slide`.
- Added a `behavior` prop (`"smooth"`, `"instant"`, or `"auto"`) on `BlossomPrev`, `BlossomNext`, `BlossomDots`, and `BlossomDot`. Scrolling stays smooth when the prop is omitted. On `BlossomDots` it applies to every dot; a `BlossomDot` can override it.
- `prev` and `next` accept `{ behavior }`.
- Programmatic navigation uses native scrolling, so `prev`, `next`, and `goTo` work on touch devices where the drag engine is not loaded.
- Calling `prev`, `next`, or `goTo` dispatches the same `command` event as the matching navigation control.

### Changed

- `prev` and `next` scroll with native snapping. Alignment follows each slide's CSS `scroll-snap-align` (or pages the scrollport when nothing snaps). `{ behavior }` controls the animation, and `"smooth"` is the default.

## 2.1.2 (2026-07-24)

### Changed

- Updated `@blossom-carousel/core` dependency to `^1.1.8`.

## 2.1.1 (2026-07-15)

### Fixed

- Forward HTML attributes (e.g. `class`) from `BlossomDots`, `BlossomPrev`, and `BlossomNext` to their root elements.

## 2.1.0 (2026-07-15)

### Added

- Added `BlossomDot` for fully custom dot buttons with navigation and accessibility attributes wired automatically.
- Added custom dot rendering on `BlossomDots` via a `children` snippet — render a `<BlossomDot>` to replace the default marker and control markup per slide.

### Changed

- **Breaking:** Default dot styling hooks moved from `.blossom-dots` / `.blossom-dot` classes to `data-blossom-dots`, `data-blossom-dot`, and `data-blossom-dot-marker` attributes; update selectors when overriding default dot styles.
- **Breaking:** A `children` snippet on `BlossomDots` now replaces the entire default dot button — render `<BlossomDot>` explicitly instead of injecting content into the built-in marker.
- Default dots now render a `<span data-blossom-dot-marker>` inside the button so custom dot content and themed markers can coexist; dot sizing and opacity custom properties target the marker.

## 2.0.0 (2026-07-08)

### Changed

- **Breaking:** Migrated components to Svelte 5 runes and snippets, dropping Svelte 4 slots and reactive statements; the `svelte` peer dependency now requires `^5.0.0`.
- Ship uncompiled source via `svelte-package` instead of a client-only Vite bundle, so consumers compile each component for the right environment. This fixes SSR crashing with `document is not defined` on the published artifact.

### Added

- Added SSR dot seeding: the carousel renders its children through a server probe, counts `data-blossom-slide` markers with a tag-aware scanner, and stashes the total in a per-id registry that a sibling `BlossomDots` reads to seed its dot count before mount. Contexts are forwarded into the probe so slides using `getContext` render identically, and the registry entry is cleared on destroy to avoid leaks and stale counts.
- Async-SSR render failures fall back to client-side dot seeding.
- The private navigation package is now vendored into `dist`, with a browser-mapped stub that keeps the server renderer out of client bundles.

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
