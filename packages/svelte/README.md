# Blossom Carousel

A native-scroll-first carousel enhanced with drag support for Svelte.

## Installation

`npm install @blossom-carousel/svelte`

[Full installation instructions](https://www.blossom-carousel.com/docs/framework-guides/svelte-sveltekit)

> **v2** requires Svelte 5 (runes + snippets) and drops Svelte 4 support. This is also what enables `BlossomDots`, `BlossomPrev`, and `BlossomNext` to server-render correctly in SvelteKit — see [Navigation controls](#navigation-controls). If you're on Svelte 4, stay on `@blossom-carousel/svelte@1`.

#### Svelte

```javascript
import { BlossomCarousel } from "@blossom-carousel/svelte";
import "@blossom-carousel/svelte/style.css";
```

#### SvelteKit

Add the import to your page or layout:

```javascript
import { BlossomCarousel } from "@blossom-carousel/svelte";
import "@blossom-carousel/svelte/style.css";
```

## Usage

```html
<BlossomCarousel>
  {#each Array(12).fill(0).map((_, i) => i + 1) as num}
    <div>{num}</div>
  {/each}
</BlossomCarousel>
```

### as

Define the HTMLElement of the carousel root.

```html
<BlossomCarousel as="ul">
  {#each Array(12).fill(0).map((_, i) => i + 1) as num}
    <li>{num}</li>
  {/each}
</BlossomCarousel>
```

Renders as

```html
<ul>
  <li>Slide 1</li>
  <li>Slide 2</li>
  <li>Slide 3</li>
  ...
</ul>
```

### Navigation controls

Place previous, next, and dot controls outside the carousel with `<BlossomPrev>`, `<BlossomNext>`, and `<BlossomDots>`. Link them to the carousel with an `id` on `<BlossomCarousel>`, and a matching `forId` prop on each control and mark slides with `data-blossom-slide`.

```html
<script>
  import {
    BlossomCarousel,
    BlossomPrev,
    BlossomNext,
    BlossomDots,
  } from "@blossom-carousel/svelte";
</script>

<BlossomCarousel id="my-carousel">
  {#each Array(12).fill(0).map((_, i) => i + 1) as num (num)}
    <div data-blossom-slide>Slide {num}</div>
  {/each}
</BlossomCarousel>

<BlossomPrev forId="my-carousel" />
<BlossomDots forId="my-carousel" />
<BlossomNext forId="my-carousel" />
```

#### Prev/Next Buttons
`<BlossomPrev>` and `<BlossomNext>` are aware of configured scroll-snap and will navigate between snap points. When no scroll-snap is configured, they will slide the carousel proportionally.

Pass children to replace the default button icon.

```html
<BlossomPrev forId="my-carousel">
  <span>Previous</span>
</BlossomPrev>
```

#### Custom navigation UI

`useBlossomNavigation` exposes the same reactive state the built-in controls use: `canPrev`, `canNext`, `activeIndex`, and `count`. Call it while the component initializes, with the `id` of the carousel or a function that returns it.

```html
<script>
  import { useBlossomNavigation } from "@blossom-carousel/svelte";

  // Don't destructure this object: the values would stop updating
  const navigation = useBlossomNavigation("my-carousel");
</script>

<p>{navigation.activeIndex + 1} / {navigation.count}</p>
```

#### Dots
`<BlossomDots>` renders one button per slide marked with `data-blossom-slide`.
Default styles can be themed with CSS custom properties on the component or any ancestor:

```css
/* defaults */
--blossom-dots-gap: 0.5rem;
--blossom-dot-size: 0.625rem;
--blossom-dot-radius: 50%;
--blossom-dot-color: currentColor;
--blossom-dot-opacity: 0.35;
--blossom-dot-hover-opacity: 0.6;
--blossom-dot-active-opacity: 1;
```

To bring your own dots, pass a `children` snippet and render `<BlossomDot>` inside it. This will configure the dot as a `<button>` with navigation wired up.
Now you can style the dot as you please and attach any button attributes you need.

> **SSR notes**
>
> - Place navigation components *after* their carousel in the markup (as in the example above). During server rendering they read the slide count that the carousel registers when it renders, so controls rendered before the carousel start at zero dots and fill in on the client.
> - When the children of the carousel perform asynchronous work (`await` with SvelteKit's experimental async SSR), the slide count can't be derived on the server; dots then render empty and seed on the client instead.

```html
<BlossomDots forId="my-carousel">
  {#snippet children({ index, active })}
    <BlossomDot
      class="my-dot"
      data-active={active}
      aria-label="Photo {index + 1}"
    >
      {index + 1}
    </BlossomDot>
  {/snippet}
</BlossomDots>
```

#### Scroll behavior
Every navigation control scrolls smoothly by default. Set the `behavior` prop to `"instant"` or `"auto"` to change that. On `<BlossomDots>` it applies to every dot; a `<BlossomDot>` can override it for itself.

```html
<BlossomPrev forId="my-carousel" behavior="instant" />
<BlossomDots forId="my-carousel" behavior="instant" />
<BlossomNext forId="my-carousel" behavior="instant" />
```

The prop is rendered as a `data-blossom-behavior` attribute on the button. Setting that attribute yourself takes precedence over the prop.

#### Listening for commands
Listen for `command` events on the carousel to know when any navigation control is triggered or a [method](#methods) is called:
- previous (`--blossom-prev`)
- next (`--blossom-next`)
- dot (`--blossom-goto-{index}`).

These events are not fired by drag or free scrolling. Read `event.command` (or `event.detail.command` where the Invoker Commands polyfill applies).

```html
<BlossomCarousel oncommand={handleCommand}>
  {#each Array(12).fill(0).map((_, i) => i + 1) as num (num)}
    <div data-blossom-slide>Slide {num}</div>
  {/each}
</BlossomCarousel>

<script>
  function handleCommand(event) {
    const command = event?.command || event?.detail?.command;
  }
</script>
```

## Methods

Bind the component instance with `bind:this` to navigate from your own code:

- `prev(options?)` scrolls to the previous snap point or page.
- `next(options?)` scrolls to the next snap point or page.
- `goTo(index, options?)` scrolls to the slide at a zero-based `index`, counting slides marked with `data-blossom-slide`.

`options.behavior` accepts `"smooth"` (default), `"instant"` or `"auto"`. The methods use native scrolling, so they also work on touch devices where the drag engine isn't loaded.

```html
<script>
  let carousel;
</script>

<BlossomCarousel bind:this={carousel}>
  {#each Array(12).fill(0).map((_, i) => i + 1) as num (num)}
    <div data-blossom-slide>Slide {num}</div>
  {/each}
</BlossomCarousel>

<button onclick={() => carousel.goTo(0, { behavior: "instant" })}>Back to start</button>
```

## Overscroll API

Tap into Blossom's drag engine's overscroll behavior to create your own style.

```html
<BlossomCarousel
  onoverscroll={(event) => {
    event.preventDefault();
    const overScroll = event.detail.left;

    Array.from(event.currentTarget.children).forEach((slide) => {
      slide.style.transform = `scale(${1 - overScroll * 0.1})`;
    });
  }}
>
  {#each Array(12).fill(0).map((_, i) => i + 1) as num (num)}
    <div>Slide {num}</div>
  {/each}
</BlossomCarousel>
```

## Examples

Explore ready-to-copy carousel patterns grouped by complexity.

[See all examples](https://www.blossom-carousel.com/docs/examples/)
