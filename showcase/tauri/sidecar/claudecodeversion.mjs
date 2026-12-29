// The Claude Code that runs "Sign in with Claude". gg-core's own pin (2.1.321) is too old for Opus 5.6 and Sonnet 5.6,
// which need 2.1.354, so this one takes its place. claudecode-version.json has the same shape: npm's download and its
// checksum for each system. Keep it in step with @anthropic-ai/claude-agent-sdk in package.json (sdkVersion).
import { CLAUDE_CODE_MANIFEST } from '@kenkaiiii/gg-core';
import pinned from './claudecode-version.json' with { type: 'json' };

// In place: gg-core reads this object wherever it looks for, installs or signs in with Claude Code.
Object.assign(CLAUDE_CODE_MANIFEST, pinned);

// Models newer than gg-core's list that this version runs. One released later needs a newer Claude Code (it answers
// "does not support this model"), so with a Claude sign-in it's offered once this file and the version above know it.
const RUNS = new Set(['claude-opus-5-6', 'claude-sonnet-5-6']);
export const signInRuns = (id) => RUNS.has(id);
