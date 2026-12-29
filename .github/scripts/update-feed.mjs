// Writes latest.json, what the in-app updater reads, for mac-release.yml. Each download's signature is checked here with
// the public key the app is built with, so a wrong key in the secrets stops the release instead of every update.
//
//   node update-feed.mjs <folder with the files and their .sig> <assets.json: gh release view --json assets> <out>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FILES = { 'darwin-aarch64': 'Jarvis-macos-arm64.app.tar.gz', 'windows-x86_64': 'Jarvis-windows-x64-setup.exe' };
const conf = JSON.parse(fs.readFileSync(new URL('../../showcase/tauri/src-tauri/tauri.conf.json', import.meta.url), 'utf8'));

/** minisign: is `sigFile` (base64, as Tauri writes it) a signature of `data` by `pubkey` (the same, base64)? */
export function verify(data, sigFile, pubkey) {
  const line = (b64, n) => Buffer.from(Buffer.from(b64, 'base64').toString('utf8').split('\n')[n].trim(), 'base64');
  const pub = line(pubkey, 1), sig = line(sigFile, 1); // 2 bytes algorithm, 8 key id, then the key or the signature
  if (!pub.subarray(2, 10).equals(sig.subarray(2, 10))) return false;
  const key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub.subarray(10)]), format: 'der', type: 'spki' });
  const signed = sig.subarray(0, 2).toString() === 'ED' ? crypto.createHash('blake2b512').update(data).digest() : data;
  return crypto.verify(null, signed, key, sig.subarray(10));
}

if (process.argv[2]) {
  const [dir, assetsFile, out] = process.argv.slice(2);
  // Through the API (the updater asks for the file itself): these links stay the same when the draft is published.
  const links = Object.fromEntries(JSON.parse(fs.readFileSync(assetsFile, 'utf8')).assets.map((a) => [a.name, a.apiUrl]));
  const platforms = {};
  for (const [key, name] of Object.entries(FILES)) {
    const signature = fs.readFileSync(path.join(dir, `${name}.sig`), 'utf8').trim();
    if (!verify(fs.readFileSync(path.join(dir, name)), signature, conf.plugins.updater.pubkey)) throw new Error(`${name} isn't signed with the key the app has (plugins.updater.pubkey)`);
    if (!links[name]) throw new Error(`${name} isn't on the release`);
    platforms[key] = { signature, url: links[name] };
  }
  fs.writeFileSync(out, `${JSON.stringify({ version: conf.version, notes: `Jarvis ${conf.version}`, pub_date: new Date().toISOString(), platforms }, null, 2)}\n`);
  console.log(fs.readFileSync(out, 'utf8'));
}
