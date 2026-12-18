/**
 * Vite plugin: writes what search engines and link previews need, from the
 * list of pages in src/app/seo.ts.
 *
 * A single-page app normally has one index.html for every address, so every
 * page would share one title. After a build, this plugin copies the finished
 * index.html once per public page (about.html, education.html, ...) with that
 * page's own tags. Each copy still loads the same app. nginx serves
 * /about from about.html (see commoneragame-nginx.config).
 *
 * It also writes:
 *   - app.html: served for every other address (games, accounts, admin, typos),
 *     and marked "noindex" so those stay out of search results.
 *   - robots.txt and sitemap.xml.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { PUBLIC_PAGES, SITE_URL, getPageMeta, type PublicPage } from '../src/app/seo';

/**
 * The part of index.html this plugin fills in: the title, description and link
 * preview tags, from src/app/seo.ts. This note is here because HTML comments in
 * index.html are sent to visitors.
 */
const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;

const PREVIEW_IMAGE = `${SITE_URL}/og-image.png`;
const PREVIEW_IMAGE_ALT = 'Three history cards on a timeline, with the year of the middle one hidden. Which came first?';

/** Make text safe inside HTML and XML, including in attributes. */
function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Facts about the game in the format search engines read (schema.org). Homepage only. */
function gameFacts(page: PublicPage): string {
	const facts = {
		'@context': 'https://schema.org',
		'@type': ['VideoGame', 'WebApplication'],
		name: 'Common Era',
		url: `${SITE_URL}/`,
		image: PREVIEW_IMAGE,
		description: page.description,
		applicationCategory: 'GameApplication',
		operatingSystem: 'Any',
		gamePlatform: 'Web browser',
		genre: ['History', 'Trivia', 'Educational'],
		inLanguage: 'en',
		isAccessibleForFree: true,
		offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
	};
	// Escaping "<" means no text in here could ever close the <script> tag.
	return `<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>`;
}

/**
 * The link preview: the card chat apps and social sites show (Open Graph tags).
 * It's separate from search results, so private pages have one too.
 */
function previewTags(title: string, description: string): string[] {
	return [
		'<meta property="og:type" content="website" />',
		'<meta property="og:site_name" content="Common Era" />',
		`<meta property="og:title" content="${title}" />`,
		`<meta property="og:description" content="${description}" />`,
		`<meta property="og:image" content="${PREVIEW_IMAGE}" />`,
		'<meta property="og:image:width" content="1200" />',
		'<meta property="og:image:height" content="630" />',
		`<meta property="og:image:alt" content="${PREVIEW_IMAGE_ALT}" />`,
		// X uses the tags above, but needs this one to show the large image.
		'<meta name="twitter:card" content="summary_large_image" />',
	];
}

/**
 * The <head> tags for an address. Anything that isn't a public page is marked
 * "noindex", and previews like the homepage, e.g. when someone shares a game.
 */
export function renderSeoTags(pathname: string): string {
	const meta = getPageMeta(pathname);
	const page = PUBLIC_PAGES.find((p) => p.path === pathname);
	const title = escapeHtml(meta.title);
	if (!page) {
		const home = PUBLIC_PAGES[0];
		return [
			`<title>${title}</title>`,
			'<meta name="robots" content="noindex" />',
			...previewTags(escapeHtml(home.title), escapeHtml(home.description)),
		].join('\n    ');
	}
	const description = escapeHtml(page.description);
	return [
		`<title>${title}</title>`,
		`<meta name="description" content="${description}" />`,
		`<link rel="canonical" href="${meta.canonicalUrl}" />`,
		`<meta property="og:url" content="${meta.canonicalUrl}" />`,
		...previewTags(title, description),
		...(page.path === '/' ? [gameFacts(page)] : []),
	].join('\n    ');
}

/** Put an address's tags into the page shell. */
export function fillShell(html: string, pathname: string): string {
	if (!SEO_BLOCK.test(html)) throw new Error('index.html has lost its <!-- seo:start --> / <!-- seo:end --> comments.');
	// A function as the replacement, so "$" in a title isn't treated specially.
	return html.replace(SEO_BLOCK, () => `<!-- seo:start -->\n    ${renderSeoTags(pathname)}\n    <!-- seo:end -->`);
}

/** The file that serves an address: "/" is index.html, "/about" is about.html. */
function fileFor(pathname: string): string {
	return pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`;
}

/** List the public pages for search engines. */
export function renderSitemap(): string {
	const urls = PUBLIC_PAGES.map((page) => `  <url><loc>${escapeHtml(SITE_URL + page.path)}</loc></url>`);
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/**
 * Crawlers may read everything. Private pages are NOT blocked here: a crawler
 * that can't open a page never sees its "noindex", and might list it anyway.
 */
const ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;

/** The plugin. */
export function seoFiles(): Plugin {
	return {
		name: 'common-era-seo-files',
		// Runs in dev too, so the homepage's tags can be checked locally.
		transformIndexHtml: (html) => fillShell(html, '/'),
		generateBundle() {
			this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap() });
			this.emitFile({ type: 'asset', fileName: 'robots.txt', source: ROBOTS });
		},
		// writeBundle: runs once the files are on disk, so index.html already
		// names the built script and stylesheet, and the copies will too.
		writeBundle(options) {
			const dir = options.dir!;
			const shell = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
			for (const page of PUBLIC_PAGES) {
				fs.writeFileSync(path.join(dir, fileFor(page.path)), fillShell(shell, page.path));
			}
			fs.writeFileSync(path.join(dir, 'app.html'), fillShell(shell, '/app.html'));
		},
	};
}
