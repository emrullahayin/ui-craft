#!/usr/bin/env node
// rn-gates: measures the measurable UI gates on the screen currently shown on an Android
// device or emulator (React Native / Expo or any native app) and produces a Markdown report.
// Reads the accessibility tree (`uiautomator dump`) and a screenshot over adb; never taps or types.
// Offline mode (`--dump file.xml [--png file.png]`) measures saved files without a device.
// No dependencies: Node 20+ and, for live runs, `adb` on PATH.
// Exit: 0 no Required findings · 1 at least one Required finding · 2 couldn't measure.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HELP = `Usage: node scripts/rn-gates.mjs [options]
Live (adb): measures whatever screen is open on the device right now.
  --serial <id>          adb device serial (when more than one is connected)
  --font-scales 1,1.3,2  also measure at these system font scales (restored afterwards);
                         the app may re-create its screen, so check the saved screenshots
  --delay 1500           wait after changing the font scale (ms)
  --shots <dir>          save a screenshot per configuration
Offline:
  --dump <file.xml>      a saved \`uiautomator dump\`
  --png <file.png>       the matching screenshot (enables the contrast estimate)
  --density 420          screen density in dpi (live runs read it from the device)
Common:
  --min-target 48        target size in dp below which a control is Recommended (24 dp = Required)
  --no-contrast          skip the contrast estimate
  --out report.md        also write the report to a file`;

export const parseArgs = argv => {
  const opts = {
    serial: null,
    fontScales: null,
    delay: 1500,
    shots: null,
    dump: null,
    png: null,
    density: null,
    minTarget: 48,
    contrast: true,
    out: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === '--serial') opts.serial = next();
    else if (arg === '--font-scales') opts.fontScales = next().split(',').map(Number).filter(n => n > 0);
    else if (arg === '--delay') opts.delay = Number(next());
    else if (arg === '--shots') opts.shots = next();
    else if (arg === '--dump') opts.dump = next();
    else if (arg === '--png') opts.png = next();
    else if (arg === '--density') opts.density = Number(next());
    else if (arg === '--min-target') opts.minTarget = Number(next());
    else if (arg === '--no-contrast') opts.contrast = false;
    else if (arg === '--out') opts.out = next();
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
};

/* ───────────── uiautomator XML ───────────── */

