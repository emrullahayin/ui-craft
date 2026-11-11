#!/usr/bin/env node
// ui-gates: opens a page in headless Chrome, measures the measurable UI gates and produces a Markdown report.
// Touches the page only with the Tab key; never clicks or types.
// Exit: 0 no Required findings · 1 at least one Required finding · 2 couldn't measure.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Class names hidden from report locations: generated (css-/sc-/Mui*-root) and Tailwind utilities aren't readable.
// Passed into the page as strings because page.evaluate functions can't see the outer scope.
const CLASS_FILTERS = {
  noise: /^(css|sc|jsx|emotion|mantine|chakra)-|^Mui[A-Z][a-zA-Z]*-(root|input|label)$|[:[\]/]/.source,
  utility: /^-?(p[xytrbl]?|m[xytrbl]?|gap|space-[xy]|w|h|size|min-[wh]|max-[wh]|text|font|leading|tracking|bg|border|rounded|shadow|ring|outline|flex|grid|inline|block|hidden|contents|items|justify|self|place|content|col|row|basis|grow|shrink|order|relative|absolute|fixed|sticky|static|inset|top|left|right|bottom|z|opacity|overflow|truncate|whitespace|break|transition|duration|ease|delay|cursor|select|pointer-events|aspect|object|underline|sr-only|not-sr-only)(-|$)/.source,
};

const HELP = `Usage: node scripts/ui-gates.mjs <url> [options]
  --widths 1280,390     widths to measure
  --height 900          viewport height
  --cookie name=value   cookie (repeatable; set on the url's domain)
  --wait <selector>     element to wait for before measuring
  --delay 600           extra wait after load (ms)
  --max-tab 60          maximum number of focus stops to visit with Tab
  --channel chrome      browser channel (chrome | msedge | chromium)
  --out report.md       also write the report to a file
  --setup setup.mjs     runs before the page opens: export default async ({ context, page }) => {}
                        (mock with page.route when there's no backend, login cookies, etc.)
  --no-axe              don't run axe-core`;

const parseArgs = argv => {
  const opts = {
    widths: [1280, 390],
    height: 900,
    cookies: [],
    wait: null,
    delay: 600,
    maxTab: 60,
    channel: 'chrome',
    out: null,
    setup: null,
    axe: true,
    url: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === '--widths') opts.widths = next().split(',').map(Number).filter(Boolean);
    else if (arg === '--height') opts.height = Number(next());
    else if (arg === '--cookie') opts.cookies.push(next());
    else if (arg === '--wait') opts.wait = next();
    else if (arg === '--delay') opts.delay = Number(next());
    else if (arg === '--max-tab') opts.maxTab = Number(next());
    else if (arg === '--channel') opts.channel = next();
    else if (arg === '--out') opts.out = next();
    else if (arg === '--setup') opts.setup = next();
    else if (arg === '--no-axe') opts.axe = false;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (!opts.url) opts.url = arg;
  }
  return opts;
};

