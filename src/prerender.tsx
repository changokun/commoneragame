/**
 * Prerendering: turns a public page into HTML text during the build.
 *
 * WHY: the app draws its pages with JavaScript, and many crawlers, those of AI
 * assistants among them, don't run it. Without this they'd get an empty page.
 *
 * This file is never part of the app visitors load. vite/seoFiles.ts builds it
 * separately, runs it in Node, and puts the result in each page's HTML file.
 *
 * WHAT IS IN THE HTML: the page's first render. Effects (useEffect) don't run
 * here, so anything that comes from the API or localStorage is still in its
 * "loading" or empty state.
 *
 * IN THE BROWSER, main.tsx still uses createRoot(), which replaces this HTML
 * with the live app in one step. The alternative, hydrateRoot(), would keep
 * the HTML and attach to it, but then the first render must match it exactly,
 * and ours can't: a signed-in player's header shows their name, for example.
 */
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import { RootLayout } from "./app/components/RootLayout";
import { PUBLIC_ROUTES } from "./app/publicRoutes";
import { SITE_URL } from "./app/seo";

const handler = createStaticHandler([{ path: "/", Component: RootLayout, children: PUBLIC_ROUTES }]);

/**
 * Render one public page, with its header and footer.
 *
 * @param pathname - e.g. "/about"
 * @returns the HTML that belongs inside <div id="root">
 */
export async function renderPage(pathname: string): Promise<string> {
	// The static handler is React Router without a browser: it works out which
	// route an address belongs to. A Response would mean a redirect.
	const context = await handler.query(new Request(SITE_URL + pathname));
	if (context instanceof Response || context.statusCode !== 200) {
		throw new Error(`Can't prerender ${pathname}: it isn't in src/app/publicRoutes.tsx.`);
	}
	const router = createStaticRouter(handler.dataRoutes, context);
	// hydrate={false}: leaves out a script that only hydrateRoot() would need.
	const html = renderToString(<StaticRouterProvider router={router} context={context} hydrate={false} />);
	// Every page has one <h1>. If it's missing, the page crashed or came out
	// empty, and the build should stop rather than publish that.
	if (!html.includes("<h1")) throw new Error(`Prerendering ${pathname} gave a page without an <h1>.`);
	return html;
}
