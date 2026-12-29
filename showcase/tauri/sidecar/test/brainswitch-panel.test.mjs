// Changing the second brain to another folder on its page (say, from the one Jarvis made to an Obsidian vault), and the
// General page's Updates row: the real panel in its browser preview, as in brainsetup-panel.test.mjs. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

const ROOT = new URL('../../../panel/', import.meta.url);
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HOME = 'C:\\Users\\sam', OLD = `${HOME}\\Desktop\\Sam OS`, VAULT = '/Users/you/Documents/Notes', ELSEWHERE = `${HOME}\\Work\\projects`;

const html = fs.readFileSync(new URL('index.html', ROOT), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const w = parseHTML(html);
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : noop), apply: () => noop, construct: () => noop });
const sent = [];
const capture = (...a) => { const s = a.map(String).join(' '); const m = s.match(/^\[preview\] would send (.*)$/); if (m) sent.push(JSON.parse(m[1])); };
const page = {
  matchMedia: () => ({ matches: true, addEventListener() {} }), innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, Jarvis: noop,
  requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance, Date, Math, JSON, Promise, Map, Set, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams,
  location: { search: '?tab=secondbrain' }, navigator: { platform: 'MacIntel', userAgent: 'Macintosh' },
  console: { log: capture, info() {}, warn() {}, error() {}, debug() {} },
  fetch: () => Promise.resolve({ json: () => ({ updates: [] }) }), CSS: { escape: (s) => String(s).replace(/["\\]/g, '\\$&') },
  getComputedStyle: () => ({ rowGap: '0', getPropertyValue: () => '' }),
  document: w.document,
};
for (const k of ['Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'Node', 'HTMLElement']) if (k in w.window) page[k] = w.window[k];
page.window = page; page.self = page;
page.addEventListener = () => {}; page.removeEventListener = () => {};
w.window.HTMLCanvasElement.prototype.getContext = () => noop;
w.window.HTMLElement.prototype.focus = function () {};
w.window.HTMLElement.prototype.getClientRects = () => [];
w.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 });
w.window.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {} });
vm.runInContext(fs.readFileSync(new URL('panel.js', ROOT), 'utf8'), vm.createContext(page));
const real = page.__panel;
const names = { raw: '_raw', context: '_context', research: '_research', projects: 'projects', agents: '.agents' };
const saved = { root: OLD, ...Object.fromEntries(Object.entries(names).map(([k, n]) => [k, `${OLD}\\${n}`])), projects: ELSEWHERE };
let update = { available: null, checking: false, result: null }, last = null;
page.__panel = (m) => { if (m.kind === 'state') last = m.state; return real(m.kind === 'state' ? { ...m, state: { ...m.state, update, secondBrain: { saved, using: saved, missing: false, found: [], home: HOME, desktop: `${HOME}\\OneDrive\\Desktop`, name: 'Sam OS' } } } : m); };
await tick(20);
const $ = (q) => w.document.querySelector(q), click = async (q) => { assert.ok($(q), q); $(q).dispatchEvent(new page.Event('click')); await tick(30); };
const lastCheck = () => sent.filter((m) => m.type === 'secondbrain' && m.op === 'check').at(-1).form;

// "Use an existing folder" is already picked when the page opens: a click on it opens the folder dialog all the same.
await click('[data-k="sbmode:existing"]');
assert.equal(lastCheck().root, VAULT, 'the click opened the dialog and took the folder');

// Another root: the old one's folders go with it, or Jarvis would keep working from the old notes. One kept elsewhere stays.
await click('[data-k="sbpick:root"]');
const form = lastCheck();
assert.equal(form.root, VAULT);
for (const k of ['raw', 'context', 'research', 'agents']) assert.ok(!String(form[k]).startsWith(OLD), `${k} no longer points into the old folder: ${form[k]}`);
assert.equal(form.projects, ELSEWHERE, 'a folder chosen outside the old root is kept');

// Create a new one starts on the real Desktop, which OneDrive may have moved.
await click('[data-k="sbmode:create"]');
assert.equal(lastCheck().root, `${HOME}\\OneDrive\\Desktop\\Sam OS`);

// Back to an existing one: the dialog again.
await click('[data-k="sbmode:existing"]');
assert.equal(lastCheck().root, VAULT);

// Updates: the check, what it found, and the download.
const show = async (u) => { update = u; page.__panel({ kind: 'state', state: { ...last, tab: 'general' } }); await tick(20); };
await show(update);
await click('[data-k="update"]');
const row = () => [...w.document.querySelectorAll('.setting')].find((n) => n.textContent.startsWith('Updates')).textContent;
assert.match(row(), /Check for updates/);
await show({ available: null, checking: false, result: { ok: true } }); assert.match(row(), /up to date/);
await show({ available: null, checking: false, result: { ok: true, other: '1.0.2' } }); assert.match(row(), /1\.0\.2 is out, but not for this computer/);
await show({ available: null, checking: false, result: { ok: false, error: 'No internet.' } }); assert.match(row(), /No internet/);
const offer = () => $('[data-k="install_update"]');
await show({ available: '1.0.2', checking: false, result: null, page: true }); assert.match(offer().textContent, /Get Jarvis 1\.0\.2/);
await show({ available: '1.0.2', checking: false, result: null, page: false }); assert.match(offer().textContent, /Install and restart/);
sent.length = 0; await click('[data-k="install_update"]'); assert.ok(sent.some((m) => m.id === 'install_update'), 'only the click installs');
await show({ available: '1.0.2', checking: false, installing: true, result: null }); assert.match(row(), /Downloading Jarvis 1\.0\.2/); assert.ok(offer().disabled || offer().getAttribute('disabled') != null);
await show({ available: '1.0.2', checking: false, result: { ok: false, error: 'Safety check.' } }); assert.match(row(), /Safety check/);
console.log('brainswitch-panel: changing folders and the Updates row ok');
process.exit(0);