// ---------- measurements that run in the browser ----------
// (passed to page.evaluate; they can't access variables from the outer scope)
const measurePage = filters => {
  const NOISE_CLASS = new RegExp(filters.noise);
  const UTILITY_CLASS = new RegExp(filters.utility);
  const findings = [];
  const unmeasured = [];
  const vw = window.innerWidth;

  const short = el => {
    if (!el || el === document.body) return 'body';
    const parts = [];
    let node = el;
    for (let depth = 0; node && node !== document.body && depth < 3; depth += 1) {
      let part = node.tagName.toLowerCase();
      if (node.id) part += `#${node.id}`;
      const classes = [...node.classList].filter(c => !NOISE_CLASS.test(c) && !UTILITY_CLASS.test(c)).slice(0, 2);
      if (classes.length) part += `.${classes.join('.')}`;
      else if (node.dataset.slot) part += `[data-slot="${node.dataset.slot}"]`;
      parts.unshift(part);
      if (node.id) break;
      node = node.parentElement;
    }
    return parts.join(' > ');
  };

  const isVisible = el => {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const textOf = el => (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);

  // B1 — horizontal overflow
  const docWidth = document.documentElement.scrollWidth;
  if (docWidth > vw + 1) {
    const offenders = [...document.querySelectorAll('body *')]
      .filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.right > vw + 1 && rect.width > 0 && isVisible(el);
      })
      .slice(0, 5)
      .map(el => `${short(el)} (right edge ${Math.round(el.getBoundingClientRect().right)}px)`);
    findings.push({ id: 'B1', severity: 'Required', where: offenders.join('; ') || 'body', issue: 'Horizontal overflow', measure: `${docWidth - vw}px` });
  }

  // A1 — text contrast (on solid backgrounds)
  const parseColor = value => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = '1'] = m[1].split(/[\s,/]+/).filter(Boolean);
    return { r: +r, g: +g, b: +b, a: +a };
  };
  const blend = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
    return {
      r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
      g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
      b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
      a,
    };
  };
  const luminance = ({ r, g, b }) => {
    const ch = v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const ratio = (a, b) => {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  // The background is read from ancestors only; a background on a separate positioned layer can't be seen
  const backgroundOf = el => {
    const layers = [];
    let explicit = false;
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage && style.backgroundImage !== 'none') return null;
      const color = parseColor(style.backgroundColor);
      if (color && color.a > 0) {
        layers.push(color);
        if (color.a >= 1) {
          explicit = true;
          break;
        }
      }
    }
    const color = layers.reverse().reduce((acc, layer) => blend(layer, acc), { r: 255, g: 255, b: 255, a: 1 });
    return { color, explicit };
  };
  const contrastSeen = new Set();
  let contrastUnmeasured = 0;
  [...document.querySelectorAll('body *')].forEach(el => {
    const ownText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!ownText || !isVisible(el)) return;
    // 1.4.3: inactive controls are exempt (native, ARIA, Radix/Headless/Mantine data-disabled, MUI, antd)
    if (el.closest('[disabled], [aria-disabled="true"], [data-disabled], .Mui-disabled, [class*="ant-"][class*="-disabled"]')) return;
    if (el.closest('svg, img, picture, video, canvas')) return;
    const style = getComputedStyle(el);
    const fg = parseColor(style.color);
    if (!fg) return;
    const background = backgroundOf(el);
    if (!background) {
      contrastUnmeasured += 1;
      return;
    }
    const bg = background.color;
    const value = ratio(blend(fg, bg), bg);
    // A near-invisible result most likely means the background is on a separate layer; don't report an exact ratio
    if (value < 1.5 || (!background.explicit && value < 3)) {
      contrastUnmeasured += 1;
      return;
    }
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    if (value + 0.005 < need) {
      const key = `${short(el)}|${style.color}`;
      if (contrastSeen.has(key)) return;
      contrastSeen.add(key);
      findings.push({
        id: 'A1',
        severity: 'Required',
        where: `${short(el)} "${textOf(el)}"`,
        issue: `Low text contrast (${large ? 'large text' : 'normal text'}, requires ${need}:1)`,
        measure: `${value.toFixed(2)}:1 (${style.color} / rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)}))`,
      });
    }
  });
  if (contrastUnmeasured) unmeasured.push(`A1: the background of ${contrastUnmeasured} text element(s) couldn't be read reliably (image/gradient or a separate layer); check manually`);

  // A5 — target size (24px, with the WCAG 2.5.8 spacing exception and the inline-link exception)
  const interactiveSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])';
  const targets = [...document.querySelectorAll(interactiveSelector)].filter(isVisible);
  const rects = targets.map(el => el.getBoundingClientRect());
  targets.forEach((el, index) => {
    const rect = rects[index];
    if (rect.width >= 24 && rect.height >= 24) return;
    const style = getComputedStyle(el);
    if (el.tagName === 'A' && style.display === 'inline' && (el.parentElement?.innerText || '').trim().length > textOf(el).length + 2) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // Spacing exception: a 24px circle centered on this target must not intersect
    // another target, nor the 24px circle of another undersized target
    const tooClose = rects.some((other, otherIndex) => {
      if (otherIndex === index) return false;
      const ox = Math.max(other.left, Math.min(cx, other.right));
      const oy = Math.max(other.top, Math.min(cy, other.bottom));
      if (Math.hypot(ox - cx, oy - cy) < 12) return true;
      if (other.width >= 24 && other.height >= 24) return false;
      return Math.hypot(other.left + other.width / 2 - cx, other.top + other.height / 2 - cy) < 24;
    });
    if (!tooClose) return;
    findings.push({
      id: 'A5',
      severity: 'Required',
      where: `${short(el)} "${textOf(el) || el.getAttribute('aria-label') || ''}"`,
      issue: 'Target is smaller than 24×24px and too close to a neighbor',
      measure: `${Math.round(rect.width)}×${Math.round(rect.height)}px`,
    });
  });

  // A7 — accessible name, alt text, field label
  const nameOf = el => {
    const labelledby = el.getAttribute('aria-labelledby');
    const fromLabelledby = labelledby ? labelledby.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim() : '';
    const imgAlt = [...el.querySelectorAll('img[alt]')].map(img => img.alt).join(' ').trim();
    const svgTitle = el.querySelector('svg title')?.textContent || '';
    return (el.getAttribute('aria-label') || fromLabelledby || textOf(el) || el.getAttribute('title') || imgAlt || svgTitle).trim();
  };
  document.querySelectorAll('button, a[href], [role="button"], [role="link"]').forEach(el => {
    if (!isVisible(el) || nameOf(el)) return;
    findings.push({ id: 'A7', severity: 'Required', where: short(el), issue: 'Button/link has no accessible name', measure: 'empty name' });
  });
  document.querySelectorAll('img').forEach(el => {
    if (!el.hasAttribute('alt')) findings.push({ id: 'A7', severity: 'Required', where: `${short(el)} ${el.getAttribute('src')?.slice(-40) || ''}`, issue: 'Image has no alt (use alt="" if decorative)', measure: 'no alt' });
  });
  document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea').forEach(el => {
    if (!isVisible(el) && Number(getComputedStyle(el).opacity) !== 0) return;
    const hasLabel = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.getAttribute('title');
    if (!hasLabel) findings.push({ id: 'A7', severity: 'Required', where: short(el), issue: `Field has no label${el.placeholder ? ' (a placeholder is not a label)' : ''}`, measure: 'no label' });
  });

  // A9 — heading structure
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(isVisible);
  const h1Count = headings.filter(h => h.tagName === 'H1').length;
  if (h1Count !== 1) findings.push({ id: 'A9', severity: 'Recommended', where: 'page', issue: 'A page should have exactly one h1', measure: `${h1Count} h1` });
  headings.reduce((prev, h) => {
    const level = Number(h.tagName[1]);
    if (prev && level > prev + 1) findings.push({ id: 'A9', severity: 'Recommended', where: `${short(h)} "${textOf(h)}"`, issue: `Heading level skips (h${prev} → h${level})`, measure: `h${level}` });
    return level;
  }, 0);

  // C1/C3 — transitions
  const transitionAll = [];
  const tooLong = [];
  document.querySelectorAll('body *').forEach(el => {
    const style = getComputedStyle(el);
    const durations = `${style.transitionDuration},${style.animationDuration}`.split(',').map(v => parseFloat(v) * (v.includes('ms') ? 1 : 1000));
    const transitionDurations = style.transitionDuration.split(',').map(v => parseFloat(v) * (v.includes('ms') ? 1 : 1000));
    if (style.transitionProperty.split(',').some(p => p.trim() === 'all') && transitionDurations.some(d => d > 0)) transitionAll.push(short(el));
    if (durations.some(d => d > 500) && style.animationIterationCount !== 'infinite') tooLong.push(short(el));
  });
  if (transitionAll.length) findings.push({ id: 'C1', severity: 'Recommended', where: [...new Set(transitionAll)].slice(0, 5).join('; '), issue: '`transition: all` in use; list the properties explicitly', measure: `${transitionAll.length} element(s)` });
  if (tooLong.length) findings.push({ id: 'C3', severity: 'Recommended', where: [...new Set(tooLong)].slice(0, 5).join('; '), issue: 'Transition/animation longer than 500ms', measure: `${tooLong.length} element(s)` });

  return { findings, unmeasured, docWidth, vw };
};

