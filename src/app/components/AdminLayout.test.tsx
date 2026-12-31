/** Every admin route, through the real route list: the navigation is on each page, and only for admins. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { router } from "../routes";

beforeEach(() => {
	localStorage.clear();
	window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom has none
	// The API never answers: the navigation must be there while pages load.
	vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});

/** Open an address with the app's own routes, in memory. */
function open(address: string) {
	const memory = createMemoryRouter(router.routes, { initialEntries: [address] });
	render(<RouterProvider router={memory} />);
	return memory;
}

describe("admin pages", () => {
	it.each([
		["/admin", "Admin"],
		["/admin/tags", "Tags"],
		["/admin/tags/edit/1", "Tags"],
		["/admin/events", "Events"],
		["/admin/events/edit/1", "Events"],
		["/admin/presets", "Presets"],
		["/admin/presets/new", "Presets"],
		["/admin/presets/edit/1", "Presets"],
		["/admin/stats", "Usage stats"],
	])("%s has the navigation, with %s marked", async (address, section) => {
		localStorage.setItem("CE-Admin-Token", "T");
		open(address);
		expect(await screen.findAllByRole("navigation", { name: "Admin" })).toHaveLength(1);
		expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(section);
	});

	it("sends a visitor without a token to the login page, which has no navigation", async () => {
		const memory = open("/admin/events/edit/1");
		await waitFor(() => expect(memory.state.location.pathname).toBe("/admin/login"));
		expect(await screen.findByLabelText("Password")).toBeInTheDocument();
		expect(screen.queryByRole("navigation", { name: "Admin" })).not.toBeInTheDocument();
	});
});
