/**
 * What search engines and link previews are told about each page.
 *
 * Plain data and functions, with no React and no browser code, because two
 * places use it:
 *   - the BUILD (vite/seoFiles.ts) writes an HTML file for each public page,
 *     plus the sitemap. Link previews and many crawlers don't run JavaScript,
 *     so this is all they ever see.
 *   - the APP (applyPageMeta.ts) keeps the tab's title and tags right while
 *     people move between pages, when no new HTML file is loaded.
 */

/** The live site. Search engines need full addresses, even in a local build. */
export const SITE_URL = "https://commoneragame.com";

const SITE_NAME = "Common Era";

/** A page that should appear in search results. */
export interface PublicPage {
	/** Its address, starting with "/". The homepage must stay first in the list. */
	path: string;
	/** Shown as the link in search results. Google cuts it off near 60 characters. */
	title: string;
	/** Shown under the link. Google cuts it off near 160 characters. */
	description: string;
	/** The files with its text. Their last commit dates the page (vite/pageDates.ts). */
	files: string[];
}

/**
 * Every public page. ADD NEW PUBLIC PAGES HERE, and their route in
 * publicRoutes.tsx: any address not listed is kept out of search results.
 */
export const PUBLIC_PAGES: PublicPage[] = [
	{
		path: "/",
		title: "Common Era: a history timeline game",
		description: "Put historical events in order, one card at a time. A free history game for your browser, with no account needed. Which came first?",
		files: ["src/app/pages/HomePage.tsx", "src/app/content/whatsNew.ts"],
	},
	{
		path: "/new-game",
		title: `Start a history timeline game – ${SITE_NAME}`,
		description: "Choose a time period, region, topics and difficulty, then build a timeline of historical events. Free, with no account needed.",
		files: ["src/app/pages/NewGamePage.tsx"],
	},
	{
		path: "/education",
		title: `A history game for the classroom – ${SITE_NAME}`,
		description: "Use a timeline game in your history lessons. Match it to your unit and let students work out what came first. Free, with no accounts needed.",
		files: ["src/app/pages/EducationPage.tsx"],
	},
	{
		path: "/about",
		title: `About the game – ${SITE_NAME}`,
		description: "What Common Era is, how to play it, and what’s coming next for this free history timeline game.",
		files: ["src/app/pages/AboutPage.tsx"],
	},
	{
		path: "/why-ce",
		title: `What do BCE and CE mean? – ${SITE_NAME}`,
		description: "CE and BCE are the same years as AD and BC, without the religious names. Where both came from, and why our history game is called Common Era.",
		files: ["src/app/pages/WhyCePage.tsx"],
	},
	{
		path: "/contact",
		title: `Contact us – ${SITE_NAME}`,
		description: "Send us a message about Common Era, the history timeline game, or join the conversation on Discord.",
		files: ["src/app/pages/ContactPage.tsx", "src/app/components/ContactForm.tsx"],
	},
	{
		path: "/privacy",
		title: `Privacy policy – ${SITE_NAME}`,
		description: "What information Common Era collects, how we use it, and your choices.",
		files: ["src/app/pages/PrivacyPage.tsx"],
	},
	{
		path: "/terms",
		title: `Terms of service – ${SITE_NAME}`,
		description: "The terms for using Common Era, the history timeline game.",
		files: ["src/app/pages/TermsPage.tsx"],
	},
];

/** Tab titles for private pages, by the start of their address. The first match wins. */
const PRIVATE_TITLES: [prefix: string, title: string][] = [
	["/play", "Your game"],
	["/join-game", "Join a game"],
	["/sign-in", "Sign in"],
	["/account", "Your account"],
	["/my-events", "My events"],
	["/admin", "Admin"],
];

/** What one address should say about itself. */
export interface PageMeta {
	title: string;
	/** Only public pages have one. */
	description: string | null;
	/** The page's one official address, or null to keep it out of search results. */
	canonicalUrl: string | null;
}

/** Look up an address, ignoring a trailing slash ("/about/" is "/about"). */
export function getPageMeta(pathname: string): PageMeta {
	const path = pathname.replace(/\/+$/, "") || "/";
	const page = PUBLIC_PAGES.find((p) => p.path === path);
	if (page) {
		return { title: page.title, description: page.description, canonicalUrl: SITE_URL + page.path };
	}
	const name = PRIVATE_TITLES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1];
	return { title: name ? `${name} – ${SITE_NAME}` : SITE_NAME, description: null, canonicalUrl: null };
}
