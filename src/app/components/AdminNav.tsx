import { NavLink } from "react-router";
import { ExternalLink } from "lucide-react";
import { ADMIN_PAGES } from "../pages/admin/adminPages";

/**
 * AdminNav - the row of links at the top of the admin pages.
 *
 * It takes no props: the links come from ADMIN_PAGES, and NavLink works out
 * from the address which one is the current page.
 *
 * @returns A nav with the admin pages, and the main page in a new tab
 */
export function AdminNav() {
	return (
		// aria-label: names this nav for screen readers, which list a page's navs.
		<nav aria-label="Admin" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b pb-3 mb-6 text-sm">
			{[{ name: "Admin", path: "/admin" }, ...ADMIN_PAGES].map((page) => (
				// NavLink is a Link that knows whether it points at the current page.
				// It then sets aria-current="page", which the aria-[current=page]
				// classes style. `end`: only an exact match counts, or "/admin" would
				// be current on every admin page.
				<NavLink
					key={page.path}
					to={page.path}
					end
					className="py-1 text-muted-foreground hover:underline aria-[current=page]:font-medium aria-[current=page]:text-foreground"
				>
					{page.name}
				</NavLink>
			))}
			{/* A plain <a>, not a Link: a new tab loads the site from scratch, so
			    there's no in-app navigation for the router to do. */}
			<a
				href="/"
				target="_blank"
				rel="noopener noreferrer"
				className="ml-auto inline-flex items-center gap-1 py-1 text-muted-foreground hover:underline"
			>
				Main page{" "}
				<ExternalLink className="size-3.5" aria-hidden="true" />
				<span className="sr-only">(opens in a new tab)</span>
			</a>
		</nav>
	);
}
