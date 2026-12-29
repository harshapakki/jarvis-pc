// Models released since this build. gg-core's lists for Claude, ChatGPT and Gemini are fixed when Jarvis is built, so a
// new model only showed up after an update. This reads models.dev's public list (no key, nothing sent about the user)
// and adds the newer ones, each modelled on the built-in one it follows. The last list is kept for offline starts.
import path from 'node:path';
import { clearRuntimeModels, getModelsForProvider, registerRuntimeModels } from '@kenkaiiii/gg-core';
import { readJson, writeJson } from './store.mjs';

export const MODELS_URL = 'https://models.dev/api.json';
export const NEW_MODEL_PROVIDERS = ['anthropic', 'openai', 'gemini'];
export const REFRESH_MS = 6 * 3600_000;
export const RETRY_MS = 10 * 60_000;

// Our provider → models.dev's name for it, and the ids that are its general chat models.
const SOURCES = {
  anthropic: { at: 'anthropic', id: /^claude-[a-z]+-\d+(?:-\d{1,2})?$/ },
  openai: { at: 'openai', id: /^gpt-\d+(?:\.\d+)?-[a-z]+$/ },
  gemini: { at: 'google', id: /^gemini-(?:\d+(?:\.\d+)?-)?[a-z]+(?:-lite)?$/ },
};
// Special-access, single-purpose and moving-target ids.
const NOT_CHAT = /mythos|healthcare|cyber|latest|image|live|audio|tts|transcri|embed|search|codex|-pro$/;
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
const added = new Set();
/** A model that came from the live list (a background agent's process has to be told about it). */
export const isNewModel = (id) => added.has(id);

const day = (r) => (/^\d{4}-\d\d-\d\d$/.test(r?.release_date) ? r.release_date : '');
const latest = (rows) => rows.map(day).sort().at(-1) ?? '';
const size = (n, or) => (Number.isInteger(n) && n > 0 ? n : or);

/** models.dev's body → gg-core models that are newer than the built-in ones of their line (`builtIn(provider)`).
 *  keep: ids someone picked, which stay as long as they're listed (even deprecated, or passed by a newer build). */
export function newerModels(body, builtIn, keep = new Set()) {
  const out = [];
  for (const [provider, src] of Object.entries(SOURCES)) {
    const rows = Object.values(body?.[src.at]?.models ?? {}).filter((r) => typeof r?.id === 'string');
    const known = builtIn(provider), ids = new Set(known.map((m) => m.id));
    const ours = rows.filter((r) => ids.has(r.id));
    // Nothing to compare with: better no new models than a list of old ones.
    if (!latest(ours)) continue;
    const fresh = rows.filter((r) => {
      if (ids.has(r.id) || !src.id.test(r.id) || NOT_CHAT.test(r.id) || (r.status && !keep.has(r.id)) || !r.tool_call) return false;
      if (!r.modalities?.input?.includes('image') || !r.modalities?.output?.includes('text')) return false;
      if (keep.has(r.id)) return true;
      const line = ours.filter((o) => o.family === r.family);
      return day(r) > latest(line.length ? line : ours);
    }).sort((a, b) => day(b).localeCompare(day(a)) || a.id.localeCompare(b.id));
    for (const r of fresh) {
      const line = ours.filter((o) => o.family === r.family), from = line.length ? line : ours;
      const base = known.find((m) => m.id === from.find((o) => day(o) === latest(from)).id);
      const efforts = r.reasoning_options?.find?.((o) => o?.type === 'effort')?.values;
      const levels = Array.isArray(efforts) ? LEVELS.filter((l) => efforts.includes(l)) : [];
      const { billing: _paid, ...rest } = base;
      out.push({
        ...rest, id: r.id, name: String(r.name || r.id).slice(0, 60),
        contextWindow: size(r.limit?.context, base.contextWindow), maxOutputTokens: size(r.limit?.output, base.maxOutputTokens),
        // A line this build has never seen isn't taken for a cheap one (the summaries go to the cheapest).
        ...(line.length ? {} : { costTier: 'high' }),
        // gg-core knows the levels by id for the models it ships; Gemini's go by its own mapping.
        ...(levels.length && provider !== 'gemini' ? { thinkingLevels: levels, maxThinkingLevel: levels.at(-1) } : {}),
      });
    }
  }
  return out;
}

/** → { load, refresh, refreshStale(connected) }; the last two resolve true when the menu's list changed. */
export function createNewModels({ dir, fetch: doFetch = (...a) => fetch(...a), now = Date.now, timeoutMs = 30_000, keep = () => new Set() }) {
  const file = path.join(dir, 'new-models.json');
  let etag = '', nextRead = 0, inFlight = null, shown = '[]';

  // Built in: what gg-core lists without the ones added here.
  const builtIn = (p) => getModelsForProvider(p).filter((m) => !added.has(m.id));
  function install(models) {
    const fresh = (Array.isArray(models) ? models : []).filter((m) => NEW_MODEL_PROVIDERS.includes(m?.provider) && !builtIn(m.provider).some((b) => b.id === m.id));
    const next = JSON.stringify(fresh);
    if (next === shown) return false;
    clearRuntimeModels((m) => added.has(m.id));
    added.clear();
    for (const m of fresh) added.add(m.id);
    registerRuntimeModels(fresh);
    shown = next;
    return true;
  }

  function load() {
    const saved = readJson(file);
    // The answer depends on what's built in too, so another build's copy shows until the next read, which is now.
    if (saved?.url === MODELS_URL) install(saved.models);
  }

  async function read() {
    nextRead = now() + RETRY_MS;
    try {
      const res = await doFetch(MODELS_URL, { headers: { Accept: 'application/json', ...(etag ? { 'If-None-Match': etag } : {}) }, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 304) { nextRead = now() + REFRESH_MS; return false; }
      if (!res.ok) return false;
      const body = await res.json();
      // Not the list (an error page, a new shape): the one we have stays.
      if (!NEW_MODEL_PROVIDERS.some((p) => Object.keys(body?.[SOURCES[p].at]?.models ?? {}).length)) return false;
      const models = newerModels(body, builtIn, keep());
      await writeJson(file, { url: MODELS_URL, models });
      etag = res.headers?.get?.('etag') ?? '';
      nextRead = now() + REFRESH_MS;
      return install(models);
    } catch { return false; }
  }

  const refresh = () => (inFlight ??= read().finally(() => { inFlight = null; }));
  const refreshStale = async (connected) => (NEW_MODEL_PROVIDERS.some((p) => connected.includes(p)) && (inFlight || now() >= nextRead) ? refresh() : false);
  return { load, refresh, refreshStale };
}
