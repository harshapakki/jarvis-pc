// Models released since the build, read from models.dev. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CLAUDE_CODE_MANIFEST, getModel, getModelsForProvider, getSummaryModel, getSupportedThinkingLevels } from '@kenkaiiii/gg-core';
import { MODELS_URL, REFRESH_MS, RETRY_MS, createNewModels, isNewModel, newerModels } from '../newmodels.mjs';
import { effortForThinking, mustThink } from '../claudecode.mjs';
import { signInRuns } from '../claudecodeversion.mjs';
import { flushWrites, withoutThinking } from '../store.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-newmodels-'));
const row = (id, family, release_date, o = {}) => ({ id, family, release_date, name: id.toUpperCase(), tool_call: true, modalities: { input: ['text', 'image'], output: ['text'] }, limit: { context: 1_000_000, output: 128_000 }, reasoning_options: [{ type: 'effort', values: ['low', 'medium', 'high', 'xhigh', 'max'] }], ...o });
const provider = (...rows) => ({ models: Object.fromEntries(rows.map((r) => [r.id, r])) });
const body = {
  anthropic: provider(row('claude-opus-4-8', 'claude-opus', '2026-05-28'), row('claude-opus-5-5', 'claude-opus', '2026-09-22'), row('claude-opus-5-6', 'claude-opus', '2026-12-21', { name: 'Claude Opus 5.6' }),
    row('claude-sonnet-5-5', 'claude-sonnet', '2026-09-28'), row('claude-sonnet-5-6', 'claude-sonnet', '2026-12-21'), row('claude-mythos-9', 'claude-mythos', '2026-12-22'), row('claude-opus-5-7', 'claude-opus', '2026-12-23', { status: 'beta' })),
  openai: provider(row('gpt-6-astra', 'gpt-astra', '2026-09-04'), row('gpt-6.2-astra', 'gpt-astra', '2026-11-17'), row('gpt-6.3-astra', 'gpt-astra', '2026-12-11'), row('gpt-6.3-astra-healthcare', 'gpt-astra', '2026-12-11'),
    row('gpt-7-nova', 'gpt-nova', '2026-12-12'), row('gpt-6.4-astra', 'gpt-astra', '2026-12-20', { tool_call: false })),
  google: provider(row('gemini-4-hydrogen', 'gemini', '2026-11-12'), row('gemini-4-neon', 'gemini', '2026-11-18'), row('gemini-flash-latest', 'gemini', '2026-12-01')),
};
const ids = (list) => list.map((m) => m.id);
const found = newerModels(body, getModelsForProvider);
assert.deepEqual(ids(found), ['claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-7-nova', 'gpt-6.3-astra', 'gemini-4-neon'], 'only newer, general, released models that can call tools and see');
assert.equal(found[0].name, 'Claude Opus 5.6');
assert.equal(found[0].costTier, getModel('claude-opus-5-5').costTier, 'a new model follows the one it replaces');
assert.equal(found[2].costTier, 'high', "a line this build doesn't know isn't taken for a cheap one");
assert.ok(found.every((m) => !m.billing));
assert.deepEqual(newerModels({}, getModelsForProvider), []);
assert.deepEqual(newerModels({ anthropic: provider(row('claude-opus-9', 'claude-opus', '2027-01-01')) }, getModelsForProvider), [], 'nothing to compare with adds nothing');

// One someone picked stays while it's listed: deprecated, or older than what a later build ships.
const aged = structuredClone(body); aged.google.models['gemini-4-neon'].status = 'deprecated';
assert.ok(!ids(newerModels(aged, getModelsForProvider)).includes('gemini-4-neon'));
assert.ok(ids(newerModels(aged, getModelsForProvider, new Set(['gemini-4-neon']))).includes('gemini-4-neon'));
const later = (p) => getModelsForProvider(p).map((m) => (m.id === 'claude-opus-5-5' ? { ...m, id: 'claude-opus-5-7' } : m));
const passed = structuredClone(body); passed.anthropic.models['claude-opus-5-7'] = row('claude-opus-5-7', 'claude-opus', '2027-02-01');
assert.ok(!ids(newerModels(passed, later)).includes('claude-opus-5-6'));
assert.ok(ids(newerModels(passed, later, new Set(['claude-opus-5-6']))).includes('claude-opus-5-6'));

