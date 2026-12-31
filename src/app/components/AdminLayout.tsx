import { Outlet } from "react-router";
import { AdminAuthWrapper } from "./AdminAuthWrapper";
import { AdminNav } from "./AdminNav";

/**
 * AdminLayout - what every signed-in admin page shares: the login check and
 * the navigation at the top.
 *
 * It's a "layout route" in routes.tsx, like RootLayout for the player pages:
 * the admin pages are its children, and the router puts the one that matches
 * the address where <Outlet /> is. The navigation is therefore there on every
 * page, also while a page loads or shows an error, and pages don't add it.
 *
 * @returns The navigation with the current admin page below it
 */
export function AdminLayout() {
	return (
		<AdminAuthWrapper>
			<div className="px-8 pt-4">
				<AdminNav />
			</div>
			<Outlet />
		</AdminAuthWrapper>
	);
}
