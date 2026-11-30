// Writes the provisional Lottie moments to assets/lottie/*.json, deterministically.
// Colours come from the light palette in src/design/tokens.ts (read as text: this script has no dependencies).
// Run from app/: node scripts/build-lottie.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = readFileSync(join(root, 'src/design/tokens.ts'), 'utf8');

const lightBlock = tokens.match(/\blight:\s*\{([\s\S]*?)\r?\n  \},/);
if (!lightBlock) throw new Error('build-lottie: light palette block not found in src/design/tokens.ts');
function hex(key) {
  const m = lightBlock[1].match(new RegExp(String.raw`^\s*${key}:\s*'(#[0-9A-Fa-f]{6})'`, 'm'));
  if (!m) throw new Error(`build-lottie: light.${key} hex not found in src/design/tokens.ts`);
  return m[1];
}
const rgba = (h) => [1, 3, 5].map((i) => Number((parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4))).concat(1);
const colors = { brand: rgba(hex('brand')), warm: rgba(hex('warm')), success: rgba(hex('success')) };

const FPS = 30;
const SIZE = 200;
const C = SIZE / 2;
const r2 = (n) => Number(n.toFixed(2));
const still = (k) => ({ a: 0, k });
const ease = { i: { x: [0.3], y: [1] }, o: { x: [0.3], y: [0] } };
const anim = (frames) => ({
  a: 1,
  k: frames.map(([t, s], i) => (i === frames.length - 1 ? { t, s } : { t, s, ...ease })),
});

function doc(name, op, layers) {
  return { v: '5.7.0', fr: FPS, ip: 0, op, w: SIZE, h: SIZE, nm: name, ddd: 0, assets: [], layers };
}
function layer(ind, name, op, ks, shapes) {
  return { ddd: 0, ind, ty: 4, nm: name, sr: 1, ks, ao: 0, shapes, ip: 0, op, st: 0, bm: 0 };
}
const baseKs = { o: still(100), r: still(0), p: still([C, C, 0]), a: still([0, 0, 0]), s: still([100, 100, 100]) };
const fill = (c) => ({ ty: 'fl', c: still(c), o: still(100), r: 1, nm: 'Fill' });
const group = (items, tr) => ({ ty: 'gr', nm: 'Group', it: [...items, tr] });
const identityTr = { ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100), sk: still(0), sa: still(0), nm: 'Transform' };

// Radial burst: 12 palette-coloured dots fly outwards and fade.
function burst() {
  const op = 40;
  const order = [colors.brand, colors.warm, colors.success];
  const layers = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i * 2 * Math.PI) / 12;
    const reach = i % 2 === 0 ? 78 : 56;
    const ks = {
      ...baseKs,
      o: anim([[0, [100]], [24, [100]], [op, [0]]]),
      p: anim([[0, [C, C, 0]], [28, [r2(C + reach * Math.cos(angle)), r2(C + reach * Math.sin(angle)), 0]]]),
      s: anim([[0, [0, 0, 100]], [10, [100, 100, 100]], [op, [60, 60, 100]]]),
    };
    const dot = { ty: 'el', d: 1, p: still([0, 0]), s: still([i % 2 === 0 ? 14 : 10, i % 2 === 0 ? 14 : 10]), nm: 'Dot' };
    layers.push(layer(i + 1, `dot-${i}`, op, ks, [group([dot, fill(order[i % 3])], identityTr)]));
  }
  return doc('burst', op, layers);
}

// Week complete: a ring of 7 segments (one per day of the week) fills in turn.
function week() {
  const op = 45;
  const layers = [];
  for (let i = 0; i < 7; i++) {
    const t0 = i * 4;
    const ks = { ...baseKs, r: still(r2((i * 360) / 7)) };
    const bar = { ty: 'rc', d: 1, p: still([0, -60]), s: still([14, 32]), r: still(7), nm: 'Segment' };
    const tr = {
      ...identityTr,
      p: still([0, -60]),
      a: still([0, -60]),
      s: anim([[t0, [0, 0]], [t0 + 8, [100, 100]]]),
    };
    layers.push(layer(i + 1, `segment-${i}`, op, ks, [group([bar, fill(i === 6 ? colors.warm : colors.success)], tr)]));
  }
  return doc('week-complete', op, layers);
}

const outDir = join(root, 'assets/lottie');
mkdirSync(outDir, { recursive: true });
for (const [file, data] of [['burst.json', burst()], ['week-complete.json', week()]]) {
  writeFileSync(join(outDir, file), JSON.stringify(data) + '\n');
}
