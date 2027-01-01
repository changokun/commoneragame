/** The header's account link, signed out and signed in. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };

/** Render with a fresh account service, which reads localStorage once per page load. */
async function open(returnTo?: string) {
	vi.resetModules();
	const { AccountLink } = await import("./AccountLink");
	render(<MemoryRouter><AccountLink returnTo={returnTo} /></MemoryRouter>);
}

beforeEach(() => localStorage.clear());

describe("AccountLink", () => {
	it("offers to sign in", async () => {
		await open();
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
	});

	it("asks the sign-in page to come back to the given page", async () => {
		await open("/play/g1");
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fplay%2Fg1");
	});

	it("shows the username, linking to the account page", async () => {
		localStorage.setItem("CE-account", JSON.stringify(account));
		await open("/play/g1");
		expect(screen.getByRole("link", { name: "Ada" })).toHaveAttribute("href", "/account");
	});
});
