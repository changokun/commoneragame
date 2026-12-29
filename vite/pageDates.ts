/**
 * When each public page last changed, for the sitemap and for the facts
 * search engines read. It comes from git, like the version in the footer
 * (appVersion.ts), so nobody has to remember to update a date.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { PublicPage } from '../src/app/seo';

/**
 * The date of the last commit that touched a page's own files.
 *
 * @returns e.g. "2026-12-29", or null where git can't say. The date is then
 *          left out: no date is better than a wrong one.
 */
export function lastChanged(page: PublicPage): string | null {
	try {
		// %cs = the commit's date as YYYY-MM-DD. "--" separates it from file names.
		const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...page.files], {
			cwd: path.resolve(__dirname, '..'),
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		}).trim();
		return date || null;
	} catch {
		return null;
	}
}
