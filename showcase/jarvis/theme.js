// The theme: one colour for everything Jarvis draws (its body, bubbles, cards, pen marks) and for the panel.
// All of it is written in the teal family, so a theme is a turn of the hue: this file takes a teal-family colour to
// the picked one, and leaves the rest alone (black, white, the amber and coral of warnings, pictures). It does so where
// colours land: palettes it's asked to track (10-dither.js), canvas fills and strokes, and the page's stylesheets, so
// new teal drawn anywhere follows too. Teal, the default, changes nothing at all. Loaded after core.js.
(() => {
  const R = (window.Jarvis ??= {});
  const HOME = 167; // the hue of the accent, #78ffe2
  // id → [name, hue, how much of the saturation stays]. The ids are the sidecar's THEMES too (sidekick.mjs).
  const THEMES = {
    teal: ['Teal', HOME, 1], blue: ['Blue', 212, 1], violet: ['Violet', 262, 1], pink: ['Pink', 322, 1], red: ['Red', 2, 1],
    orange: ['Orange', 26, 1], gold: ['Gold', 47, 1], green: ['Green', 122, 0.85], white: ['White', 220, 0.08],
  };
  const FROM = 150, TO = 193; // the hues that count as teal (sky, lime and green pen tones are outside)
  let id = 'teal';

  const toHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
    if (!d) return [0, 0, l];
    const h = hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
  };
  const toRgb = (h, s, l) => {
    const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

  // [r, g, b] in the theme, or the same array when it isn't teal.
  function rgb(c, theme = id) {
    const t = THEMES[theme];
    if (!t || theme === 'teal') return c;
    const [h, s, l] = toHsl(c[0], c[1], c[2]);
    if (s < 0.05 || h < FROM || h > TO) return c;
    const hue = (h - HOME + t[1] + 360) % 360, sat = Math.min(1, s * t[2]);
    const plain = toRgb(hue, sat, l), had = lum(c);
    // Blue and red are darker than teal at the same lightness. Quiet colours (text, lines) get their brightness back,
    // so they read as well as before; vivid ones keep more of their colour instead.
    const want = had * (1 - s * s) + lum(plain) * s * s;
    let lo = 0, hi = 1, out = plain;
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; out = toRgb(hue, sat, mid); if (lum(out) < want) lo = mid; else hi = mid; }
    return out;
  }

  // Any CSS text: every teal colour in it, in the theme.
  const COLOUR = /#[0-9a-f]{6}(?![0-9a-z_-])|#[0-9a-f]{3}(?![0-9a-z_-])|\brgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+%?\s*)?\)/gi;
  function one(s) {
    const hex = s[0] === '#', n = hex ? null : s.match(/[\d.]+%?/g);
    const c = !hex ? n.slice(0, 3).map(Number) : s.length === 4 ? [1, 2, 3].map((i) => parseInt(s[i] + s[i], 16)) : [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    const to = rgb(c);
    if (to === c) return s;
    return n?.[3] != null ? `rgba(${to.join(', ')}, ${n[3]})` : hex ? `#${to.map((v) => v.toString(16).padStart(2, '0')).join('')}` : `rgb(${to.join(', ')})`;
  }
  const css = (s) => (id === 'teal' ? s : s.replace(COLOUR, one));
  const seen = new Map(); // canvases set the same few colours over and over
  function map(v) {
    if (id === 'teal' || typeof v !== 'string') return v;
    let to = seen.get(v);
    if (to === undefined) { if (seen.size > 2000) seen.clear(); seen.set(v, to = css(v)); }
    return to;
  }

  // Canvas: put in place with the first theme that isn't teal.
  let wrapped = false;
  function wrapCanvas() {
    const P = window.CanvasRenderingContext2D?.prototype;
    if (wrapped || !P) return;
    wrapped = true;
    for (const k of ['fillStyle', 'strokeStyle', 'shadowColor']) {
      const d = Object.getOwnPropertyDescriptor(P, k);
      if (d?.set && d.configurable) Object.defineProperty(P, k, { ...d, set(v) { d.set.call(this, map(v)); } });
    }
  }

  // Stylesheets: the rules with teal in them, and the declarations that have it, as they were to begin with. Only those
  // are written: setting a rule's whole text again loses shorthands like `font: 12px var(--mono)` beside a font-stretch.
  const rules = new Map(), sheets = new WeakMap();
  const DECL = /([\w-]+)\s*:\s*((?:[^;()"']|"[^"]*"|'[^']*'|\((?:[^()"']|"[^"]*"|'[^']*'|\((?:[^()]|\([^()]*\))*\))*\))+)/g;
  const teals = (text) => [...text.matchAll(DECL)].filter((d) => d[2].match(COLOUR)).map((d) => ({ name: d[1], was: d[2].replace(/\s*!important\s*$/, '').trim(), how: /!important\s*$/.test(d[2]) ? 'important' : '' }));
  function collect(list) {
    for (const r of list ?? []) {
      if (r.style && !rules.has(r)) { const was = teals(r.style.cssText); if (was.length) rules.set(r, was); }
      if (r.cssRules) collect(r.cssRules);
    }
  }
  function paint() {
    for (const s of document.styleSheets ?? []) {
      try { const n = s.cssRules.length; if (sheets.get(s) !== n) { collect(s.cssRules); sheets.set(s, n); } } catch { /* another site's: not ours to read */ }
    }
    for (const [r, list] of rules) for (const d of list) r.style.setProperty(d.name, css(d.was), d.how);
  }

  const tracked = []; // { pal, was }: palettes that are changed in place, as drawing code holds on to their colours
  const recolour = (q) => q.was.forEach((c, i) => rgb(c).forEach((v, k) => { q.pal[i][k] = v; }));

  R.theme = {
    list: Object.entries(THEMES).map(([k, [name]]) => [k, name]),
    get id() { return id; },
    rgb, map,
    /** The accent of a theme, for its swatch. */
    accent: (theme) => `rgb(${rgb([120, 255, 226], theme).join(', ')})`,
    /** A palette's own copy, kept in the theme from now on. */
    track(pal) { const q = { pal: pal.map((c) => c.slice()), was: pal.map((c) => c.slice()) }; recolour(q); tracked.push(q); return q.pal; },
    set(next) {
      if (!Object.hasOwn(THEMES, next)) next = 'teal';
      const changed = next !== id;
      id = next; seen.clear();
      if (id !== 'teal') wrapCanvas();
      if (changed) tracked.forEach(recolour);
      if (id !== 'teal' || rules.size) paint();
      document.documentElement.dataset.theme = id;
      // Only so the next window opens in the right colour straight away; the sidecar's setting is the real one.
      try { localStorage.setItem('jarvis-theme', id); } catch { /* no storage */ }
      if (changed) window.dispatchEvent?.(new Event('jarvis-theme'));
    },
  };
  let start = null;
  try { start = new URLSearchParams(location.search).get('theme') ?? localStorage.getItem('jarvis-theme'); } catch { /* no storage */ }
  if (start && start !== 'teal') {
    R.theme.set(start);
    addEventListener('DOMContentLoaded', () => R.theme.set(id)); // styles the later scripts added
  }
})();
