// A real in-app update, run by mac-release.yml: an older copy of Jarvis, built to ask this script for updates, is
// offered a tampered download (it must refuse it), then the real signed one (it must install it and start again).
//
//   node update-test.mjs <program to start> <its sidekick.mjs> <signed download> <platform key> <version it becomes>
//
// The older copy's sidecar is replaced by a stand-in that asks for the update straight away, as a click on "Install and
// restart" does, and ignores being asked to leave, with a child of its own (like Claude Code): the hard case for Windows,
// where files in use can't be replaced. The update brings the real sidecar back.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';

const [program, sidecar, payload, key, want] = process.argv.slice(2);
if (!process.env.CI) throw new Error('Only for CI: it installs Jarvis and ends every running copy');
const WIN = process.platform === 'win32', PORT = 8765, at = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-update-')), log = path.join(dir, 'status.log');
const good = fs.readFileSync(payload), signature = fs.readFileSync(`${payload}.sig`, 'utf8').trim();
const bad = Buffer.from(good); bad[bad.length >> 1] ^= 1;

const asked = [];
const server = http.createServer((q, r) => {
  asked.push(q.url);
  if (q.url === '/good') return r.end(good);
  if (q.url === '/bad') return r.end(bad);
  const first = asked.filter((u) => u === '/latest.json').length === 1;
  r.setHeader('content-type', 'application/json');
  r.end(JSON.stringify({ version: want, pub_date: new Date().toISOString(), platforms: { [key]: { signature, url: `${at}/${first ? 'bad' : 'good'}` } } }));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

fs.writeFileSync(sidecar, `import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { createInterface } from 'node:readline';
const ask = () => process.stdout.write(JSON.stringify({ type: 'update', install: true }) + '\\n');
spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
setInterval(() => {}, 1000);
let again = false;
createInterface({ input: process.stdin }).on('line', (l) => {
  let m; try { m = JSON.parse(l); } catch { return; }
  if (m.type !== 'update_status') return;
  fs.appendFileSync(${JSON.stringify(log)}, l + '\\n');
  if (m.state === 'error' && !again) { again = true; setTimeout(ask, 10000); }
});
setTimeout(ask, 3000);
`);
const standIn = fs.statSync(sidecar).size;
if (!WIN) execFileSync('codesign', ['--force', '--deep', '-s', '-', program.split('/Contents/')[0]]);

const version = () => {
  try {
    if (WIN) return execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${program}').VersionInfo.ProductVersion`], { encoding: 'utf8' }).trim();
    return execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleShortVersionString', `${program.split('/Contents/')[0]}/Contents/Info.plist`], { encoding: 'utf8' }).trim();
  } catch { return ''; }
};
// Processes as [pid, what it runs]: the app's own program and its jarvis-node, told apart from this script and from the
// older copy's (its stand-in sidecar stays on after a Mac update) by being new since `old` was taken.
const procs = () => {
  try {
    if (WIN) return execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8' }).split(/\r?\n/).map((l) => l.match(/^"([^"]+)","(\d+)"/)).filter(Boolean).map((m) => [Number(m[2]), m[1]]);
    return execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8' }).split('\n').map((l) => l.match(/^\s*(\d+)\s+(.*)$/)).filter(Boolean).map((m) => [Number(m[1]), m[2]]);
  } catch { return []; }
};
const isApp = (c) => (WIN ? c.toLowerCase() === 'jarvis.exe' : c === program || c.startsWith(`${program} `));
const isNode = (c) => (WIN ? c.toLowerCase() === 'jarvis-node.exe' : c.startsWith(`${path.dirname(program)}/jarvis-node `) && c.includes('sidekick.mjs'));
let old = new Set();
const running = () => { const now = procs().filter(([pid]) => !old.has(pid)); return now.some(([, c]) => isApp(c)) && now.some(([, c]) => isNode(c)); };
const before = version();
console.log(`Installed: ${before}. Offered: ${want}.`);
// Voice off, so the first run doesn't download the voice model.
fs.writeFileSync(path.join(dir, 'sidekick.json'), '{"onboarded":true,"setupVersion":2,"voice":false}');
spawn(program, [], { detached: true, stdio: 'ignore', env: { ...process.env, JARVIS_DATA_DIR: dir } }).unref();

const statuses = () => { try { return fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
const until = async (what, ok, secs) => {
  const end = Date.now() + secs * 1000;
  while (Date.now() < end) { if (ok()) return console.log(`ok  ${what}`); await new Promise((r) => setTimeout(r, 1000)); }
  console.log('Asked for:', asked.join(' '), '\nStatuses:', JSON.stringify(statuses()), '\nVersion now:', version());
  throw new Error(`Not in ${secs} s: ${what}`);
};
let failed = null;
try {
  if (before === want) throw new Error('The older copy already has the new version');
  await until('a tampered download is refused', () => statuses().some((m) => m.state === 'error' && /signature/i.test(m.error)), 90);
  if (!running()) throw new Error('The older copy closed after refusing it');
  old = new Set(procs().map(([pid]) => pid));
  if (version() !== before) throw new Error('The tampered download was installed');
  await until(`the signed one is installed (${want})`, () => version() === want && fs.existsSync(sidecar) && fs.statSync(sidecar).size > standIn * 10, 120);
  await until('Jarvis started again, with its own sidecar', running, 60);
  await new Promise((r) => setTimeout(r, 8000));
  if (!running()) throw new Error('The updated Jarvis stopped again');
  console.log('ok  and it stays up');
} catch (e) { failed = e; }
try { if (WIN) execFileSync('taskkill', ['/IM', 'jarvis.exe', '/T', '/F'], { stdio: 'ignore' }); else for (const [pid, c] of procs()) if (isApp(c) || isNode(c)) process.kill(pid, 'SIGKILL'); } catch {}
server.close();
if (failed) { console.log(`::error::${failed.message}`); process.exit(1); }
process.exit(0);