// Visible indicator and obscured-focus check on the focused element
const inspectFocus = filters => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const NOISE_CLASS = new RegExp(filters.noise);
  const UTILITY_CLASS = new RegExp(filters.utility);
  const short = node => {
    const parts = [];
    let current = node;
    for (let depth = 0; current && current !== document.body && depth < 3; depth += 1) {
      let part = current.tagName.toLowerCase();
      if (current.id) part += `#${current.id}`;
      const classes = [...current.classList].filter(c => !NOISE_CLASS.test(c) && !UTILITY_CLASS.test(c)).slice(0, 2);
      if (classes.length) part += `.${classes.join('.')}`;
      else if (current.dataset.slot) part += `[data-slot="${current.dataset.slot}"]`;
      parts.unshift(part);
      current = current.parentElement;
    }
    return parts.join(' > ');
  };
  // Difference between the focused and unfocused appearance: any visual change counts as an indicator
  const PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'backgroundColor', 'color', 'borderTopColor', 'borderBottomColor', 'textDecorationLine'];
  // The ring may be on the element, a child, the parent (:focus-within) or a sibling (MUI fieldset, Tailwind peer-focus)
  const siblings = el.parentElement ? [...el.parentElement.children].filter(node => node !== el).slice(0, 6) : [];
  const snapshot = () => [el, el.firstElementChild, el.parentElement, ...siblings].filter(Boolean).map(node => {
    const cs = getComputedStyle(node);
    return PROPS.map(p => cs[p]).join('|');
  }).join('#');
  const focused = snapshot();
  // Focus state set by JS (the redraw after blur may not happen in the same frame): React Aria/Headless UI/Chakra
  // data-focus*, MUI and antd classes
  const FOCUS_MARKERS = '[data-focus-visible], [data-focused], [data-focus], .Mui-focused, .Mui-focusVisible, [class*="ant-"][class*="-focused"]';
  let marker = !!el.querySelector('.MuiTouchRipple-ripplePulsate');
  for (let node = el, depth = 0; node && !marker && depth < 4; node = node.parentElement, depth += 1) marker = node.matches(FOCUS_MARKERS);
  el.blur();
  const unfocused = snapshot();
  el.focus({ focusVisible: true });
  const visible = marker || focused !== unfocused;
  // 2.4.11: only when an on-screen element is covered by a fixed/sticky layer
  let obscured = false;
  const inViewport = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
  if (inViewport && style.visibility !== 'hidden' && Number(style.opacity) > 0) {
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1);
    const hit = document.elementFromPoint(x, y);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
      let cover = hit;
      while (cover && !['fixed', 'sticky'].includes(getComputedStyle(cover).position)) cover = cover.parentElement;
      obscured = !!cover && !cover.contains(el);
    }
  }
  return { where: short(el), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), visible, obscured };
};

