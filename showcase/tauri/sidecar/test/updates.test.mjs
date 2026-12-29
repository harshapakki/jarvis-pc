// Check for updates against GitHub releases. Run: npm test
import assert from 'node:assert/strict';
import { UPDATE_REPO, checkRelease, isNewer } from '../updates.mjs';

for (const [a, b, want] of [['v1.0.1', '1.0.0', true], ['1.0.0', '1.0.0', false], ['0.2.12', '1.0.0', false], ['1.10.0', '1.9.9', true], ['2.0.0', '1.99.99', true], ['1.0.0-beta', '0.9.0', false], ['', '1.0.0', false], [null, '1.0.0', false]]) {
  assert.equal(isNewer(a, b), want, `${a} over ${b}`);
}
let asked = null;
const gh = (body, status = 200) => async (url) => { asked = url; return { ok: status === 200, status, json: async () => body }; };
const release = { tag_name: 'v1.0.1', html_url: 'https://evil.example/x', assets: [{ name: 'Jarvis-macos-arm64.dmg' }] };
const check = (o) => checkRelease({ version: '1.0.0', platform: 'darwin', arch: 'arm64', fetch: gh(release), ...o });
assert.deepEqual(await check(), { state: 'available', version: '1.0.1', url: `https://github.com/${UPDATE_REPO}/releases/tag/v1.0.1`, installer: true, signed: false }, "the link is our own release page, never one from the answer");
assert.equal(asked, `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`);
assert.equal((await check({ platform: 'win32', arch: 'x64' })).installer, false, 'a Mac-only release has nothing for Windows');
assert.equal((await check({ platform: 'win32', arch: 'x64', fetch: gh({ ...release, assets: [{ name: 'Jarvis-windows-x64-setup.exe' }] }) })).installer, true);
const feed = { ...release, assets: [...release.assets, { name: 'latest.json' }] };
assert.equal((await check({ fetch: gh(feed) })).signed, true, 'a signed feed: the app installs it itself');
assert.equal((await check({ platform: 'linux', arch: 'x64', fetch: gh(feed) })).signed, false);
assert.deepEqual(await check({ version: '1.0.1' }), { state: 'none' });
await assert.rejects(check({ fetch: gh({}, 404) }), /404/);
await assert.rejects(check({ fetch: gh({ tag_name: 'nightly' }) }), /valid release JSON/);
console.log('updates tests: passed');
