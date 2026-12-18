import { getPageMeta } from "./seo";

/** Find a tag in <head>, or add it if it's missing. */
function headTag(selector: string, create: () => HTMLElement): HTMLElement {
	const found = document.head.querySelector<HTMLElement>(selector);
	if (found) return found;
	const tag = create();
	document.head.append(tag);
	return tag;
}

/** Set <meta name="..." content="...">, or remove it when content is null. */
function setMeta(name: string, content: string | null) {
	const selector = `meta[name="${name}"]`;
	if (content === null) {
		document.head.querySelector(selector)?.remove();
		return;
	}
	headTag(selector, () => Object.assign(document.createElement("meta"), { name })).setAttribute("content", content);
}

/**
 * Make the tab's title, and the tags search engines read, match an address.
 *
 * Called from main.tsx by the router itself, not from a React component, so it
 * covers the admin pages too: they sit outside RootLayout.
 *
 * The link preview tags (og:...) aren't touched. The sites that read those
 * don't run JavaScript, so they only see what the build wrote.
 */
export function applyPageMeta(pathname: string) {
	const { title, description, canonicalUrl } = getPageMeta(pathname);
	document.title = title;
	setMeta("description", description);
	setMeta("robots", canonicalUrl ? null : "noindex");
	if (canonicalUrl) {
		headTag('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" })).setAttribute("href", canonicalUrl);
	} else {
		document.head.querySelector('link[rel="canonical"]')?.remove();
	}
}
