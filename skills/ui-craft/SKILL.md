---
name: ui-craft
description: "Prevents the generic AI look in React, Next.js and React Native/Expo UIs: state matrix, concrete rules, measurable a11y gates, audit reports. Use when building, polishing or reviewing screens or components."
license: MIT
---

# ui-craft

A working method for taking an interface from "it works" to "crafted and proven".
The core rules are stack-agnostic (written in terms of HTML/ARIA/CSS); library- and router-specific implementation lives in adapter files. React Native apps read the core rules through their adapter (dp instead of px, accessibility props instead of ARIA).
If you can't apply a rule, say why; never skip it silently.

## Priority order (when rules conflict)

1. **The project's own rules** (CLAUDE.md, theme/tokens, shared components, styling approach). This skill doesn't override them; it works within them.
2. **Accessibility** > **performance** > **consistency** > **aesthetic preference**.
3. A decision the user made for the task at hand beats everything (e.g. "don't create a new component", "don't touch global settings").

## Workflow (every UI task)

### 1. Context and stack detection
Detect the stack first, then read only the matching adapter:

| Signal (`package.json`, folders) | Read |
|---|---|
| `@mui/material` | [references/stacks/mui.md](references/stacks/mui.md) |
| `tailwindcss`, `@radix-ui/*`, `components.json` at the root (shadcn) | [references/stacks/tailwind-shadcn.md](references/stacks/tailwind-shadcn.md) |
| `*.module.css` / `*.module.scss`, plain CSS/SCSS | [references/stacks/css-modules.md](references/stacks/css-modules.md) |
| `antd`, `@chakra-ui/*`, `@mantine/*`, `styled-components`, `@emotion/*` | [references/stacks/other-libraries.md](references/stacks/other-libraries.md) |
| `next` + an `app/` and/or `pages/` folder | [references/nextjs.md](references/nextjs.md) (both can exist) |
| `react-native` or `expo` (native screens; `react-native-web` alone is still web) | [references/stacks/react-native.md](references/stacks/react-native.md) |

Multiple matches are normal (e.g. MUI + CSS Modules + Pages Router). A `components/ui` folder on its own is not a shadcn signal; it may hold the project's own wrappers. Then:
- Read the theme and tokens: color, typography, spacing, radius, shadow, breakpoints, existing shared components. Use what exists before inventing a new color or size.
- Identify the screen type and tie decisions to it:
  - **Internal tool / operations screen:** calm, dense, familiar patterns, little and purposeful motion, a single accent color.
  - **Consumer site:** image-led, airy, trustworthy; motion still restrained.
- If you need to touch global settings (framework config, theme, shared components, dependencies), ask first.

### 2. Plan
- **One primary action** per screen. Destructive actions (delete, cancel) look secondary and require confirmation.
- **Three levels of hierarchy** are enough: heading → main content → supporting info. Create emphasis by calming the surroundings, not by enlarging the emphasized element.
- Derive the **state matrix** for every component up front ([references/states.md](references/states.md)).
- Shareable view state (filters, search, tabs, selected item) lives in the URL and survives a reload ([references/nextjs.md](references/nextjs.md)).
- Write copy in the user's language: button = verb + object, error = what happened + how to fix it.

### 3. Build
- Values: [references/rules.md](references/rules.md).
- What to avoid: [references/anti-slop.md](references/anti-slop.md).
- Styles follow the project's approach (adapter file). Color and size constants come from tokens; never write `transition: all` (or `transition-all`).

### 4. Evidence
- **Don't say "done" without looking.** Take and inspect screenshots at least at 1280 and 390 px wide, in the relevant states (empty, loading, error, selected, hover/focus).
- Describe what is on screen first, then judge. "Different" ≠ "correct".
- Measurement script ([references/gates.md](references/gates.md)): `node scripts/ui-gates.mjs <url> [options]`, run from this skill's directory; works with any stack. The first run needs `npm install` there (Node 20+, network access, a local Chrome). If it can't run (no Node, network or browser, as in some sandboxes), record the `M` gates as unmeasured and check them by eye with screenshots.
- Measure layout shift during loading (does the skeleton occupy the same position as the real content?).
- **React Native:** screenshots from the emulator/device instead of browser widths (small and large screens, font scale 2.0, light theme, RTL when localized), and `node scripts/rn-gates.mjs` on each screen instead of `ui-gates.mjs` (no install needed; needs `adb`). See [references/stacks/react-native.md](references/stacks/react-native.md).

### 5. Audit and report
- Run through the gates ([references/gates.md](references/gates.md)); record anything you couldn't measure as "unmeasured", never as a pass.
- Deliver the report in the [references/review-format.md](references/review-format.md) format.

## Quick checklist (before handoff)

On React Native, read it through the adapter: 48 dp targets, font scale 2.0 instead of a 390 px width, accessibility props instead of ARIA, RTL instead of URL state.


- [ ] One primary action; destructive actions are confirmed.
- [ ] Every component has its relevant states (empty / loading / error / interaction); anything not applicable is marked N/A with a reason.
- [ ] The loading skeleton mimics the real layout; nothing shifts when content arrives.
- [ ] Focus is visible (2px, 3:1), everything is keyboard-reachable, Esc closes, focus returns.
- [ ] Contrast: text 4.5:1, large text and control borders 3:1.
- [ ] No horizontal overflow at 390 px; long text truncates or wraps (`min-width: 0` on flex/grid children).
- [ ] Transitions list their properties explicitly; `prefers-reduced-motion` is supported.
- [ ] No hard-coded colors or sizes (outside tokens/theme); sizes follow the project's scale.
- [ ] View state is in the URL (where needed) and survives a reload.
- [ ] Verified with screenshots; the measurement script report is clean or its findings are justified.
