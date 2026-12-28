// The panel's History page: what was asked and what was answered, read from the conversations already saved in
// Jarvis/Data/sessions (store.mjs). Nothing extra is written, and these files stay on this computer. One conversation
// can go on for weeks, so the page lists exchanges (a message and its reply), newest first, not conversations.
import fs from 'node:fs/promises';
import path from 'node:path';
import { stripNote } from './intro.mjs';
import { EMOTES, EchoFilter } from './reply.mjs';
import { CueFilter } from './speech.mjs';
import { DIR, isSummary } from './store.mjs';

const SESSION_FILE = /^\d{8}-\d{6}-[a-z0-9]{6}\.json$/;
export const MAX_ROWS = 300; // sent to the panel at once; a search looks through everything
const SNIPPET = 160, FULL = 60_000;

// Every request is saved as "[when] words", then the app's own notes in brackets, each on a new line
// (sidekick.mjs prompt()). The page shows the words only.
const STAMP = /^\[([^\]\n]*\d{4}[^\]\n]*)\] ?/;
const APP_NOTE = /\n\((?:They asked for an agent: call send_agent|This looks like work for the |Handoff, not from |Heads up, not from |Meanwhile, from your agents|System, not |Attached: the area of the screen|They answered the quiz|They changed )[^]*$/;
const AREA_NOTE = /\n\(Attached: the area of the screen/;
const EMOTE_TAG = new RegExp(`\\[(?:${EMOTES.join('|')})\\]\\s*`, 'gi');

const textOf = (c) => (typeof c === 'string' ? c : (Array.isArray(c) ? c : []).filter((p) => p?.type === 'text').map((p) => p.text ?? '').join('\n'));
const clip = (s, n) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** When a saved message was sent, from its stamp (this computer's own wording and time zone); null if unreadable. */
export function stampTime(stamp) {
  const t = Date.parse(String(stamp).replace(/[\u202f\u00a0]/g, ' ').replace(/ [A-Za-z_]+(?:\/[\w+-]+)+$| UTC$/, ''));
  return Number.isFinite(t) ? t : null;
}

/** A saved user message → { at, ask, area }. ask is '' when the app sent it itself (a reminder, an agent's news). */
export function askOf(content) {
  const raw = typeof content === 'string' ? content : textOf(content?.slice?.(0, 1));
  const stamp = STAMP.exec(raw), body = stamp ? raw.slice(stamp[0].length) : raw;
  const own = body.startsWith('(System, not ');
  return { at: stamp ? stampTime(stamp[1]) : null, ask: own ? '' : stripNote(body).replace(APP_NOTE, '').trim(), area: AREA_NOTE.test(body) };
}

/** A reply as it was shown: no emote tags, voice cues or tool calls written out as text. */
export function replyText(content) {
  const echo = new EchoFilter(), cues = new CueFilter();
  const t = textOf(content).replace(EMOTE_TAG, ''), seen = echo.push(t) + echo.flush();
  return (cues.push(seen) + cues.flush()).trim();
}

/** Saved messages → [{ at, ask, area, reply }], oldest first. fallback: the time for messages without a stamp. */
export function exchanges(messages, fallback = null) {
  const out = [];
  let cur = null, at = fallback;
  for (const m of messages) {
    if (m?.role === 'user') {
      if (isSummary(m)) { cur = null; continue; }
      const a = askOf(m.content);
      at = a.at ?? at;
      out.push(cur = { at, ask: a.ask, area: a.area, parts: [] });
    } else if (m?.role === 'assistant' && cur) {
      const t = replyText(m.content);
      if (t && cur.parts.at(-1) !== t) cur.parts.push(t); // models repeat a line after a tool call
    }
  }
  return out.map(({ parts, ...x }) => ({ ...x, reply: parts.join('\n\n') })).filter((x) => x.ask || x.reply);
}

const lines = (text) => text.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });

export function createHistory({ dir = path.join(DIR, 'sessions') } = {}) {
  const cache = new Map(); // session id → { sig, list }: only a file that changed is read again
  const sigOf = async (f) => { try { const s = await fs.stat(f); return `${s.mtimeMs}:${s.size}`; } catch { return '-'; } };

  async function load(id) {
    const file = path.join(dir, `${id}.json`), folded = path.join(dir, `${id}.folded.jsonl`);
    const sig = `${await sigOf(file)}|${await sigOf(folded)}`, had = cache.get(id);
    if (had?.sig === sig) return had.list;
    let s;
    // Unreadable (or half gone): left as it is, and out of the list. store.mjs deals with damaged files.
    try { s = JSON.parse(await fs.readFile(file, 'utf8')); } catch { return []; }
    if (!Array.isArray(s?.messages)) return [];
    // Older turns replaced by a summary were kept next to the conversation: they come first.
    const older = lines(await fs.readFile(folded, 'utf8').catch(() => ''));
    const list = exchanges([...older, ...s.messages], s.startedAt ?? null).map((x, i) => ({ id: `${id}:${i}`, ...x }));
    cache.set(id, { sig, list });
    return list;
  }

  async function all() {
    const names = (await fs.readdir(dir).catch(() => [])).filter((n) => SESSION_FILE.test(n)).map((n) => n.slice(0, -5));
    for (const id of cache.keys()) if (!names.includes(id)) cache.delete(id);
    const lists = [];
    for (const id of names.sort()) lists.push(await load(id));
    // Newest first; the same moment keeps the order it was said in.
    return lists.flat().map((x, i) => [x, i]).sort(([a, i], [b, j]) => (b.at ?? 0) - (a.at ?? 0) || j - i).map(([x]) => x);
  }

  return {
    /** The rows for the page: { total, hits, rows }. Every word of q must be in the message or its reply. */
    async list(q = '') {
      const words = String(q).toLowerCase().split(/\s+/).filter(Boolean), every = await all();
      const hits = words.length ? every.filter((x) => { const t = `${x.ask}\n${x.reply}`.toLowerCase(); return words.every((w) => t.includes(w)); }) : every;
      const line = (s) => clip(s.replace(/\s+/g, ' '), SNIPPET);
      return { total: every.length, hits: hits.length, rows: hits.slice(0, MAX_ROWS).map((x) => ({ id: x.id, at: x.at, ask: line(x.ask), reply: line(x.reply) })) };
    },
    /** One exchange in full, or null when it's gone. */
    async open(id) {
      const x = (await all()).find((e) => e.id === id);
      return x ? { ...x, ask: clip(x.ask, FULL), reply: clip(x.reply, FULL) } : null;
    },
  };
}
