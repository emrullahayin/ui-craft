// Verifies rn-gates offline (no device): a saved accessibility-tree dump plus a
// generated screenshot. The bad screen must trip every measured gate; the good one none.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(dir, '..', 'skills', 'ui-craft', 'scripts', 'rn-gates.mjs');
const { decodePng, parseDump, contrastRatio } = await import(pathToFileURL(script).href);

let failed = 0;
const check = (cond, message) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${message}`);
  if (!cond) failed += 1;
};

/* Minimal PNG writer (RGB, filter 0) so fixtures stay text-only in the repo. */
const crc32 = buf => {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const encodePng = (w, h, paint) => {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b] = paint(x, y);
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

/* Screen: 400×800 px at 160 dpi (1 dp = 1 px). "Ink" is drawn as stripes inside text boxes. */
const W = 400;
const H = 800;
const inBox = (x, y, [x1, y1, x2, y2]) => x >= x1 && x < x2 && y >= y1 && y < y2;
const shot = texts => (x, y) => {
  for (const t of texts) {
    // horizontal strokes in the middle of the box, like glyphs
    if (inBox(x, y, t.box) && (y - t.box[1]) % 4 < 2 && x > t.box[0] + 4 && x < t.box[2] - 4) return t.ink;
  }
  return [255, 255, 255];
};
const node = (cls, box, attrs = {}, children = '') =>
  `<node class="${cls}" text="${attrs.text ?? ''}" content-desc="${attrs.desc ?? ''}" resource-id="" package="com.example" clickable="${attrs.clickable ?? false}" enabled="${attrs.enabled ?? true}" scrollable="${attrs.scrollable ?? false}" long-clickable="false" checkable="false" bounds="[${box[0]},${box[1]}][${box[2]},${box[3]}]"${children ? `>${children}</node>` : ' />'}`;
const dump = inner => `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">${node('android.widget.FrameLayout', [0, 0, W, H], {}, inner)}</hierarchy>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-gates-'));
const write = (name, xml, texts) => {
  fs.writeFileSync(path.join(tmp, `${name}.xml`), xml);
  fs.writeFileSync(path.join(tmp, `${name}.png`), encodePng(W, H, shot(texts)));
};
const run = name =>
  spawnSync(process.execPath, [script, '--dump', path.join(tmp, `${name}.xml`), '--png', path.join(tmp, `${name}.png`), '--density', '160'], { encoding: 'utf8' });

// Bad screen
const badTexts = [
  { box: [20, 100, 200, 124], ink: [190, 190, 190] }, // low contrast ~1.8:1
  { box: [0, 200, 180, 224], ink: [20, 20, 20] }, // touches the left edge
  { box: [20, 300, 160, 324], ink: [20, 20, 20] }, // overlaps the next one
  { box: [60, 310, 220, 334], ink: [20, 20, 20] },
];
write(
  'bad',
  dump(
    node('android.widget.TextView', badTexts[0].box, { text: 'Faint caption' }) +
      node('android.widget.TextView', badTexts[1].box, { text: 'Edge to edge' }) +
      node('android.widget.TextView', badTexts[2].box, { text: 'First line' }) +
      node('android.widget.TextView', badTexts[3].box, { text: 'Second line' }) +
      node('android.widget.Button', [20, 400, 40, 420], { clickable: true }) + // 20×20 dp, no name
      node('android.view.ViewGroup', [80, 400, 120, 440], { clickable: true, desc: 'Share' }) + // 40×40 dp
      node('android.view.ViewGroup', [20, 500, 380, 560], { clickable: true }, node('android.widget.Switch', [320, 510, 360, 550], { clickable: true })), // nameless row
  ),
  badTexts,
);

