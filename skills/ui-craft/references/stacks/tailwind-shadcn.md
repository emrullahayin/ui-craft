# Tailwind CSS + shadcn/ui (Radix) adapter

Version: Tailwind v3 (`tailwind.config.*`) or v4 (`@import "tailwindcss"` + `@theme` in CSS); if shadcn is present, there's a `components.json` at the root.

## Tokens
- v3: `tailwind.config` → `theme.extend`. v4: `@theme { --color-brand-500: …; }` in CSS. shadcn tokens are CSS variables in `globals.css` (`--background`, `--foreground`, `--primary`, `--muted-foreground`, `--border`, `--ring`…).
- Rule equivalents: secondary text `text-muted-foreground`, borders `border-border` (or `border-foreground/10`), selected background `bg-primary/10`, focus ring `ring-ring`.
- If you need a new color or size, add it as a token (global setting, ask). Don't put arbitrary values in classes (`p-[13px]`, `bg-[#123456]`) (D1).
- The default scale steps by 4px: `p-1` 4, `p-2` 8, `p-3` 12, `p-4` 16, `p-6` 24; the `.5` steps are also even px (`p-1.5` 6, `p-2.5` 10).
- shadcn + v4 colors may be `oklch()`; the opacity modifier (`/10`) works with them.

## Writing classes
- Merge conditional or externally passed classes with `cn()` (clsx + tailwind-merge); don't leave conflicting classes (`p-2 … p-4`).
- Extract repeated class bundles into a component or a `cva` variant.
- Long text: `min-w-0` + `truncate` or `line-clamp-2` on flex/grid children; headings `text-balance`, descriptions `text-pretty`; numbers `tabular-nums`.

## Focus
- `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`. `ring` is a shadow and disappears in forced-colors mode; keep a transparent outline alongside it: in v3 `outline-none` (gives a 2px transparent outline), in v4 `outline-hidden` (v4's `outline-none` removes the outline entirely).
- Custom checkbox/switch: native input `sr-only peer`, visual box `peer-focus-visible:ring-2` + `peer-checked:…` (or Radix Checkbox/Switch).

## Motion
- Don't write `transition-all`. Use `transition-transform`, `transition-colors`, `transition-shadow`, `transition-opacity` or `transition-[transform,box-shadow]` + `duration-200 ease-out`.
- Reduced motion: `motion-reduce:transition-none motion-reduce:transform-none`; `motion-safe:animate-pulse` on skeletons.
- Hover: in v4, `hover:` only applies on hover-capable devices; in v3 without `future.hoverOnlyWhenSupported` (global setting), keep hover-revealed elements visible on touch devices.
- Radix open/close: `data-[state=open]:animate-in data-[state=closed]:animate-out` (v3 `tailwindcss-animate`, v4 `tw-animate-css`).

## States (shadcn)
| State | Equivalent |
|---|---|
| Loading | `Skeleton` at real sizes (`h-*`, `w-*`, `aspect-*`); on buttons, `disabled` + "Saving…" |
| Error | `aria-invalid` + `FormMessage` (the `Form` component wires up `aria-describedby`); `aria-invalid:border-destructive` (v4; in v3 `aria-[invalid=true]:`) |
| Success | `sonner` toast |
| Disabled | `disabled:pointer-events-none disabled:opacity-50`; the reason it's disabled must be written out |
| Selected | Radix `data-[state=checked]` / `data-[state=active]`; Radix provides the `aria-*` |
| Destructive | `variant="destructive"` on both the trigger and the `AlertDialog` confirmation; focus on `AlertDialogCancel` |

## shadcn rules
- `components/ui/*` are components copied into the project's code; changing them affects every screen (global setting, ask). Apply screen-specific differences with `className`.
- Radix provides the focus trap, Esc, `aria-*` and focus return; don't block `onOpenAutoFocus` / `onCloseAutoFocus` without a reason.
- Decorative icons (lucide) get `aria-hidden`; icon-only buttons get an `aria-label` or `sr-only` text.
- The unmodified template (default neutral palette, the same `rounded-lg` + `shadow-sm` on every card) is an anti-slop tell; use the project's tokens and a radius/elevation scale by hierarchy.
