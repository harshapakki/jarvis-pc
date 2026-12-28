// Check for updates: asks GitHub for the newest published release and compares its version with this one. It only
// tells and links: the download happens in the browser, from the release page (builds carry no update signature).
export const UPDATE_REPO = 'harshapakki/jarvis-pc';
// The installer names the releases use (get.sh and get.ps1 download the same ones).
const INSTALLERS = {
  'win32-x64': /^Jarvis-windows-x64-setup\.exe$/, 'darwin-arm64': /^Jarvis-macos-arm64\.dmg$/, 'darwin-x64': /^Jarvis-macos-x64\.dmg$/,
  'linux-x64': /^Jarvis-linux-x64\.(AppImage|deb|rpm)$/,
};

const parts = (v) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '').trim())?.slice(1).map(Number) ?? null;
/** Is version a later than b? Anything that isn't x.y.z is never newer. */
export function isNewer(a, b) {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/** → { state: 'none' } or { state: 'available', version, url, installer } (installer: the release has one for this
 *  system). Throws when GitHub can't be reached or its answer makes no sense. */
export async function checkRelease({ version, platform = process.platform, arch = process.arch, repo = UPDATE_REPO, fetch: doFetch = (...a) => fetch(...a), timeoutMs = 15_000 }) {
  const res = await doFetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Jarvis' }, signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} to the update check`);
  const r = await res.json(), found = parts(r?.tag_name);
  if (!found) throw new Error('Could not fetch a valid release JSON from the remote');
  if (!isNewer(r.tag_name, version)) return { state: 'none' };
  const want = INSTALLERS[`${platform}-${arch}`];
  return {
    state: 'available', version: found.join('.'), url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(r.tag_name)}`,
    installer: !!want && (Array.isArray(r.assets) ? r.assets : []).some((a) => want.test(String(a?.name))),
  };
}