const runningAnimations = () =>
  document.getAnimations().filter(a => a.playState === 'running').map(a => {
    const target = a.effect?.target;
    return target ? `${target.tagName.toLowerCase()}${target.classList.length ? `.${[...target.classList].slice(0, 2).join('.')}` : ''}` : 'unknown';
  });

// ---------- main flow ----------
const main = async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.url) {
    console.log(HELP);
    process.exit(opts.help ? 0 : 2);
  }

  let axeSource = null;
  if (opts.axe) {
    try {
      axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    } catch {
      axeSource = null;
    }
  }

  let setup = null;
  if (opts.setup) {
    try {
      setup = (await import(pathToFileURL(path.resolve(opts.setup)).href)).default;
      if (typeof setup !== 'function') throw new Error('the default export is not a function');
    } catch (error) {
      console.error(`Couldn't load --setup: ${error.message}`);
      process.exit(2);
    }
  }

  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    console.error(`Couldn't measure: playwright-core is not installed. Run "npm install" in ${SKILL_DIR} (Node 20+).`);
    process.exit(2);
  }

  let browser;
  try {
    browser = await chromium.launch({ channel: opts.channel === 'chromium' ? undefined : opts.channel, headless: true });
  } catch (error) {
    console.error(`Couldn't measure: the browser didn't start (channel "${opts.channel}"): ${error.message.split('\n')[0]}`);
    console.error('Install Google Chrome, or run "npx playwright-core install chromium" and pass --channel chromium.');
    process.exit(2);
  }
  const all = [];
  const unmeasured = [];
  let fatal = null;

  const newPage = async (width, extra = {}) => {
    const context = await browser.newContext({ viewport: { width, height: opts.height }, ...extra });
    if (opts.cookies.length) {
      await context.addCookies(opts.cookies.map(pair => {
        const index = pair.indexOf('=');
        return { name: pair.slice(0, index), value: pair.slice(index + 1), url: opts.url };
      }));
    }
    const page = await context.newPage();
    if (setup) await setup({ context, page });
    await page.goto(opts.url, { waitUntil: 'networkidle', timeout: 120000 });
    if (opts.wait) await page.waitForSelector(opts.wait, { timeout: 60000 });
    await page.waitForTimeout(opts.delay);
    return { context, page };
  };

  try {
    for (const width of opts.widths) {
      const { context, page } = await newPage(width);
      const result = await page.evaluate(measurePage, CLASS_FILTERS);
      result.findings.forEach(f => all.push({ ...f, width }));
      result.unmeasured.forEach(u => unmeasured.push(`${width}px — ${u}`));

      // A3/A4 — walk focus with Tab
      const seen = new Set();
      for (let step = 0; step < opts.maxTab; step += 1) {
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(inspectFocus, CLASS_FILTERS);
        if (!focus) continue;
        const key = `${focus.where}|${focus.text}`;
        if (seen.has(key)) break;
        seen.add(key);
        if (!focus.visible) all.push({ id: 'A3', severity: 'Required', where: `${focus.where} "${focus.text}"`, issue: 'No visible focus indicator found (verify manually)', measure: 'focused and unfocused look identical', width });
        if (focus.obscured) all.push({ id: 'A4', severity: 'Required', where: `${focus.where} "${focus.text}"`, issue: 'The focused element is covered by another element', measure: 'elementFromPoint differs', width });
      }
      if (!seen.size) unmeasured.push(`${width}px — A3: no element received focus with Tab`);

      // axe-core (contrast is covered by our own measurement)
      if (axeSource && width === opts.widths[0]) {
        await page.addScriptTag({ content: axeSource });
        const violations = await page.evaluate(async () => {
          const res = await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
            rules: { 'color-contrast': { enabled: false } },
          });
          return res.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, target: v.nodes[0]?.target?.join(' ') }));
        });
        violations.forEach(v => all.push({ id: `AXE:${v.id}`, severity: v.impact === 'critical' || v.impact === 'serious' ? 'Required' : 'Recommended', where: v.target || '-', issue: v.help, measure: `${v.count} element(s) (${v.impact})`, width }));
      } else if (!axeSource && width === opts.widths[0]) {
        unmeasured.push('axe-core is not installed (npm install) or --no-axe was given');
      }
      await context.close();
    }

    // C2 — reduced motion
    const { context, page } = await newPage(opts.widths[0], { reducedMotion: 'reduce' });
    const running = await page.evaluate(runningAnimations);
    if (running.length) all.push({ id: 'C2', severity: 'Recommended', where: [...new Set(running)].slice(0, 5).join('; '), issue: 'Animation keeps running under prefers-reduced-motion: reduce', measure: `${running.length} animation(s)`, width: opts.widths[0] });
    await context.close();
  } catch (error) {
    fatal = error;
  } finally {
    await browser.close();
  }

  const report = buildReport(opts, all, unmeasured, fatal);
  console.log(report);
  if (opts.out) fs.writeFileSync(opts.out, report);
  if (fatal) process.exit(2);
  process.exit(all.some(f => f.severity === 'Required') ? 1 : 0);
};

