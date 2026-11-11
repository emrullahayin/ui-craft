# State matrix

Plan the states below **up front** for every interactive component and data view. If a state doesn't apply, write `N/A` with a reason in the table; never skip it silently.

| State | When | Implementation (HTML/ARIA/CSS; see [stacks/](stacks/) for stack-specific equivalents) |
|---|---|---|
| Default | always | theme tokens |
| Hover | pointer devices | background tint / slight lift; under `@media (hover: none)`, make hover-revealed elements visible |
| Focus | always | `:focus-visible` + `outline: 2px solid` + `outline-offset: 2px` (or an inset of −2px). `outline: none` only with an equivalent visible ring; in forced-colors mode shadows disappear but outlines remain |
| Active / pressed | clickable | `translateY(0)` / darker tone |
| Disabled | conditional | `disabled`; text or a hint explaining why. If the reason matters, use `aria-disabled` + an explanation (keeps it focusable) |
| Loading | async | a skeleton that mimics the layout (at real sizes); while an action runs, a thin progress bar (2px, `role="progressbar"`) + "Saving…"; `aria-busy`. Spinners are not preferred |
| Error | input / network | `aria-invalid` + a message below the field (`aria-describedby`); don't paint the whole field red; "Try again" on network errors |
| Empty | lists / data | a soft icon (on an accent-tinted background) + one sentence + one call to action; "no data yet" and "nothing matches the filter" are different states |
| Success | submission | a short notification (toast/snackbar, `role="status"`) + the view updates |
| Selected | selectable | `aria-pressed` / `aria-selected` / `aria-current`; color + a marker (not color alone) |
| Interaction (drag/drop) | drag and drop | the drop zone glows with a soft ring (`box-shadow: inset 0 0 0 2px` at 30% of the primary color), not a dashed border; a keyboard alternative is mandatory |

## Rules
- Feedback must start within 100ms (at least the button state).
- Skeleton and real content have the same height and width; target 0 px layout shift when loading finishes.
- After a failed action, don't close the form; keep what the user entered.
- Destructive actions: a confirmation dialog (focus on "Cancel") or an undo window; never immediate.
- If the user tries to close during a long-running action (Esc / closing the page), ask for confirmation; on unsaved changes, warn with `beforeunload`.
- Prefer text + a thin bar over the library's ready-made loading button (with a spinner); see the adapter file for version differences.

## Checklist table template (attach to the report)

| Component | Default | Hover | Focus | Active | Disabled | Loading | Error | Empty | Success |
|---|---|---|---|---|---|---|---|---|---|
| Example: Image card | ✓ | ✓ | ✓ | N/A (no button) | N/A | ✓ skeleton | N/A | ✓ (grid) | N/A |
