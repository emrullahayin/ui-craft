# CSS / SCSS Modules adapter (plain CSS included)

## Tokens
- Single source: `:root` CSS variables (e.g. `styles/variables.css`) or an SCSS variables/mixins file. Module files read values with `var(--…)`; they don't hard-code hex/px (D1).
- Color tints: `color-mix(in srgb, var(--color-primary) 8%, transparent)` (Chrome 111, Safari 16.2, Firefox 113). For older target browsers, use an RGB channel variable: `--color-primary-rgb: 33 20 95;` → `rgb(var(--color-primary-rgb) / 0.08)`.
- Breakpoints: the project's media-query file or SCSS mixin. CSS variables don't work inside media query conditions.

## Writing styles
- If the project's convention is nesting (SCSS, postcss-nested or native nesting), keep the `&:hover`, `&:focus-visible`, `.child` tree; don't flatten it into a list of selectors.
- Tie states to accessibility attributes instead of multiplying classes: `&[aria-selected='true']`, `&[aria-pressed='true']`, `&[aria-invalid='true']`, `&[data-state='open']`, `&:disabled`. That way appearance and ARIA can't drift apart.
- Conditional classes with `clsx` / `classnames`; don't build module class names by hand-concatenating strings.
- `:global(...)` only to override a third-party internal class, and only under a local class: `.root :global(.cropper-view-box) { … }`.
- Shared styles: `composes: base from './shared.module.css';` or an SCSS mixin.

## States
- Focus: `&:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }`. If the ring is a shadow, add `@media (forced-colors: active) { outline: 2px solid CanvasText; }`.
- Hover: `@media (hover: hover) { &:hover { … } }`.
- Reduced motion: `@media (prefers-reduced-motion: reduce) { transition: none; animation: none; transform: none; }`.
- Skeleton: background + a shimmer `@keyframes`, a flat background under reduced motion; dimensions match the real content (`aspect-ratio`, fixed line height).
- Long lists: `content-visibility: auto; contain-intrinsic-size: auto 280px;`.

## Next.js
- Modules work in both routers. Global CSS: only from `pages/_app` in the Pages Router; in the App Router it can be imported from a layout, page or component (the root layout is preferred).
- When combined with a UI library (MUI, antd), see that adapter for injection order/specificity; don't solve it with `!important`.
