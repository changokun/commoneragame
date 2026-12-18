/**
 * The version shown in the footer, worked out from git when the site is
 * built: the commit's date and short hash, e.g. "2026.12.18 · 9fa9a5a".
 *
 * Why not tags or package.json's version: those need someone to remember to
 * change them. The commit is always right, the date says how old a build is,
 * and `git show 9fa9a5a` finds exactly the code that is live.
 *
 * A "+" at the end means the build included edits that weren't committed, so
 * the hash alone doesn't describe it.
 */
import { execFileSync } from 'node:child_process';

/** Run git in this repo and return what it prints. */
function git(...args: string[]): string {
	return execFileSync('git', args, {
		cwd: __dirname,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
	}).trim();
}

/** This checkout's version, or "unknown" where git can't say (no .git). */
export function appVersion(): string {
	try {
		const commit = git('show', '-s', '--date=format:%Y.%m.%d', '--format=%cd · %h', 'HEAD');
		const hasEdits = git('status', '--porcelain') !== '';
		return hasEdits ? `${commit}+` : commit;
	} catch {
		// A missing version is no reason to fail a build.
		return 'unknown';
	}
}
