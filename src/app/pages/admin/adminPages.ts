/** One admin section, as linked from the dashboard and the admin navigation. */
export interface AdminPageLink {
	name: string;
	path: string;
}

/**
 * The admin sections, in the order they're listed. AdminPage (the dashboard)
 * and AdminNav (the links at the top of each page) both use this list, so a
 * new admin page only has to be added here.
 */
export const ADMIN_PAGES: AdminPageLink[] = [
	{ name: "Tags", path: "/admin/tags" },
	{ name: "Events", path: "/admin/events" },
	{ name: "Presets", path: "/admin/presets" },
	{ name: "Usage stats", path: "/admin/stats" },
];
