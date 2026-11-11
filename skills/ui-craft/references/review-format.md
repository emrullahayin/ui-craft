# Audit report format

Use this format when an audit is requested or before handoff. Keep it short; every finding carries a concrete value and evidence.

## 1. Verdict
One line: **Ship** / **Ship with minor fixes** / **Rework** + a one-sentence reason.

## 2. Findings

| ID | Severity | Location | Issue | Principle | Fix | Evidence |
|---|---|---|---|---|---|---|
| A1-01 | Required | `ProductCard` title meta | "Tags" label at 3.9:1 | WCAG 1.4.3 | `#8f959f` → `#4b5564` (7.5:1) | ui-gates report, row 4 |
| B1-01 | Recommended | list at 390px | 2px horizontal overflow | Reflow 1.4.10 | `min-width: 0` on the segment buttons | screenshot `mobile.png` |

- **Severity:** Required (accessibility violation, broken flow, wrong information) · Recommended (consistency, polish) · Optional (exploration).
- **At most 3 Required** items are highlighted; the rest are Recommended/Optional.
- A finding without a location and a concrete fix value doesn't go into the report.
- Don't report an unmeasured ratio/score; put what you couldn't measure in section 4.

## 3. State matrix
The [states.md](states.md) table, for the changed components.

## 4. What I couldn't evaluate
Unmeasured gates (e.g. text contrast over images, a real screen reader run, performance with real data) and why.

## 5. Strengths (at most 2)
Name what should be preserved so the next change doesn't break it.
