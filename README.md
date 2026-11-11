# ui-craft

[![CI](https://github.com/emrullahayin/ui-craft/actions/workflows/ci.yml/badge.svg)](https://github.com/emrullahayin/ui-craft/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Stop React and Next.js interfaces from looking AI-generated.**

ui-craft is an [Agent Skill](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview) that gives Claude a working method for UI work: plan every state up front, build with concrete values instead of library defaults, prove the result with screenshots and measurable accessibility gates, and report findings with evidence. It works with any styling stack (MUI, Tailwind/shadcn, CSS/SCSS Modules, Ant Design, Chakra, Mantine, styled-components/Emotion) and with both the Pages and App Router.

## What it does

- **Detects your stack** and reads only the matching adapter, so advice fits your theme, tokens and components.
- **Plans states before code:** default, hover, focus, active, disabled, loading, error, empty, success, selected, drag/drop.
- **Applies concrete rules:** type scale, 4px spacing rhythm, a four-level elevation scale, motion timings, density, forms, tables and copy.
- **Avoids generic "AI-made" tells:** untouched library defaults, gradients everywhere, spinners for every load, three identical cards.
- **Measures instead of guessing:** a headless-Chrome script checks overflow, contrast, focus visibility, obscured focus, target size, names and labels, heading structure, motion and axe-core WCAG 2.2 AA rules.
- **Reports with evidence:** every finding has a location, a concrete fix value and proof; anything unmeasured is listed as such, never as a pass.

## Install

### Claude Code

```
/plugin install ui-craft --marketplace emrullahayin/ui-craft
```

On Claude Code versions before 2.1.275, use two steps: `/plugin marketplace add emrullahayin/ui-craft`, then `/plugin install ui-craft@ui-craft`.

### claude.ai

1. Download **[ui-craft.zip](https://github.com/emrullahayin/ui-craft/releases/latest/download/ui-craft.zip)** (latest release).
2. In **Settings → Capabilities**, turn on **Code execution and file creation**.
3. Go to **Customize → Skills**, click **+ → Create skill → Upload a skill**, and choose the zip.

Skills you enable in claude.ai also load in Claude Code when you sign in with the same account.

### Claude API

Upload the `skills/ui-craft` folder with the [Skills API](https://platform.claude.com/docs/en/build-with-claude/skills-guide) and reference its `skill_id` in the `container` parameter. The API sandbox has no network access, so the measurement script can't run there; the skill falls back to manual checks.

### Manual (any agent that reads `SKILL.md` folders)

```bash
git clone https://github.com/emrullahayin/ui-craft.git
ln -s "$PWD/ui-craft/skills/ui-craft" ~/.claude/skills/ui-craft
```

## Usage

The skill triggers on its own when you build or review UI. Some prompts that use it well:

- "Build the orders list page with filters and a details drawer. We use MUI and the Pages Router."
- "Polish this settings form; it looks like a default template."
- "Audit http://localhost:3000/checkout for accessibility and visual quality."

## Measurement script

The script lives in the skill folder and needs Node 20+ and a local Chrome:

```bash
cd skills/ui-craft          # or wherever the skill is installed
npm install                 # first run only
node scripts/ui-gates.mjs http://localhost:3000/page --widths 1280,390 --out report.md
```

| Option | Purpose |
|---|---|
| `--widths 1280,390` | viewport widths to measure |
| `--cookie name=value` | login cookie (repeatable) |
| `--wait <selector>` | element that signals the page is ready |
| `--setup setup.mjs` | runs before the page opens (`page.route` mocks, cookies) |
| `--channel chromium` | use Playwright's Chromium instead of Chrome (`npx playwright-core install chromium` first) |
| `--no-axe` | skip axe-core |

Exit codes: `0` no Required findings, `1` at least one Required finding, `2` couldn't measure. The script only reads the page; the one key it presses is Tab.

## Repository layout

```
.claude-plugin/        plugin and marketplace manifests
skills/ui-craft/       the skill: SKILL.md, references/, scripts/
tests/                 fixture pages and the script's test runner
```

## Development

```bash
npm run setup      # install the script's dependencies
npm test           # run the fixture tests (needs Chrome)
npm run package    # build dist/ui-craft.zip for claude.ai
```

## License

[MIT](LICENSE). See [NOTICE.md](NOTICE.md) for the projects this work draws on.