const GATES = [
  ['B1', 'No horizontal overflow'],
  ['A1', 'Text contrast'],
  ['A3', 'Focus visible'],
  ['A4', 'Focus not obscured'],
  ['A5', 'Target size ≥ 24px'],
  ['A7', 'Name / label / alt'],
  ['A9', 'Heading structure'],
  ['C1', 'No `transition: all`'],
  ['C2', 'Reduced motion'],
  ['C3', 'Duration ≤ 500ms'],
  ['AXE', 'axe-core (WCAG 2.2 AA)'],
];

const escapeCell = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const buildReport = (opts, findings, unmeasured, fatal) => {
  const lines = [`# ui-gates report`, '', `- URL: ${opts.url}`, `- Widths: ${opts.widths.join(', ')}px`, `- Date: ${new Date().toISOString()}`, ''];
  if (fatal) {
    lines.push(`**Couldn't measure:** ${escapeCell(fatal.message.split('\n')[0])}`, '');
    return lines.join('\n');
  }
  lines.push('## Summary', '', '| Gate | Result | Findings |', '|---|---|---|');
  GATES.forEach(([id, name]) => {
    const count = findings.filter(f => (id === 'AXE' ? f.id.startsWith('AXE:') : f.id === id)).length;
    const skipped = (id === 'AXE' && unmeasured.some(u => u.includes('axe-core'))) || (id === 'A3' && unmeasured.some(u => u.includes('A3:')));
    lines.push(`| ${id} ${name} | ${skipped ? 'unmeasured' : count ? 'fail' : 'pass'} | ${count} |`);
  });
  lines.push('');
  if (findings.length) {
    lines.push('## Findings', '', '| ID | Severity | Width | Location | Issue | Measured |', '|---|---|---|---|---|---|');
    findings
      .sort((a, b) => (a.severity === b.severity ? a.id.localeCompare(b.id) : a.severity === 'Required' ? -1 : 1))
      .forEach(f => lines.push(`| ${f.id} | ${f.severity} | ${f.width}px | ${escapeCell(f.where)} | ${escapeCell(f.issue)} | ${escapeCell(f.measure)} |`));
    lines.push('');
  }
  if (unmeasured.length) {
    lines.push('## Not measured', '', ...unmeasured.map(u => `- ${u}`), '');
  }
  lines.push('_Contrast over images/gradients, the screen reader experience, loading shift and behavior with real data are outside this script; verify them manually and with screenshots._');
  return lines.join('\n');
};

main().catch(error => {
  console.error(error);
  process.exit(2);
});
