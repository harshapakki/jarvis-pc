// The theme colour (jarvis/theme.js): one hue for what Jarvis draws and for the panel. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = (f) => fs.readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8');
class Ctx { set fillStyle(v) { this.f = v; } get fillStyle() { return this.f; } set strokeStyle(v) { this.s = v; } get strokeStyle() { return this.s; } set shadowColor(v) { this.w = v; } get shadowColor() { return this.w; } }
const rule = (text) => {
  const all = text.split(';').filter((d) => d.trim()).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);
  return { style: { get cssText() { return all.map(([k, v]) => `${k}: ${v};`).join(' '); }, set cssText(v) { assert.fail('a whole rule is never written again (it loses font shorthands)'); }, setProperty(k, v) { all.find(([n]) => n === k)[1] = v; } } };
};
const ink = rule('color: rgb(120, 255, 226); background: radial-gradient(rgba(120, 255, 226, 0.1), transparent), var(--bg);'), warn = rule('color: rgb(255, 180, 168);');
const inner = rule('--accent: #78ffe2; --danger: #ffb4a8;');
const store = new Map(), fired = [];
const w = { CanvasRenderingContext2D: Ctx, URLSearchParams, location: { search: '' }, Event: class { constructor(t) { this.type = t; } }, dispatchEvent: (e) => fired.push(e.type), addEventListener() {},
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  document: { styleSheets: [{ cssRules: [ink, warn, { cssRules: [inner] }] }], documentElement: { dataset: {} } } };
w.window = w;
vm.runInContext(src('jarvis/theme.js'), vm.createContext(w));
const T = w.Jarvis.theme, plain = (x) => JSON.parse(JSON.stringify(x));

// Teal: nothing is touched, not even the canvas.
const setter = Object.getOwnPropertyDescriptor(Ctx.prototype, 'fillStyle').set, before = ink.style.cssText;
T.set('teal');
assert.equal(Object.getOwnPropertyDescriptor(Ctx.prototype, 'fillStyle').set, setter);
assert.equal(T.map('#78ffe2'), '#78ffe2');

const LED = [[4, 16, 18], [14, 92, 96], [40, 196, 184], [120, 255, 226], [230, 255, 250]];
const pal = T.track(LED), top = pal[3];
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const accents = new Set();
for (const [id] of T.list) {
  T.set(id);
  const c = (h) => T.rgb(hex(h));
  accents.add(T.accent(id));
  // Everything stays readable: text and quiet text on the background, dark ink on an accent button.
  for (const bg of ['#051214', '#071a1c']) {
    for (const [fg, min] of [['#e8fffa', 7], ['#b4d8d1', 7], ['#8ab8b0', 4.5], ['#78ffe2', 4.5]]) assert.ok(contrast(c(fg), c(bg)) >= min, `${id}: ${fg} on ${bg} is ${contrast(c(fg), c(bg)).toFixed(1)}`);
  }
  assert.ok(contrast(c('#032722'), c('#78ffe2')) >= 4.5, `${id}: button text`);
  // The LED levels still go from dark to bright, or the globe loses its shape.
  for (let i = 1; i < 5; i++) assert.ok(lum(pal[i]) > lum(pal[i - 1]), `${id}: level ${i}`);
  // A colour that was already turned isn't turned again on its way to the canvas.
  for (const h of ['#78ffe2', '#28c4b8', '#0e5c60', '#051214', '#e6fffa', '#7ff3ff', '#e9fbff', '#8ab8b0', '#2fbf93']) assert.deepEqual(plain(T.rgb(T.rgb(hex(h)))), plain(T.rgb(hex(h))), `${id}: ${h} twice`);
  // Warnings, the other pen tones and plain colours stay what they are.
  for (const keep of ['#ffb4a8', '#ff8a7a', '#ffcf5c', '#b9a4ff', '#7cc8ff', '#b6f36b', '#ff6b6b', '#ffffff', '#000', 'rgba(0,0,0,0.35)', 'transparent']) assert.equal(T.map(keep), keep, `${id}: ${keep}`);
}
assert.equal(accents.size, T.list.length, 'every theme has a colour of its own');

T.set('violet');
assert.equal(pal[3], top, 'the palette is changed in place: drawing code holds on to its colours');
assert.notDeepEqual(plain(pal[3]), LED[3]); assert.deepEqual(LED[3], [120, 255, 226], "and it's a copy");
const x = new Ctx(); x.fillStyle = '#78ffe2'; x.shadowColor = 'rgba(120,255,226,0.75)';
assert.match(x.fillStyle, /^#[0-9a-f]{6}$/); assert.notEqual(x.fillStyle, '#78ffe2'); assert.match(x.shadowColor, /, 0\.75\)$/);
assert.ok(!/120, 255, 226/.test(ink.style.cssText) && /var\(--bg\)/.test(ink.style.cssText));
assert.ok(/#ffb4a8/.test(inner.style.cssText) && !/#78ffe2/.test(inner.style.cssText), 'rules inside @media too');
assert.equal(warn.style.cssText, 'color: rgb(255, 180, 168);');
assert.equal(store.get('jarvis-theme'), 'violet');
assert.ok(fired.includes('jarvis-theme'));
// Back to teal: exactly as it was. A theme that doesn't exist is teal.
T.set('nonsense');
assert.equal(T.id, 'teal'); assert.equal(ink.style.cssText, before); assert.deepEqual(plain(pal), LED);
x.fillStyle = '#78ffe2'; assert.equal(x.fillStyle, '#78ffe2');

// The sidecar offers the same themes, and every page loads the file before what draws.
const side = src('tauri/sidecar/sidekick.mjs');
const offered = plain(vm.runInNewContext(side.match(/const THEMES = (\[\[.*?\]\]\]?);/)[1]));
assert.deepEqual(offered.map(([id, name]) => [id, name]), plain(T.list));
for (const [id, , rgb] of offered) assert.deepEqual(rgb, plain(T.rgb([120, 255, 226], id)), `${id}: the Mac helper gets the same accent`);
for (const page of ['desktop.html', 'panel/index.html', 'onboarding/index.html']) { const p = src(page), at = p.indexOf('jarvis/theme.js'); assert.ok(at > p.indexOf('jarvis/core.js') && at < p.indexOf('jarvis/10-dither.js'), page); }
console.log('theme tests: passed');
