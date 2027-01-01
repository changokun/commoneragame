/** Every admin route, through the real route list: the navigation is on each page, and only for admins. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

it("logs out from the navigation", async () => {
	localStorage.setItem("CE-Admin-Token", "T");
	const memory = open("/admin");
	fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
	expect(await screen.findByLabelText("Password")).toBeInTheDocument();
	expect(memory.state.location.pathname).toBe("/admin/login");
	expect(localStorage.getItem("CE-Admin-Token")).toBeNull();
});

describe("an expired or invalid admin token", () => {
	beforeEach(() => {
		localStorage.setItem("CE-Admin-Token", "OLD");
		vi.stubGlobal("alert", vi.fn());
		// An API that refuses the token, as its requireAdmin does
		vi.stubGlobal("fetch", vi.fn(async () =>
			new Response(JSON.stringify({ message: "Admin authentication failed" }), { status: 401 })
		));
	});

	// The pages that load something from an admin route when they open
	it.each([
		"/admin/tags",
		"/admin/tags/edit/1",
		"/admin/events",
		"/admin/events/edit/1",
		"/admin/presets",
		"/admin/presets/edit/1",
		"/admin/stats",
	])("%s goes to the login page, without an error message", async (address) => {
		const memory = open(address);
		await waitFor(() => expect(memory.state.location.pathname).toBe("/admin/login"));
		expect(await screen.findByLabelText("Password")).toBeInTheDocument();
		expect(localStorage.getItem("CE-Admin-Token")).toBeNull();
		expect(window.alert).not.toHaveBeenCalled();
	});

	it("returns to the same address, query string included, after logging in", async () => {
		const memory = open("/admin/tags?q=war");
		fireEvent.change(await screen.findByLabelText("Username"), { target: { value: "a" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "b" } });
		// From here on the API answers nothing, so the tags page stays open.
		vi.stubGlobal("fetch", vi.fn((url: string) =>
			url.endsWith("/admin/login")
				? Promise.resolve(new Response(JSON.stringify({ token: "NEW", user: {} })))
				: new Promise(() => {})
		));
		fireEvent.click(screen.getByRole("button", { name: "Login" }));
		await waitFor(() => expect(memory.state.location.pathname).toBe("/admin/tags"));
		expect(memory.state.location.search).toBe("?q=war");
	});
});
