/**
 * Vite plugin: serves the guides for AI assistants (`ai-guides/`) at the
 * site's root, as /llms.txt and /contribute.md, with the API's address
 * filled in.
 *
 * Why a plugin and not public/: the guide must name the API, and that
 * differs between a local dev setup and the live site. The plugin fills in
 * VITE_API_URL, the same value the game itself uses, so the guide always
 * matches the build.
 *   - `npm run dev`: served by a dev-server middleware.
 *   - `npm run build`: written into dist/ next to index.html.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/** The guides, by the path they're served at, and their content type. */
export const AI_GUIDES: Record<string, string> = {
	'llms.txt': 'text/plain; charset=utf-8',
	'contribute.md': 'text/markdown; charset=utf-8',
};

const GUIDE_DIR = path.resolve(__dirname, '../ai-guides');

/**
 * Fill in a guide's placeholders. `{{API_URL}}` becomes the API's base URL
 * (without a trailing slash).
 */
export function renderGuide(template: string, apiUrl: string): string {
	return template.split('{{API_URL}}').join(apiUrl.replace(/\/+$/, ''));
}

/** The plugin. `apiUrl` is VITE_API_URL for this mode. */
export function aiGuides(apiUrl: string): Plugin {
	const read = (name: string) => renderGuide(fs.readFileSync(path.join(GUIDE_DIR, name), 'utf8'), apiUrl);
	return {
		name: 'common-era-ai-guides',
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const name = (req.url || '').split('?')[0].replace(/^\//, '');
				if (!(name in AI_GUIDES)) return next();
				res.setHeader('Content-Type', AI_GUIDES[name]);
				res.end(read(name));
			});
		},
		generateBundle() {
			for (const name of Object.keys(AI_GUIDES)) {
				this.emitFile({ type: 'asset', fileName: name, source: read(name) });
			}
		},
	};
}
