# Quality gates

Every gate ends in one of three results: **pass**, **fail**, **unmeasured**. Unmeasured never counts as a pass; list it separately in the report. Never report a number you didn't measure (contrast ratio, score).

`M` = measured by `scripts/ui-gates.mjs` · `E` = checked by eye / with screenshots.

## A. Accessibility (WCAG 2.2 AA baseline)
| ID | Gate | Threshold | How |
|---|---|---|---|
| A1 | Text contrast | normal 4.5:1; large (24px+ or 18.66px+ bold) 3:1 | M (on solid backgrounds; over images/gradients it's "unmeasured") |
| A2 | Control and focus ring contrast | 3:1 against adjacent colors | E (partly M) |
| A3 | Focus visible | a visible change on every element focused with Tab | M |
| A4 | Focus not obscured (2.4.11) | the focused element isn't hidden under a sticky bar/header | M (`elementFromPoint`) + `scroll-margin`/`scroll-padding` |
| A5 | Target size (2.5.8) | ≥ 24×24px (except inline links and controls counted together with their label); 44px target on consumer sites | M |
| A6 | Keyboard | Tab reaches every control, Enter/Space work, Esc closes, focus returns to the trigger, no traps | E (M: Tab order) |
| A7 | Name / label | every button and field has an accessible name; images have `alt` (`alt=""` if decorative) | M |
| A8 | Status messages (4.1.3) | notifications/errors use `role="status"`/`alert` or a live region | E |
| A9 | Heading structure | one h1, no skipped levels | M |
| A10 | Redundant entry (3.3.7), accessible authentication (3.3.8), consistent help (3.2.6) | in multi-step flows | E |

## B. Layout
| ID | Gate | Threshold | How |
|---|---|---|---|
| B1 | No horizontal overflow | 1280, 390 (and 320) px | M |
| B2 | Loading shift | skeleton → content position difference 0 px | E (not the measurement script; a scenario test) |
| B3 | No clipped or overlapping text | long names, many tags, 3-digit numbers | E |
| B4 | Cards in a row have equal height; ≥ 8px between controls | | E |

## C. Motion
| ID | Gate | Threshold | How |
|---|---|---|---|
| C1 | No `transition: all` | 0 elements | M |
| C2 | Reduced motion | no transforms/animations under `prefers-reduced-motion: reduce`; content stays visible | M (partly) |
| C3 | Duration limit | ≤ 500ms | M |

## D. Code and consistency
| ID | Gate | How |
|---|---|---|
| D1 | No hard-coded colors/sizes outside tokens (theme/token files excepted) | in changed files, `grep -nE '#[0-9a-fA-F]{3,8}\b'`; in Tailwind, arbitrary values (`[13px]`, `[#123456]`); exceptions are justified |
| D2 | No clickable `div` (use `button`/`a`), no index `key` | review |
| D3 | Destructive actions use the danger color on both the trigger and the confirmation; confirmation focus is on "Cancel" | review |
| D4 | State matrix complete (non-applicable states justified) | [states.md](states.md) table |
| D5 | The project's style rules (scale, nested CSS, class order, etc.) | review |
| D6 | Next.js: interactive code is a client component only where needed; view state is in the URL | [nextjs.md](nextjs.md) |

## Measurement script
```bash
cd <skill directory>   # the folder that contains this skill's SKILL.md
npm install            # first time only (playwright-core + axe-core; Node 20+)
node scripts/ui-gates.mjs http://localhost:3000/page \
  --widths 1280,390 \
  --wait "main" \
  --out report.md
```
Optional flags:
- `--cookie name=value` (repeatable): login cookies, e.g. `--cookie authToken=...`.
- `--wait <selector>`: the element that signals content is ready.
- `--setup mock.mjs`: when there's no backend, mock requests with `page.route` before the page opens.

Notes:
- Exit code: `0` no Required findings, `1` at least one Required finding, `2` couldn't measure (page failed to open, etc.).
- Uses the system Chrome (`--channel chrome`) and runs headless. Without Chrome: `npx playwright-core install chromium`, then pass `--channel chromium` (or `--channel msedge` for Edge).
- The script only reads; it never clicks or types on the page (except the Tab key).

## React Native (Android)
Native screens have no DOM, so `ui-gates.mjs` doesn't apply; `scripts/rn-gates.mjs` reads the Android accessibility tree (`uiautomator dump`) and a screenshot over `adb`, and measures the screen that is open right now. It never taps or types, has no dependencies (Node 20+ and `adb`), and works for any Android app (React Native, Expo, Flutter, native).

| ID | Gate | Threshold | How |
|---|---|---|---|
| A1 | Text contrast | as above | M (estimated from pixels; over images/gradients it's "unmeasured"; a 3–4.5:1 result on tall text is Recommended because the font size isn't in the tree) |
| A5 | Target size | < 24 dp Required; < 48 dp Recommended (Android 48 dp, iOS 44 pt) | M (`hitSlop` isn't visible, and a text input can report a box shorter than its field; tap-test those by hand) |
| A7 | Name | every control has a label or text | M |
| B1 | Text cut off | text touching the screen edge outside a horizontal scroller | M |
| B3 | Overlapping text | two text boxes overlapping ≥ 20% (identical boxes are treated as intentional layers) | M |
| A3, A6, B2, B4, C1–C3 | focus, keyboard, loading shift, motion | | E (screenshots, a hardware keyboard, Reduce Motion on) |

```bash
cd <skill directory>
node scripts/rn-gates.mjs --out report.md                         # the screen open on the device now
node scripts/rn-gates.mjs --font-scales 1,1.3,2 --shots shots/    # also at larger system font sizes
node scripts/rn-gates.mjs --dump ui.xml --png ui.png --density 420 # offline: saved files, no device
```
- `--serial <id>` when several devices are connected; `--min-target 44` to judge against the iOS size.
- `--font-scales` changes the system setting and restores it afterwards; the app may re-create its screen, so check the saved screenshots show the screen you meant to measure.
- Exit codes are the same as `ui-gates.mjs`. Run it per screen and per state (empty list, open sheet, error), and in every theme.
