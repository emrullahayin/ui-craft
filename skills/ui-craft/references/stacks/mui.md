# MUI adapter (v5 / v6 / v7)

Read the version from `package.json` (`@mui/material`); differences are marked by version below.

## Tokens
- Source: `createTheme` — `palette`, `typography`, `shape.borderRadius`, `shadows`, `spacing`, `breakpoints`. Look for a rule's value in the theme first; changing the theme is a global setting, ask.
- `theme.spacing(1)` is 8px by default; use `theme.spacing(0.5)` for a 4px step. The project may have changed `spacing`; read it from the theme.
- Default breakpoints are xs 0 / sm 600 / md 900 / lg 1200 / xl 1536; projects often change them, read them from the theme.
- Color tints: `alpha(theme.palette.primary.main, 0.08)` (`@mui/material/styles`). `alpha/darken/lighten` parse hex, rgb and hsl; don't put `oklch()` in the palette.
- v6+ with CSS variables on (`cssVariables: true`): `` `rgba(${theme.vars.palette.primary.mainChannel} / 0.08)` ``.

## Writing styles
- One-off: `sx`. Repeated: `styled()` or the project's styling approach (CSS Modules, etc.). Component-wide: theme `components.Mui*.styleOverrides` (global setting, ask).
- When MUI and CSS Modules are combined, injection order so module CSS wins: v5 `StyledEngineProvider injectFirst`; v6+ in the App Router `AppRouterCacheProvider options={{ enableCssLayer: true }}`. If the project already has it set up, follow that; otherwise don't fight specificity (`!important`), ask.
- Transitions: `theme.transitions.create(['transform', 'box-shadow'], { duration: theme.transitions.duration.shorter })`. `create()` without arguments produces `all`; don't use it.
- Wrap hover effects in `'@media (hover: hover)'`.
- Grid: v5 `Grid item xs={…}`; v6 `Grid2 size={…}`; in v7 `Grid` is the former Grid2 (`size`), and the old API is `GridLegacy`.

## States
| State | MUI equivalent | Note |
|---|---|---|
| Focus | `ButtonBase` → `.Mui-focusVisible`; `focusVisibleClassName` | If you use `disableRipple`, provide the focus style yourself. On outlined fields the ring is on a sibling element: `fieldset.MuiOutlinedInput-notchedOutline` |
| Loading | `Skeleton variant="rounded"` at real sizes; `LinearProgress` (2px) | v5 `Button` has no `loading` (`@mui/lab` `LoadingButton`); v6.4+ has `Button loading`. In both, prefer `disabled` + "Saving…" + a thin bar over a spinner |
| Error | `TextField error helperText` | `helperText` is linked via `aria-describedby` |
| Success | `Snackbar` | `Alert` defaults to `role="alert"`; give success notifications `role="status"` |
| Disabled | `disabled` → `.Mui-disabled` | `Tooltip` doesn't open on a disabled button; wrap the button in a `span` |
| Selected | `ToggleButton` `aria-pressed`, `Tab` `aria-selected`, `ListItemButton selected` | color + a marker |

## Dialogs, drawers, menus
- `Dialog` / `Drawer` / `Menu` trap focus, close on Esc and return focus to the trigger; don't break this (no `disableEnforceFocus` or `disableRestoreFocus` without a reason).
- In destructive confirmations, `autoFocus` goes on the "Cancel" button; the confirm button is `color="error"`.
- Don't remount a `Drawer`/`Dialog` by changing its `key`: a freshly mounted component doesn't play its enter transition (the exit plays, the enter doesn't). Reset form state on open during render (keep the previous `open` value in state and compare).
- Heavy content (cropper, editor) via `next/dynamic`, preloaded on user intent.

## Icons
- Import from single-icon paths like `@mui/icons-material/Close`; barrel imports slow down the dev build.
- `SvgIcon` is treated as decorative (`aria-hidden`); give icon-only `IconButton`s an `aria-label`.

## Next.js
- Pages Router: the Emotion cache in `_app` + `_document` (`@mui/material-nextjs` `AppCacheProvider` + `documentGetInitialProps`, or the project's existing setup).
- App Router: `@mui/material-nextjs` `AppRouterCacheProvider` in the root layout. MUI components carry `"use client"` themselves and can be imported from server components; but anything using `styled()`, a function in `sx`, event handlers or `useTheme` must be a client component.
- `useMediaQuery` returns `false` on the server; build the initial layout with CSS breakpoints or pass a server-provided value ([nextjs.md](../nextjs.md#hydration)).
- The script's reports hide generated `css-xxxx` and `Mui*-root` classes; give elements a meaningful class or `id` so locations are readable.
