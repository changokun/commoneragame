/**
 * Vite plugin: writes what search engines and link previews need, from the
 * list of pages in src/app/seo.ts.
 *
 * A single-page app normally has one index.html for every address, so every
 * page would share one title. After a build, this plugin copies the finished
 * index.html once per public page (about.html, education.html, ...) with that
 * page's own tags and its text. Each copy still loads the same app. nginx
 * serves /about from about.html (see commoneragame-nginx.config).
 *
 * The text comes from src/prerender.tsx, which needs a second, small build:
 * Node can't run the app's TypeScript and "@/..." imports as they are.
 *
 * It also writes:
 *   - app.html: served for every other address (games, accounts, admin, typos),
 *     and marked "noindex" so those stay out of search results. It has no text.
 *   - robots.txt and sitemap.xml.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin, ResolvedConfig } from 'vite';
import { lastChanged } from './pageDates';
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

/** Who makes the game, in schema.org's terms. The About page says the same. */
const MAKER = { '@type': 'Person', name: 'Alex Brown', url: `${SITE_URL}/about` };

/** The day the "Why CE?" page went live. */
const WHY_CE_PUBLISHED = '2026-12-18';

/** Facts about the game, for the homepage. */
function gameFacts(page: PublicPage): object {
	return {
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
		author: MAKER,
	};
}

/** Facts about the "Why CE?" page, the site's one article. */
function articleFacts(page: PublicPage): object {
	return {
		'@context': 'https://schema.org',
		'@type': 'Article',
		headline: 'What do BCE and CE mean?',
		description: page.description,
		image: PREVIEW_IMAGE,
		mainEntityOfPage: SITE_URL + page.path,
		inLanguage: 'en',
		author: MAKER,
		datePublished: WHY_CE_PUBLISHED,
		// JSON.stringify leaves out undefined values.
		dateModified: lastChanged(page) ?? undefined,
	};
}

/** The pages with facts in the format search engines read (schema.org). */
const PAGE_FACTS: Record<string, (page: PublicPage) => object> = {
	'/': gameFacts,
	'/why-ce': articleFacts,
};

/** A page's facts as a tag for its <head>; an empty list if it has none. */
function factsTag(page: PublicPage): string[] {
	const facts = PAGE_FACTS[page.path]?.(page);
	if (!facts) return [];
	// Escaping "<" means no text in here could ever close the <script> tag.
	return [`<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>`];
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
		...factsTag(page),
	].join('\n    ');
}

/** Put an address's tags into the page shell. */
export function fillShell(html: string, pathname: string): string {
	if (!SEO_BLOCK.test(html)) throw new Error('index.html has lost its <!-- seo:start --> / <!-- seo:end --> comments.');
	// A function as the replacement, so "$" in a title isn't treated specially.
	return html.replace(SEO_BLOCK, () => `<!-- seo:start -->\n    ${renderSeoTags(pathname)}\n    <!-- seo:end -->`);
}

/** The element the app draws itself in, as index.html has it. */
const EMPTY_ROOT = '<div id="root"></div>';

/** Put a page's prerendered HTML where the app will later draw itself. */
export function fillRoot(html: string, content: string): string {
	if (!html.includes(EMPTY_ROOT)) throw new Error(`index.html has lost its ${EMPTY_ROOT}.`);
	return html.replace(EMPTY_ROOT, () => `<div id="root">${content}</div>`);
}

/**
 * Build src/prerender.tsx for Node and load it.
 *
 * It uses the same vite.config.ts, so settings, the version in the footer and
 * image addresses are the same as in the app.
 */
async function loadPrerenderer(config: ResolvedConfig): Promise<(pathname: string) => Promise<string>> {
	// Inside node_modules, so the built file finds React and the other packages,
	// and git ignores it.
	const outDir = path.join(config.root, 'node_modules/.cache/common-era-prerender');
	// Loaded here, not at the top: the tests import this file too, and Vite
	// itself can't run in their fake browser.
	const { build } = await import('vite');
	await build({
		root: config.root,
		configFile: config.configFile,
		mode: config.mode,
		logLevel: 'warn',
		build: {
			ssr: 'src/prerender.tsx',
			outDir,
			emptyOutDir: true,
			copyPublicDir: false,
			rollupOptions: { output: { entryFileNames: 'prerender.mjs' } },
		},
	});
	const file = pathToFileURL(path.join(outDir, 'prerender.mjs')).href;
	// Node keeps imported files in memory. The changing "?..." makes it load
	// the new one when one process builds more than once.
	const { renderPage } = await import(`${file}?${Date.now()}`);
	return renderPage;
}

/** The file that serves an address: "/" is index.html, "/about" is about.html. */
function fileFor(pathname: string): string {
	return pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`;
}

/** List the public pages for search engines, with the day each last changed. */
export function renderSitemap(): string {
	const urls = PUBLIC_PAGES.map((page) => {
		const date = lastChanged(page);
		return `  <url><loc>${escapeHtml(SITE_URL + page.path)}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
	});
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/**
 * Crawlers may read everything. Private pages are NOT blocked here: a crawler
 * that can't open a page never sees its "noindex", and might list it anyway.
 */
const ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;

/** The plugin. */
export function seoFiles(): Plugin {
	let config: ResolvedConfig;
	return {
		name: 'common-era-seo-files',
		// Not in the second build (see loadPrerenderer), which would otherwise
		// start a third one, and so on.
		apply: (_config, { isSsrBuild }) => !isSsrBuild,
		configResolved(resolved) {
			config = resolved;
		},
		// Runs in dev too, so the homepage's tags can be checked locally.
		transformIndexHtml: (html) => fillShell(html, '/'),
		generateBundle() {
			this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap() });
			this.emitFile({ type: 'asset', fileName: 'robots.txt', source: ROBOTS });
		},
		// writeBundle: runs once the files are on disk, so index.html already
		// names the built script and stylesheet, and the copies will too.
		async writeBundle(options) {
			const dir = options.dir!;
			const shell = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
			const renderPage = await loadPrerenderer(config);
			for (const page of PUBLIC_PAGES) {
				const html = fillRoot(fillShell(shell, page.path), await renderPage(page.path));
				fs.writeFileSync(path.join(dir, fileFor(page.path)), html);
			}
			fs.writeFileSync(path.join(dir, 'app.html'), fillShell(shell, '/app.html'));
		},
	};
}
