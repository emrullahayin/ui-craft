# Rules (concrete values)

These values are defaults and stack-agnostic; the project's theme/tokens win where they exist. Where tokens live depends on the stack (CSS variables, Tailwind theme, MUI/Chakra/Mantine/antd theme); see the adapter files for implementation ([stacks/](stacks/)).
Use an even, 4px-based scale for sizes (0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64…); no half or odd values (1px borders excepted).

## Typography
- Scale ratio: dense internal tool 1.125–1.2, general UI 1.2, consumer/content 1.25. Body 14–16px, headings from the scale.
- Weights: at most 2–3 (e.g. 400 / 600 / 700). Build hierarchy with weight + color contrast (primary ↔ secondary text token), not with size alone.
- Letter spacing: −0.02em on headings 18px and up; +0.01em on small labels 12px and below. For uppercase labels use +0.06em and the correct `lang` attribute so case mapping is right (e.g. Turkish i/İ, ı/I).
- Line height: headings 1.2–1.3 (even px: 18/28, 24/32), UI text 20px (for 14px), body 1.5.
- Line length: 55–75 characters (around `max-width: 640px`).
- Numbers: `font-variant-numeric: tabular-nums` in tables, counters and prices.
- `text-wrap: balance` on long headings, `text-wrap: pretty` on descriptions.

## Spacing and grouping
- 4px-based rhythm. Items within a group 4–8px, between groups 16–24px, between sections 32–48px.
- Equal spacing everywhere kills grouping; proximity should show relationships.
- Card padding: dense 12px, comfortable 16–20px.

## Surface, border, elevation
- Borders: low opacity instead of hard gray (e.g. `rgba(47, 60, 78, 0.1)` or the divider token at 60–80% opacity). Control borders (inputs) must meet 3:1 contrast; decorative dividers don't have to.
- 4 elevation levels, a single light source, no pure-black shadows:
  1. Resting card: `0 1px 2px rgba(16, 24, 40, 0.04)`
  2. Hover / floating panel: `0 8px 30px rgba(16, 24, 40, 0.04)` – `0 12px 32px rgba(16, 24, 40, 0.08)`
  3. Dropdown / sticky bar: `0 8px 24px rgba(16, 24, 40, 0.12)`
  4. Modal: the library default or `0 24px 48px rgba(16, 24, 40, 0.16)`
- Cards at the same level use the same shadow. A card inside a card differs by at most one level.
- Radius scale (e.g. 6 / 8 / 12 / 16). Nested: inner radius = outer radius − inner padding (never below 0).
- Translucent surfaces (`rgba(255,255,255,0.88)` + `backdrop-filter: blur(8–12px)`) only on floating elements (sticky bar, badge over an image), not on every card.

## Color
- One accent color, strong in one place. Instead of flooding areas with the primary color, use state tints: selected/active background at 6–12% opacity of the primary, text in the primary color.
- Instead of raw gray backgrounds (#eee, #f5f5f5), use a low-opacity neutral (e.g. `rgba(47, 60, 78, 0.06)`) or a theme token.
- Use the theme's dark text color instead of pure black.
- Color never carries meaning on its own (error = color + icon/text).
- Use a color format the stack supports (e.g. the MUI palette doesn't parse `oklch()`; see the adapter notes).

## Motion
- Durations: instant feedback 100–150ms, state transitions 200–300ms, large panels/modals 300ms; nothing over 500ms.
- Easing: a single house curve, `cubic-bezier(0.4, 0, 0.2, 1)`; ease-out on enter, exit shorter than enter.
- Animate only `transform` and `opacity`; keep color/shadow transitions short. List transitioned properties explicitly (`transition: transform 300ms …, box-shadow 300ms …`), never `all`.
- Hover lift on cards: `translateY(-2px)` + a stronger shadow; on dense list rows, only a background tint.
- Under `prefers-reduced-motion: reduce`, turn off transforms and animations; content must not stay hidden.
- Don't leave `will-change` on permanently.

## Density (internal tools)
- Compact: 40px rows, 32–40px inputs, 12px card padding. Comfortable: 52px rows, 40–48px inputs, 16px.
- Don't mix two densities on one screen.

## Forms
- Single column, labels on top; label–field 8px, between fields 20–24px.
- Validate on blur and on submit; the error message sits below the field, linked with `aria-describedby`. Don't clear the user's input on error.
- On submit, move focus to the first invalid field.
- A disabled "Save" must explain why it's disabled (no changes / missing fields); while saving, the label reads "Saving…".
- Long option lists use a searchable select; on mobile, input font size is 16px (so iOS doesn't zoom).

## Tables and lists
- Numbers and their headers are right-aligned with `tabular-nums`; one date format (`Intl.DateTimeFormat`).
- Negative values: sign + color. Empty, empty-filter-result and error states have separate messages.
- 50+ items: `content-visibility: auto` or virtualization.

## Copy
- Buttons: verb + object ("Upload image", "Delete 3 images"). The same action uses the same word everywhere.
- Errors: what happened + how to fix it ("Check your connection and try again."); no apologies, no vagueness.
- An empty state is an invitation: a one-sentence explanation + a single call to action.
- Loading labels end with "…" ("Searching…").