const unescapeXml = s =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** Flat list of nodes with parent links, in document order. */
export const parseDump = xml => {
  const nodes = [];
  const stack = [];
  const tag = /<node\b([^>]*?)(\/?)>|<\/node>/g;
  let m;
  while ((m = tag.exec(xml))) {
    if (m[0] === '</node>') {
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = unescapeXml(a[2]);
    const b = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(attrs.bounds || '');
    const node = {
      id: nodes.length,
      parent: stack.length ? stack[stack.length - 1].id : null,
      cls: attrs.class || '',
      text: attrs.text || '',
      desc: attrs['content-desc'] || '',
      resourceId: attrs['resource-id'] || '',
      pkg: attrs.package || '',
      clickable: attrs.clickable === 'true' || attrs['long-clickable'] === 'true' || attrs.checkable === 'true',
      enabled: attrs.enabled !== 'false',
      scrollable: attrs.scrollable === 'true',
      bounds: b ? { x1: +b[1], y1: +b[2], x2: +b[3], y2: +b[4] } : { x1: 0, y1: 0, x2: 0, y2: 0 },
    };
    nodes.push(node);
    if (m[2] !== '/') stack.push(node);
  }
  return nodes;
};

const width = n => n.bounds.x2 - n.bounds.x1;
const height = n => n.bounds.y2 - n.bounds.y1;
const area = n => Math.max(0, width(n)) * Math.max(0, height(n));

const ancestors = (nodes, n) => {
  const out = [];
  for (let p = n.parent; p !== null; p = nodes[p].parent) out.push(nodes[p]);
  return out;
};
const descendants = (nodes, n) => {
  const set = new Set([n.id]);
  return nodes.filter(x => x.id > n.id && x.parent !== null && set.has(x.parent) && set.add(x.id));
};

/** What TalkBack would read for a control: its own label or the text inside it. */
const accessibleName = (nodes, n) =>
  (n.desc || n.text || descendants(nodes, n).map(d => d.desc || d.text).find(Boolean) || '').trim();

const describe = (nodes, n) => {
  const name = accessibleName(nodes, n);
  const id = n.resourceId ? n.resourceId.replace(/^.*:id\//, '#') : '';
  const cls = n.cls.replace(/^android\.(widget|view)\./, '');
  const where = `${cls}${id} @${n.bounds.x1},${n.bounds.y1}`;
  return name ? `${where} "${name.slice(0, 40)}"` : where;
};

/* ───────────── PNG (8-bit RGB/RGBA, as written by screencap) ───────────── */

export const decodePng = buf => {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let w = 0;
  let h = 0;
  let colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error('unsupported PNG (needs 8-bit, non-interlaced)');
      colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!bpp) throw new Error(`unsupported PNG color type ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const px = Buffer.alloc(w * h * 3);
  const prev = Buffer.alloc(stride);
  const cur = Buffer.alloc(stride);
  for (let y = 0; y < h; y += 1) {
    const filter = raw[y * (stride + 1)];
    raw.copy(cur, 0, y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = cur[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 0xff;
    }
    for (let x = 0; x < w; x += 1) {
      px[(y * w + x) * 3] = cur[x * bpp];
      px[(y * w + x) * 3 + 1] = cur[x * bpp + 1];
      px[(y * w + x) * 3 + 2] = cur[x * bpp + 2];
    }
    cur.copy(prev);
  }
  return { width: w, height: h, px };
};

const luminance = ([r, g, b]) => {
  const ch = v => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
export const contrastRatio = (c1, c2) => {
  const [l1, l2] = [luminance(c1), luminance(c2)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
};

/**
 * Text contrast estimated from pixels: the dominant color in the text's box is the
 * background; the most contrasting color that still covers ≥ 0.3% of the box is the text.
 * Returns null when the background isn't solid (image, gradient) or there is no ink.
 */
export const estimateContrast = (img, box) => {
  const x1 = Math.max(0, box.x1);
  const y1 = Math.max(0, box.y1);
  const x2 = Math.min(img.width, box.x2);
  const y2 = Math.min(img.height, box.y2);
  if (x2 - x1 < 4 || y2 - y1 < 4) return null;
  const bins = new Map();
  let total = 0;
  for (let y = y1; y < y2; y += 1) {
    for (let x = x1; x < x2; x += 1) {
      const i = (y * img.width + x) * 3;
      const key = ((img.px[i] >> 3) << 10) | ((img.px[i + 1] >> 3) << 5) | (img.px[i + 2] >> 3);
      const bin = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      bin.n += 1;
      bin.r += img.px[i];
      bin.g += img.px[i + 1];
      bin.b += img.px[i + 2];
      bins.set(key, bin);
      total += 1;
    }
  }
  const colors = [...bins.values()]
    .map(b => ({ n: b.n, rgb: [b.r / b.n, b.g / b.n, b.b / b.n] }))
    .sort((a, b) => b.n - a.n);
  const bg = colors[0];
  if (bg.n / total < 0.35) return null; // no solid background
  // Text can be a small part of a wide box (a centered title in a full-width row), so the
  // threshold is low; the most contrasting of these is the ink, not faint decoration.
  const ink = colors.filter(c => c !== bg && c.n >= Math.max(12, total * 0.003));
  if (!ink.length) return null;
  const fg = ink.reduce((best, c) => (contrastRatio(c.rgb, bg.rgb) > contrastRatio(best.rgb, bg.rgb) ? c : best));
  return { ratio: contrastRatio(fg.rgb, bg.rgb), fg: fg.rgb, bg: bg.rgb };
};

const hex = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/* ───────────── Gates ───────────── */

/**
 * @param nodes   parseDump() result
 * @param density screen dpi (px per dp = density / 160)
 * @param img     decodePng() result or null
 */
export const measure = (nodes, { density, img = null, minTarget = 48, contrast = true }) => {
  const findings = [];
  const unmeasured = [];
  const dp = px => Math.round((px * 160) / density);
  const screen = nodes[0]?.bounds ?? { x1: 0, y1: 0, x2: 0, y2: 0 };
  const visible = n => width(n) > 0 && height(n) > 0;
  const insideClickable = n => ancestors(nodes, n).some(a => a.clickable);
  const insideHorizontalScroll = n =>
    ancestors(nodes, n).some(a => /HorizontalScrollView|ViewPager/.test(a.cls) || (a.scrollable && width(a) < screen.x2 && height(a) < width(a)));

  // Top-level controls: clickable and not part of a bigger clickable (a Switch inside a labeled row).
  const controls = nodes.filter(n => n.clickable && visible(n) && !insideClickable(n));

  // A control cut by the edge of a scroll container is only partly on screen; its
  // visible box says nothing about its real size, so it isn't judged.
  const near = (p, q) => Math.abs(p - q) <= 2;
  const scrolledOut = n =>
    ancestors(nodes, n).some(a => {
      if (!a.scrollable && !/ScrollView|RecyclerView|ListView/.test(a.cls)) return false;
      return /HorizontalScrollView|ViewPager/.test(a.cls)
        ? near(n.bounds.x1, a.bounds.x1) || near(n.bounds.x2, a.bounds.x2)
        : near(n.bounds.y1, a.bounds.y1) || near(n.bounds.y2, a.bounds.y2);
    });

  // A5 — target size
  let partial = 0;
  for (const n of controls) {
    if (scrolledOut(n)) {
      partial += 1;
      continue;
    }
    const w = dp(width(n));
    const h = dp(height(n));
    const min = Math.min(w, h);
    if (min < 24) findings.push({ id: 'A5', severity: 'Required', where: describe(nodes, n), issue: 'Touch target smaller than 24 dp', measure: `${w}×${h} dp` });
    else if (min < minTarget) findings.push({ id: 'A5', severity: 'Recommended', where: describe(nodes, n), issue: `Touch target smaller than ${minTarget} dp (Android 48 dp, iOS 44 pt); hitSlop isn't visible to this script`, measure: `${w}×${h} dp` });
  }

  if (partial) unmeasured.push(`A5: ${partial} control(s) partly scrolled out of view; scroll them into view to measure`);

  // A7 — accessible name
  for (const n of controls) {
    if (!accessibleName(nodes, n)) findings.push({ id: 'A7', severity: 'Required', where: describe(nodes, n), issue: 'Control has no accessible name (accessibilityLabel or text)', measure: 'empty name' });
  }

  const texts = nodes.filter(n => n.text.trim() && visible(n));

  // B1 — text cut off at the screen edge (bounds are clipped to the screen, so touching the edge is the signal)
  for (const n of texts) {
    if (insideHorizontalScroll(n)) continue;
    if (n.bounds.x1 <= screen.x1 || n.bounds.x2 >= screen.x2) {
      findings.push({ id: 'B1', severity: 'Required', where: describe(nodes, n), issue: 'Text touches the screen edge; likely cut off or missing its padding', measure: `x ${n.bounds.x1}–${n.bounds.x2} of ${screen.x2}px` });
    }
  }

  // B3 — overlapping text (identical boxes are treated as intentional layering, e.g. an LCD's unlit digits)
  const overlapPairs = new Set();
  for (let i = 0; i < texts.length; i += 1) {
    for (let j = i + 1; j < texts.length; j += 1) {
      const a = texts[i];
      const b = texts[j];
      const same = ['x1', 'y1', 'x2', 'y2'].every(k => Math.abs(a.bounds[k] - b.bounds[k]) <= 2);
      if (same) continue;
      const ix = Math.min(a.bounds.x2, b.bounds.x2) - Math.max(a.bounds.x1, b.bounds.x1);
      const iy = Math.min(a.bounds.y2, b.bounds.y2) - Math.max(a.bounds.y1, b.bounds.y1);
      if (ix <= 0 || iy <= 0) continue;
      const share = (ix * iy) / Math.min(area(a), area(b));
      if (share < 0.2) continue;
      const key = `${a.id}-${b.id}`;
      if (overlapPairs.has(key)) continue;
      overlapPairs.add(key);
      findings.push({ id: 'B3', severity: 'Required', where: `${describe(nodes, a)} ↔ "${b.text.slice(0, 30)}"`, issue: 'Two texts overlap', measure: `${Math.round(share * 100)}% of the smaller box` });
    }
  }

  // A1 — contrast estimate from pixels
  if (!contrast) unmeasured.push('A1: contrast estimate turned off (--no-contrast)');
  else if (!img) unmeasured.push('A1: no screenshot (offline mode without --png); check contrast manually');
  else {
    let skipped = 0;
    for (const n of texts) {
      if (!n.enabled || ancestors(nodes, n).some(a => !a.enabled)) continue; // disabled text is exempt (WCAG 1.4.3)
      const est = estimateContrast(img, n.bounds);
      if (!est) {
        skipped += 1;
        continue;
      }
      const tall = dp(height(n)) >= 28; // possibly large text (3:1); font size isn't in the tree
      if (est.ratio < 3 || (est.ratio < 4.5 && !tall)) {
        findings.push({ id: 'A1', severity: 'Required', where: describe(nodes, n), issue: 'Low text contrast (estimated from pixels)', measure: `~${est.ratio.toFixed(1)}:1 (${hex(est.fg)} on ${hex(est.bg)})` });
      } else if (est.ratio < 4.5) {
        findings.push({ id: 'A1', severity: 'Recommended', where: describe(nodes, n), issue: 'Below 4.5:1; passes only if this is large text (≥ 24 dp, or ≥ 18.7 dp bold)', measure: `~${est.ratio.toFixed(1)}:1 (${hex(est.fg)} on ${hex(est.bg)})` });
      }
    }
    if (skipped) unmeasured.push(`A1: the background of ${skipped} text element(s) isn't a solid color (image/gradient/too small); check manually`);
  }
  return { findings, unmeasured, pkg: nodes.find(n => n.pkg)?.pkg || '' };
};

/* ───────────── adb ───────────── */

const adb = (opts, args, encoding = 'utf8') =>
  execFileSync('adb', [...(opts.serial ? ['-s', opts.serial] : []), ...args], {
    encoding: encoding === 'buffer' ? undefined : encoding,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const sleep = ms => new Promise(r => setTimeout(r, ms));

const readDevice = opts => {
  adb(opts, ['shell', 'uiautomator', 'dump', '/sdcard/rn-gates.xml']);
  const xml = adb(opts, ['exec-out', 'cat', '/sdcard/rn-gates.xml']);
  const png = opts.contrast || opts.shots ? adb(opts, ['exec-out', 'screencap', '-p'], 'buffer') : null;
  return { xml, png };
};

const deviceDensity = opts => {
  const out = adb(opts, ['shell', 'wm', 'density']);
  const override = /Override density:\s*(\d+)/.exec(out);
  const physical = /Physical density:\s*(\d+)/.exec(out);
  return Number((override || physical)?.[1]) || 420;
};

/* ───────────── Report ───────────── */

const GATES = [
  ['A1', 'Text contrast (estimate)'],
  ['A5', 'Target size'],
  ['A7', 'Accessible name'],
  ['B1', 'Text cut off at screen edge'],
  ['B3', 'No overlapping text'],
];

const escapeCell = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export const buildReport = ({ source, pkg, density, configs, findings, unmeasured, fatal }) => {
  const lines = ['# rn-gates report', '', `- Source: ${source}`];
  if (pkg) lines.push(`- App: ${pkg}`);
  if (density) lines.push(`- Density: ${density} dpi (1 dp = ${(density / 160).toFixed(2)} px)`);
  lines.push(`- Configurations: ${configs.join(', ')}`, `- Date: ${new Date().toISOString()}`, '');
  if (fatal) {
    lines.push(`**Couldn't measure:** ${escapeCell(fatal.message.split('\n')[0])}`, '');
    return lines.join('\n');
  }
  lines.push('## Summary', '', '| Gate | Result | Findings |', '|---|---|---|');
  GATES.forEach(([id, name]) => {
    const count = findings.filter(f => f.id === id).length;
    // Notes about a few elements (a non-solid background, a control scrolled half out) don't
    // make the whole gate unmeasured; a note about the gate itself (no screenshot) does.
    const skipped = unmeasured.some(u => u.startsWith(`${id}:`) && !/isn't a solid|partly scrolled/.test(u));
    lines.push(`| ${id} ${name} | ${skipped ? 'unmeasured' : count ? 'fail' : 'pass'} | ${count} |`);
  });
  lines.push('');
  if (findings.length) {
    lines.push('## Findings', '', '| ID | Severity | Config | Location | Issue | Measured |', '|---|---|---|---|---|---|');
    findings
      .sort((a, b) => (a.severity === b.severity ? a.id.localeCompare(b.id) : a.severity === 'Required' ? -1 : 1))
      .forEach(f => lines.push(`| ${f.id} | ${f.severity} | ${f.config} | ${escapeCell(f.where)} | ${escapeCell(f.issue)} | ${escapeCell(f.measure)} |`));
    lines.push('');
  }
  const notes = [
    ...unmeasured,
    'A3/A6 focus and keyboard: touch-first; check with a hardware keyboard or switch access if the app supports them',
    'B2/B4 loading shift and equal heights, C1–C3 motion and reduced motion: check by eye and with screenshots',
    'RTL and screen reader order: switch the app language and run TalkBack/VoiceOver',
  ];
  lines.push('## Not measured', '', ...notes.map(u => `- ${u}`), '');
  lines.push('_Bounds come from the accessibility tree; touch areas widened with hitSlop, the full field of a text input (it can report a shorter box), text truncated with an ellipsis and the actual font size are not visible to this script._');
  return lines.join('\n');
};

/* ───────────── Main ───────────── */

const main = async () => {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${HELP}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(HELP);
    process.exit(0);
  }

  const findings = [];
  const unmeasured = [];
  const configs = [];
  let pkg = '';
  let density = opts.density;
  let fatal = null;
  let source = '';

  const run = (config, xml, pngBuf) => {
    let img = null;
    if (pngBuf && opts.contrast) {
      try {
        img = decodePng(pngBuf);
      } catch (error) {
        unmeasured.push(`A1 (${config}): screenshot couldn't be read (${error.message})`);
      }
    }
    const nodes = parseDump(xml);
    if (!nodes.length) throw new Error('the dump has no nodes (is a screen open and unlocked?)');
    const res = measure(nodes, { density, img, minTarget: opts.minTarget, contrast: opts.contrast });
    pkg = pkg || res.pkg;
    configs.push(config);
    res.findings.forEach(f => findings.push({ ...f, config }));
    res.unmeasured.forEach(u => unmeasured.push(u.replace(/^(\w+):/, `$1: (${config})`)));
  };

  if (opts.dump) {
    source = path.basename(opts.dump);
    try {
      if (!density) throw new Error('--density is required in offline mode (e.g. --density 420)');
      const xml = fs.readFileSync(opts.dump, 'utf8');
      const png = opts.png ? fs.readFileSync(opts.png) : null;
      run('as dumped', xml, png);
    } catch (error) {
      fatal = error;
    }
  } else {
    source = 'adb (current screen)';
    let originalScale = null;
    try {
      try {
        adb(opts, ['get-state']);
      } catch {
        throw new Error('adb found no device; start an emulator or connect a device (and pass --serial when there are several)');
      }
      density = density || deviceDensity(opts);
      const scales = opts.fontScales?.length ? opts.fontScales : [null];
      if (opts.fontScales?.length) originalScale = adb(opts, ['shell', 'settings', 'get', 'system', 'font_scale']).trim();
      if (opts.shots) fs.mkdirSync(opts.shots, { recursive: true });
      for (const scale of scales) {
        if (scale !== null) {
          adb(opts, ['shell', 'settings', 'put', 'system', 'font_scale', String(scale)]);
          await sleep(opts.delay);
        }
        const config = scale === null ? 'current' : `font ×${scale}`;
        const { xml, png } = readDevice(opts);
        if (opts.shots && png) fs.writeFileSync(path.join(opts.shots, `${config.replace(/[^\w.]+/g, '-')}.png`), png);
        run(config, xml, png);
      }
    } catch (error) {
      fatal = error;
    } finally {
      if (originalScale !== null) {
        try {
          adb(opts, ['shell', 'settings', 'put', 'system', 'font_scale', originalScale === 'null' ? '1.0' : originalScale]);
        } catch {
          // device gone; nothing to restore
        }
      }
    }
  }

  const report = buildReport({ source, pkg, density, configs, findings, unmeasured, fatal });
  console.log(report);
  if (opts.out) fs.writeFileSync(opts.out, report);
  if (fatal) process.exit(2);
  process.exit(findings.some(f => f.severity === 'Required') ? 1 : 0);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error);
    process.exit(2);
  });
}
