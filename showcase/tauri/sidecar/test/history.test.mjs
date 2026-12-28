// The panel's History page: exchanges read from saved conversations, without the app's own notes, and the page's
// messages answered by the real sidecar. Runs on throwaway folders. Run: npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-history-'));
process.env.HOME = TMP; process.env.USERPROFILE = TMP; process.env.JARVIS_DATA_DIR = path.join(TMP, 'data');
const { askOf, createHistory, exchanges, replyText, stampTime } = await import('../history.mjs');
const { DIR, SUMMARY_HEAD } = await import('../store.mjs');
const { newsText } = await import('../agents.mjs');
const { handoffNote } = await import('../quote.mjs');
const { quizNote } = await import('../draw.mjs');
const { answerTurn } = await import('../intro.mjs');

const when = 'Fri, Dec 25, 2026, 2:59:37 PM America/Chicago', AT = new Date(2026, 11, 25, 14, 59, 37).getTime();
const user = (t, s = when) => ({ role: 'user', content: `[${s}] ${t}` });
const jarvis = (...t) => ({ role: 'assistant', content: t.map((text) => ({ type: 'text', text })) });

// The time, also with the narrow space newer versions of Node put before AM and PM.
assert.equal(stampTime(when), AT);
assert.equal(stampTime('Fri, Dec 25, 2026, 2:59:37\u202fPM America/Chicago'), AT);
assert.equal(stampTime('not a date'), null);

// Only their words are left: every note the app adds goes, built here by the code that really adds it.
const quiz = quizNote({ title: 'T', questions: [{ text: 'Q', options: ['a', 'b'], right: 0 }] }, [0]);
for (const added of ['(They asked for an agent: call send_agent.)', `(${quiz})`, '(They changed the list “Groceries” on screen: ticked off “milk”.)',
  newsText([{ kind: 'done', title: 'A', outcome: 'B', files: [] }], 'Sam', { along: true }), handoffNote({ userName: 'Sam', assistant: 'J', reason: 'limit', from: 'X', words: 'hi' }),
  '(This looks like work for the Scout subagent: call it.)', '(System, not Sam: this is the first time today.)']) {
  assert.equal(askOf(`[${when}] do it\n${added}`).ask, 'do it', added.slice(0, 40));
}
assert.equal(askOf(`[${when}] two lines\n(my own brackets)`).ask, 'two lines\n(my own brackets)', 'their own brackets stay');
assert.equal(askOf(`[${when}] (System, not Sam: these commitments are due now.)`).ask, '', "the app's own turn has no question");
assert.equal(askOf(`[${when}] ${answerTurn(1, 'Sam', 'I build boats')}`).ask, 'I build boats', 'a Get to Know Me answer without its note');
assert.deepEqual(askOf([{ type: 'text', text: `[${when}] what is this\n(Attached: the area of the screen I selected.)` }, { type: 'text', text: '[A screenshot was here]' }]), { at: AT, ask: 'what is this', area: true });

// Replies as they were shown; tools and thinking left out; a line repeated after a tool said once.
assert.equal(replyText('[hype] Done!'), 'Done!');
assert.equal(replyText('a\n\n  - b [link](x)'), 'a\n\n  - b [link](x)', 'layout and links kept');
const ex = exchanges([{ role: 'user', content: `${SUMMARY_HEAD}\nold` }, user('one'), { role: 'assistant', content: [{ type: 'thinking', text: 'secret' }, { type: 'text', text: 'On it.' }, { type: 'tool_call', id: 't', name: 'x', args: {} }] },
  { role: 'tool', content: [{ type: 'tool_result', toolCallId: 't', content: 'tool words' }] }, jarvis('On it.'), jarvis('Here.'), user('two')]);
assert.deepEqual(ex.map((x) => [x.ask, x.reply]), [['one', 'On it.\n\nHere.'], ['two', '']]);

// Files: folded turns first, newest first over all conversations, damaged and foreign files skipped and untouched.
const dir = path.join(DIR, 'sessions');
assert.ok(dir.startsWith(TMP), 'only throwaway data');
fs.mkdirSync(dir, { recursive: true });
const save = (id, messages) => fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ version: 1, id, startedAt: AT, messages }));
const s = (n) => `Fri, Dec 25, 2026, 3:0${n}:00 PM America/Chicago`;
save('20261225-145937-aaaaaa', [{ role: 'user', content: `${SUMMARY_HEAD}\nx` }, user('second boats', s(2)), jarvis('B')]);
fs.writeFileSync(path.join(dir, '20261225-145937-aaaaaa.folded.jsonl'), `${[user('first', s(1)), jarvis('A')].map((m) => JSON.stringify(m)).join('\n')}\n{"half`);
save('20261226-100000-bbbbbb', [user('third', s(3)), jarvis('C about Boats')]);
fs.writeFileSync(path.join(dir, '20261227-100000-cccccc.json'), '{"version":1,"mess');
fs.writeFileSync(path.join(dir, 'notes.json'), '{}');
const before = fs.readdirSync(dir).sort();
const h = createHistory({ dir });
const page = await h.list();
assert.deepEqual(page.rows.map((r) => r.ask), ['third', 'second boats', 'first']);
assert.deepEqual([page.total, page.hits], [3, 3]);
assert.deepEqual((await h.list('BOATS')).rows.map((r) => r.ask), ['third', 'second boats'], 'search covers messages and replies');
assert.equal((await h.list('boats third')).hits, 1, 'every word must match');
assert.equal((await h.open(page.rows[2].id)).reply, 'A');
assert.equal(await h.open('nope'), null);
save('20261226-100000-bbbbbb', [user('third', s(3)), jarvis('C'), user('fourth', s(4)), jarvis('D')]);
assert.equal((await h.list()).rows[0].ask, 'fourth', 'a conversation that grew is read again');
assert.deepEqual(fs.readdirSync(dir).sort(), before, 'reading changes no files');
assert.deepEqual(await createHistory({ dir: path.join(TMP, 'none') }).list(), { total: 0, hits: 0, rows: [] });

// The real sidecar answers the page.
const env = { ...process.env };
for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
const child = spawn(process.execPath, [fileURLToPath(new URL('../sidekick.mjs', import.meta.url))], { env, stdio: ['pipe', 'pipe', 'ignore'] });
try {
  const got = await new Promise((res, rej) => {
    const seen = {}; let buf = '';
    const t = setTimeout(() => rej(new Error('the sidecar never answered the History page')), 20000);
    child.stdout.on('data', (d) => {
      buf += d;
      for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
        let m; try { m = JSON.parse(buf.slice(0, i)); } catch { continue; }
        if (m.type !== 'panel' || m.msg?.kind !== 'history') continue;
        seen[m.msg.op] = m.msg;
        if (m.msg.op === 'list') child.stdin.write(`${JSON.stringify({ type: 'history', op: 'open', id: m.msg.rows[0].id })}\n`);
        else { clearTimeout(t); res(seen); }
      }
    });
    child.stdin.write(`${JSON.stringify({ type: 'panel_open' })}\n${JSON.stringify({ type: 'history', op: 'list', q: '', seq: 7 })}\n`);
  });
  assert.equal(got.list.seq, 7);
  assert.equal(got.list.rows[0].ask, 'fourth');
  assert.equal(got.open.item.reply, 'D');
} finally { child.stdin.end(); child.kill(); await new Promise((r) => (child.exitCode != null || child.signalCode ? r() : child.once('exit', r))); }
fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log('history tests: passed');
