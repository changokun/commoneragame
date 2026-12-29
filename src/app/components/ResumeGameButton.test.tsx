/** Tests for "Resume Current Game": the browser's game, or the account's. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };

/** Render with fresh modules (the account service caches what it read). */
async function show(status = 200, body: unknown = {}) {
	vi.resetModules();
	const mock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
	vi.stubGlobal("fetch", mock);
	const { ResumeGameButton } = await import("./ResumeGameButton");
	render(<MemoryRouter><ResumeGameButton /></MemoryRouter>);
	return mock;
}
const signIn = () => {
	localStorage.setItem("CE-JWT", "T");
	localStorage.setItem("CE-PlayerId", "p1");
	localStorage.setItem("CE-account", JSON.stringify(account));
};

beforeEach(() => {
	localStorage.clear();
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("ResumeGameButton", () => {
	it("offers an anonymous player the browser's game, without asking the API", async () => {
		localStorage.setItem("CE-currentGameId", "saved");
		const mock = await show();
		expect(screen.getByRole("link")).toHaveAttribute("href", "/play/saved");
		expect(mock).not.toHaveBeenCalled();
	});

	it("offers a signed-in player the account's game, from any device", async () => {
		signIn();
		await show(200, { gameId: "elsewhere" });
		expect(await screen.findByRole("link")).toHaveAttribute("href", "/play/elsewhere");
	});

	it("offers nothing when the account has no unfinished game", async () => {
		signIn();
		localStorage.setItem("CE-currentGameId", "finished-elsewhere");
		await show(200, { gameId: null });
		await waitFor(() => expect(screen.queryByRole("link")).not.toBeInTheDocument());
	});

	it("falls back to the browser's game when the API can't say", async () => {
		signIn();
		localStorage.setItem("CE-currentGameId", "saved");
		const mock = await show(404);
		await waitFor(() => expect(mock).toHaveBeenCalled());
		expect(screen.getByRole("link")).toHaveAttribute("href", "/play/saved");
	});

	it("disappears on sign-out", async () => {
		signIn();
		await show(200, { gameId: "mine" });
		await screen.findByRole("link");
		localStorage.setItem("CE-currentGameId", "mine");
		const { signOut } = await import("../services/account");
		act(() => signOut());
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
		expect(localStorage.getItem("CE-currentGameId")).toBeNull();
	});
});