// With a Claude sign-in, only what the pinned Claude Code runs; its version and the SDK's go together.
const pin = JSON.parse(await fs.readFile(new URL('../claudecode-version.json', import.meta.url))), pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url)));
assert.equal(pkg.dependencies['@anthropic-ai/claude-agent-sdk'], pin.sdkVersion);
assert.equal(CLAUDE_CODE_MANIFEST.claudeCodeVersion, pin.claudeCodeVersion, "gg-core uses Jarvis's pin");
assert.ok(signInRuns('claude-opus-5-6') && signInRuns('claude-sonnet-5-6') && !signInRuns('claude-opus-5-7'));
for (const [k, a] of Object.entries(pin.platforms)) assert.ok(a.url.endsWith(`-${pin.sdkVersion}.tgz`) && /^sha512-/.test(a.integrity) && a.bin, k);

let t = 1_000_000, answer = { status: 200, body, etag: '"a"' };
const calls = [];
const fakeFetch = async (url, init) => {
  calls.push({ url, tag: init.headers['If-None-Match'] ?? null });
  if (!answer) throw new Error('offline');
  return { ok: answer.status === 200, status: answer.status, headers: new Headers(answer.etag ? { etag: answer.etag } : {}), json: async () => answer.body };
};
const make = () => createNewModels({ dir, fetch: fakeFetch, now: () => t });
const summary = getSummaryModel('anthropic', 'claude-opus-5-5').id;
let c = make();
c.load();
assert.equal(await c.refreshStale(['openrouter']), false);
assert.equal(calls.length, 0, 'not read for people who use none of the three');
assert.equal(await c.refreshStale(['anthropic']), true);
assert.deepEqual(calls, [{ url: MODELS_URL, tag: null }]);
assert.ok(ids(getModelsForProvider('anthropic')).includes('claude-opus-5-6'));
assert.ok(isNewModel('gpt-6.3-astra') && !isNewModel('gpt-6.2-astra'));
assert.deepEqual([...getSupportedThinkingLevels('anthropic', 'claude-sonnet-5-6')], ['low', 'medium', 'high', 'xhigh', 'max']);
assert.equal(getSummaryModel('anthropic', 'claude-opus-5-6').id, summary, 'summaries stay on the cheap model');
// Fresh: not asked again; then only "has it changed?".
assert.equal(await c.refreshStale(['anthropic']), false); assert.equal(calls.length, 1);
t += REFRESH_MS; answer = { status: 304 };
assert.equal(await c.refreshStale(['openai']), false);
assert.equal(calls.at(-1).tag, '"a"');
assert.ok(getModel('claude-opus-5-6'));
// A failure, or an answer that isn't the list, changes nothing and is tried again soon.
for (const bad of [null, { status: 500 }, { status: 200, body: {} }, { status: 200, body: [] }]) {
  t += REFRESH_MS; answer = bad;
  assert.equal(await c.refreshStale(['anthropic']), false);
  assert.ok(getModel('claude-opus-5-6'));
}
t += RETRY_MS;
// One that's withdrawn goes away.
const { 'claude-opus-5-6': _gone, ...left } = body.anthropic.models;
answer = { status: 200, body: { ...body, anthropic: { models: left } } };
assert.equal(await c.refreshStale(['anthropic']), true);
assert.equal(getModel('claude-opus-5-6'), undefined);
assert.ok(getModel('claude-sonnet-5-6'));
// Offline start: the saved list.
await flushWrites();
c = make(); answer = null; c.load();
assert.ok(getModel('gpt-6.3-astra'));

// Claude models that refuse "no thinking" are asked for a little instead (claudecode.mjs).
for (const m of ['claude-opus-5-5', 'claude-opus-5-6', 'claude-sonnet-5-5', 'claude-sonnet-5-6', 'claude-fable-5-2', 'claude-fable-5-2-fast', 'claude-opus-6']) assert.ok(mustThink(m), m);
for (const m of ['claude-haiku-5-5', 'claude-haiku-4-5-20251001', 'claude-opus-5', 'claude-sonnet-5', 'claude-opus-4-8', 'gpt-6.3-astra', '', undefined]) assert.ok(!mustThink(m), String(m));
assert.equal(effortForThinking(undefined), undefined);

// No thinking block is sent back after earlier messages were edited.
const msgs = [{ role: 'user', content: 'hi' }, { role: 'assistant', content: [{ type: 'thinking', text: '', signature: 's' }, { type: 'raw', data: { type: 'redacted_thinking' } }, { type: 'raw', data: { type: 'fallback' } }, { type: 'text', text: 'yo' }] }];
assert.deepEqual(withoutThinking(msgs)[1].content.map((p) => p.data?.type ?? p.type), ['fallback', 'text']);
assert.equal(msgs[1].content.length, 4, 'the saved history keeps them');
await fs.rm(dir, { recursive: true, force: true });
console.log('new models tests: passed');
