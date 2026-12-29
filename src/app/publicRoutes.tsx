/**
 * The routes of the public pages: the ones search engines may list.
 *
 * They have their own file because two places use them: the app (routes.tsx)
 * and the build, which writes each page's text into its HTML file
 * (src/prerender.tsx). The build runs in Node, without a browser, so it can't
 * import routes.tsx: that creates the browser's router straight away.
 *
 * Adding a public page: add it here AND to PUBLIC_PAGES in seo.ts. The page's
 * first render must work without a browser: read localStorage, `window` and
 * the API in useEffect or event handlers, which don't run during the build.
 */
import type { RouteObject } from "react-router";
import { AboutPage } from "./pages/AboutPage";
import { ContactPage } from "./pages/ContactPage";
import { EducationPage } from "./pages/EducationPage";
import { HomePage } from "./pages/HomePage";
import { NewGamePage } from "./pages/NewGamePage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { TermsPage } from "./pages/TermsPage";
import { WhyCePage } from "./pages/WhyCePage";

/** Children of RootLayout, which gives them the header and footer. */
export const PUBLIC_ROUTES: RouteObject[] = [
	{ index: true, Component: HomePage },
	{ path: "new-game", Component: NewGamePage },
	{ path: "about", Component: AboutPage },
	{ path: "why-ce", Component: WhyCePage },
	{ path: "education", Component: EducationPage },
	{ path: "privacy", Component: PrivacyPage },
	{ path: "terms", Component: TermsPage },
	{ path: "contact", Component: ContactPage },
];
