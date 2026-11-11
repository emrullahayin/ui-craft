# Anti-slop: generic "AI-made" tells and what to use instead

| Tell | Why it's bad | Instead |
|---|---|---|
| The UI library's untouched defaults (MUI/antd/Chakra cards, buttons and fields as-is; shadcn's unmodified template) | feels like a 2018 form builder / template | the project theme and shared components + surface, border and spacing rules in the project's styling approach |
| Dashed gray border (`2px dashed #ccc`) | cheap, noisy | a soft ring: `box-shadow: inset 0 0 0 2px` at 30% of the primary color + a light background tint |
| Hard dark-gray border | heavy | `rgba(47, 60, 78, 0.1)` or the divider token at low opacity |
| Raw gray background (#eee, #f5f5f5) | dead | a low-opacity neutral or a token |
| Pure-black text, pure-black shadows | harsh | the theme's dark text; layered low-opacity shadows |
| Everything filled with the solid primary color | shouts | one primary action; others outlined/text buttons; selected state as a 6–12% tint of the primary |
| Purple→blue gradients, glass effects everywhere | template tell | one accent, in one place; glass only on floating elements |
| The same radius and shadow everywhere | no identity | a radius scale by hierarchy, 4 elevation levels |
| State changes without transitions | crude | 150–300ms, one curve, property by property |
| `transition: all` / `transition-all`, bouncy easing, constantly floating elements | performance cost + distracting | `transform`/`opacity`, ease-out, only in response to user actions |
| Hover scaling on list rows | jitter on dense screens | a background tint only; lift is for cards |
| A spinner for every load | tells the user nothing | a skeleton that mimics the layout; a thin bar + "…" text while an action runs |
| An UPPERCASE eyebrow above every heading, "A · B · C" meta split down the middle | template language | structure that actually carries information; count badges, labeled rows |
| Three equal cards (icon + title + text) | filler | a layout driven by the content's real priority |
| 3 primary calls to action on one screen | decision fatigue | one primary action |
| Vague copy ("Submit", "An error occurred") | doesn't inspire trust | verb + object; error = what happened + how to fix it |
| An error that paints the whole field red | panic | a message below the field + a tinted border |

## Stay restrained
- A "polish" request **is not a license to overdo it**: first find what to remove (the Rams test: would anything be lost if this element went away?), then add what's missing.
- Let one element be memorable; keep its surroundings calm and disciplined.
- Ask before creating a new shared component/wrapper; solve it with the existing shared components and theme.
