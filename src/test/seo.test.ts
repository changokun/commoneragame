/** Titles, descriptions and the files search engines read. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { RouteObject } from 'react-router';
import { fillShell, renderSitemap } from '../../vite/seoFiles';
import { applyPageMeta } from '../app/applyPageMeta';
import { PUBLIC_PAGES, getPageMeta } from '../app/seo';
import { router } from '../app/routes';

const SHELL = '<head><!-- seo:start --><!-- seo:end --><script src="/app.js"></script></head>';

describe('the list of public pages', () => {
	it.each(PUBLIC_PAGES)('$path has its own title and description of a sensible length', (page) => {
		expect(page.title.length).toBeLessThanOrEqual(60);
		expect(page.description.length).toBeLessThanOrEqual(160);
		expect(PUBLIC_PAGES.filter((p) => p.title === page.title || p.description === page.description)).toHaveLength(1);
	});

	it('only names pages that exist', () => {
		const children = router.routes.find((r: RouteObject) => r.path === '/')!.children!;
		const paths = children.map((r: RouteObject) => (r.index ? '/' : `/${r.path}`));
		for (const page of PUBLIC_PAGES) expect(paths).toContain(page.path);
	});
});

describe('the built files', () => {
	it('gives a public page its own tags and keeps the app', () => {
		const html = fillShell(SHELL, '/education');
		expect(html).toContain('<title>A history game for the classroom – Common Era</title>');
		expect(html).toContain('<link rel="canonical" href="https://commoneragame.com/education" />');
		expect(html).toContain('og:image');
		expect(html).toContain('/app.js');
		expect(html).not.toContain('noindex');
	});

	it('marks every other page noindex, but still gives shared links a preview', () => {
		const html = fillShell(SHELL, '/app.html');
		expect(html).toContain('noindex');
		expect(html).not.toContain('canonical');
		expect(html).toContain('og:image');
	});

	it('writes valid game facts on the homepage only', () => {
		const json = fillShell(SHELL, '/').match(/ld\+json">(.*?)<\/script>/)![1];
		expect(JSON.parse(json).name).toBe('Common Era');
		expect(fillShell(SHELL, '/about')).not.toContain('ld+json');
	});

	it('lists public pages, and no private ones, in the sitemap', () => {
		const sitemap = renderSitemap();
		expect(sitemap.match(/<loc>/g)).toHaveLength(PUBLIC_PAGES.length);
		expect(sitemap).not.toMatch(/play|admin|account/);
	});
});

describe('moving between pages in the app', () => {
	beforeEach(() => {
		document.head.innerHTML = '';
	});

	it('switches to noindex on a private page and back again', () => {
		applyPageMeta('/about/');
		expect(document.title).toBe('About the game – Common Era');
		expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://commoneragame.com/about');

		applyPageMeta('/admin/events');
		expect(document.title).toBe('Admin – Common Era');
		expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
		expect(document.querySelector('link[rel="canonical"]')).toBeNull();

		applyPageMeta('/');
		expect(document.querySelector('meta[name="robots"]')).toBeNull();
	});

	it('keeps unknown addresses out of search', () => {
		expect(getPageMeta('/no-such-page')).toEqual({ title: 'Common Era', description: null, canonicalUrl: null });
	});
});