// Good screen: dark text with margins, 48 dp+ named controls, a Switch inside a labeled row
const goodTexts = [
  { box: [24, 100, 260, 124], ink: [30, 30, 30] },
  { box: [24, 140, 300, 164], ink: [80, 80, 80] }, // ~7:1
  { box: [40, 512, 220, 536], ink: [30, 30, 30] },
];
write(
  'good',
  dump(
    node('android.widget.TextView', goodTexts[0].box, { text: 'Title' }) +
      node('android.widget.TextView', goodTexts[1].box, { text: 'Supporting text' }) +
      node('android.widget.Button', [24, 400, 120, 448], { clickable: true, desc: 'Undo' }) +
      node('android.view.ViewGroup', [24, 500, 376, 560], { clickable: true }, node('android.widget.TextView', goodTexts[2].box, { text: 'Sound effects' }) + node('android.widget.Switch', [320, 510, 360, 550], { clickable: true })) +
      // identical boxes: intentional layering (an LCD digit over its unlit "8")
      node('android.widget.TextView', [24, 600, 64, 640], { text: '8' }) +
      node('android.widget.TextView', [24, 600, 64, 640], { text: '3' }) +
      // a row cut by the bottom edge of a scroller is only partly visible: not judged
      node('android.widget.ScrollView', [0, 740, W, 790], { scrollable: true }, node('android.view.ViewGroup', [24, 770, 376, 790], { clickable: true, desc: 'Row' })) +
      // disabled control: low contrast is allowed
      node('android.widget.Button', [24, 680, 200, 728], { clickable: true, enabled: false, text: 'Disabled' }),
  ),
  [...goodTexts, { box: [24, 600, 64, 640], ink: [30, 30, 30] }, { box: [24, 680, 200, 728], ink: [200, 200, 200] }],
);

// Unit checks
const png = encodePng(3, 2, (x, y) => [x * 100, y * 100, 7]);
const img = decodePng(png);
check(img.width === 3 && img.height === 2 && img.px[(1 * 3 + 2) * 3] === 200 && img.px[(1 * 3 + 2) * 3 + 1] === 100, 'decodePng reads pixels back');
const tree = parseDump(dump(node('android.view.ViewGroup', [0, 0, 10, 10], {}, node('android.widget.TextView', [1, 1, 5, 5], { text: 'a &amp; b' }))));
check(tree.length === 3 && tree[2].parent === 1 && tree[2].text === 'a & b', 'parseDump keeps nesting and unescapes text');
check(Math.abs(contrastRatio([0, 0, 0], [255, 255, 255]) - 21) < 0.01, 'contrastRatio black on white is 21:1');

const bad = run('bad');
check(bad.status === 1, `bad screen exits with 1 (got ${bad.status})`);
['A1', 'A5', 'A7', 'B1', 'B3'].forEach(id => check(new RegExp(`^\\| ${id} \\|`, 'm').test(bad.stdout), `bad screen: ${id} caught`));
check(/^\| A5 \| Required .*20×20 dp/m.test(bad.stdout), 'bad screen: 20 dp target is Required');
check(/^\| A5 \| Recommended .*40×40 dp/m.test(bad.stdout), 'bad screen: 40 dp target is Recommended');
check(!/Switch @320,510/.test(bad.stdout), 'bad screen: a Switch inside a row is judged with its row');

const good = run('good');
check(good.status === 0, `good screen exits with 0 (got ${good.status})`);
check(!/\| fail \|/.test(good.stdout), 'good screen: no failing gates');
check(/1 control\(s\) partly scrolled out/.test(good.stdout), 'good screen: a row cut by its scroller is listed as unmeasured, not failed');

const offline = spawnSync(process.execPath, [script, '--dump', path.join(tmp, 'good.xml')], { encoding: 'utf8' });
check(offline.status === 2 && /--density is required/.test(offline.stdout), 'offline without --density exits with 2');

fs.rmSync(tmp, { recursive: true, force: true });
if (failed) {
  console.log('\n--- bad screen ---\n' + bad.stdout + bad.stderr + '\n--- good screen ---\n' + good.stdout + good.stderr);
  process.exit(1);
}
