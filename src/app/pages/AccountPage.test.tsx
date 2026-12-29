/**
 * Tests for the account page: who sees it, and where Sign out leads.
 * The account comes from localStorage (as after a real sign-in); fetch is
 * stubbed so the page's background account check does nothing.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };

/** A fresh page module (the account service caches what it read). */
async function renderPage() {
	vi.resetModules();
	const { AccountPage } = await import("./AccountPage");
	render(
		<MemoryRouter initialEntries={["/account"]}>
			<Routes>
				<Route path="/account" element={<AccountPage />} />
				<Route path="/sign-in" element={<p>Sign-in page</p>} />
				<Route path="/" element={<p>Home page</p>} />
				<Route path="/my-events/new" element={<p>Add event page</p>} />
			</Routes>
		</MemoryRouter>,
	);
}

describe("AccountPage", () => {
	beforeEach(() => {
		localStorage.clear();
		vi.stubGlobal("fetch", vi.fn(async () => {
			// One answer for every route: each caller reads only its own field.
			const events = [{ status: "published" }, { status: "pending" }, { status: "published" }];
			return new Response(JSON.stringify({ account, events, keys: [] }), { status: 200 });
		}));
	});

	it("sends signed-out visitors to sign in", async () => {
		await renderPage();
		expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
	});

	it("shows the account, and Sign out goes home (not to sign-in)", async () => {
		localStorage.setItem("CE-JWT", "T");
		localStorage.setItem("CE-PlayerId", "p1");
		localStorage.setItem("CE-account", JSON.stringify(account));
		await renderPage();
		expect(screen.getByText("ada@example.com")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
		expect(await screen.findByText("Home page")).toBeInTheDocument();
		expect(localStorage.getItem("CE-account")).toBeNull();
	});

	it("sums up the events the player added", async () => {
		localStorage.setItem("CE-JWT", "T");
		localStorage.setItem("CE-PlayerId", "p1");
		localStorage.setItem("CE-account", JSON.stringify(account));
		await renderPage();
		expect(screen.getByRole("heading", { name: "Events you added" })).toBeInTheDocument();
		expect(await screen.findByText("You have 1 event under review and 2 events published.")).toBeInTheDocument();
	});

	it("links to the page for adding one event by hand", async () => {
		localStorage.setItem("CE-JWT", "T");
		localStorage.setItem("CE-PlayerId", "p1");
		localStorage.setItem("CE-account", JSON.stringify(account));
		await renderPage();
		fireEvent.click(screen.getByRole("link", { name: "Add an event" }));
		expect(await screen.findByText("Add event page")).toBeInTheDocument();
	});
});
