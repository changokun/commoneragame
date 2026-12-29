// @vitest-environment node
/**
 * The text the build writes into the public pages' HTML files.
 *
 * The line at the top runs these tests without the fake browser (jsdom) the
 * others use, because the build has none either: a page that reads `window` or
 * localStorage while rendering fails here, as it would in the build.
 */
import { describe, expect, it } from 'vitest';
import { fillRoot } from '../../vite/seoFiles';
import { PUBLIC_PAGES } from '../app/seo';
import { renderPage } from '../prerender';

describe('prerendered pages', () => {
	it('runs without a browser, like the build', () => {
		expect(typeof window).toBe('undefined');
	});

	it.each(PUBLIC_PAGES)('$path renders without a browser, with one <h1> and the footer links', async ({ path }) => {
		const html = await renderPage(path);
		expect(html.match(/<h1/g)).toHaveLength(1);
		expect(html).toContain('href="/education"');
	});

	it('includes what the page says', async () => {
		expect(await renderPage('/why-ce')).toContain('Before the Common Era');
	});

	it('leaves the contact form to the app, so nobody can send it too early', async () => {
		expect(await renderPage('/contact')).not.toMatch(/<form|<input/);
	});

	it('refuses an address that is not a public page', async () => {
		await expect(renderPage('/account')).rejects.toThrow('/account');
	});
});

describe('fillRoot', () => {
	it('puts the text inside #root, "$" included', () => {
		expect(fillRoot('<body><div id="root"></div></body>', '<p>$& $1</p>')).toBe('<body><div id="root"><p>$& $1</p></div></body>');
	});

	it('stops the build if index.html has no empty #root', () => {
		expect(() => fillRoot('<body></body>', 'x')).toThrow('root');
	});
});
