/**
 * Tests for who may play on the play page: the owner plays with their token,
 * others watch, and an owner who was signed out can sign in again.
 * fetch is a small fake API with one game that belongs to the account p1.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };
const events = ["e1", "e2", "e3"].map((_id, i) => ({ _id, title: `Event ${i + 1}`, date: `19${i}0-01-01T00:00:00.000Z`, tags: [] }));
const game = {
	_id: "g1", gameMode: "collaborative", deviceMode: "single",
	settings: { targetScore: 10, strikeLimit: 3, mistakeMode: "permanent" },
	players: [{ _id: "p1", username: "Ada" }],
	state: { state: "underway", timelineCollaborative: ["e1", "e2"], incorrectCardStack: [], limbo: null, currentTurn: 0, mistakeCount: 0 },
	remainingEventCount: 5,
};

/** Every request, as "METHOD /path token". */
let calls: string[];
/** Set to true to make the API reject the account's token as expired. */
let expired: boolean;

function fakeApi() {
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const path = new URL(url).pathname.replace(/^\/common-era/, "");
		const token = new Headers(init?.headers).get("Authorization")?.replace("Bearer ", "") ?? "none";
		calls.push(`${init?.method ?? "GET"} ${path} ${token}`);
		const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
		if (path === "/auth/anonymous") return json(200, { token: "ANON", playerId: "anon" });
		if (token === "T" && expired) return json(401, { message: "Token expired" });
		if (path === "/auth/me") return json(200, { account: token === "T" ? account : null });
		if (path === "/games/g1") return json(200, game);
		if (path === "/events") return json(200, { events });
		if (path === "/games/g1/draw") return token === "T" ? json(200, events[2]) : json(403, { code: "NOT_YOUR_GAME", message: "No" });
		return json(404, {});
	}));
}

/** Shows the address, to see where the sign-in button leads. */
function Address() {
	const { pathname, search } = useLocation();
	return <p>{`at ${pathname}${search}`}</p>;
}

/** Render with fresh modules (auth and account remember things per page load). */
async function open(address = "/play/g1") {
	vi.resetModules();
	const { PlayPage } = await import("./PlayPage");
	render(
		<MemoryRouter initialEntries={[address]}>
			<Routes>
				<Route path="/play/:gameId?" element={<PlayPage />} />
				<Route path="*" element={<Address />} />
			</Routes>
		</MemoryRouter>,
	);
}
const signIn = () => {
	localStorage.setItem("CE-JWT", "T");
	localStorage.setItem("CE-PlayerId", "p1");
	localStorage.setItem("CE-account", JSON.stringify(account));
};
const DIALOG = "Sign in to keep playing";

beforeEach(() => {
	localStorage.clear();
	calls = [];
	expired = false;
	fakeApi();
	for (const method of ["log", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
});

describe("PlayPage", () => {
	it("lets the signed-in owner play, and draws with their token", async () => {
		signIn();
		await open();
		expect(await screen.findByText("Your turn")).toBeInTheDocument();
		expect(localStorage.getItem("CE-currentGameId")).toBe("g1");
		fireEvent.click(screen.getAllByRole("button", { name: /draw/i })[0]);
		await waitFor(() => expect(calls).toContain("GET /games/g1/draw T"));
	});

	it("shows anyone else the game as a spectator, and doesn't offer to resume it", async () => {
		await open();
		expect(await screen.findByText("Ada’s turn (Spectating)")).toBeInTheDocument();
		expect(screen.queryByText(DIALOG)).not.toBeInTheDocument();
		expect(localStorage.getItem("CE-currentGameId")).toBeNull();
	});

	it("has the account link in its header: the way to sign in and come back, or the username", async () => {
		await open();
		expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fplay%2Fg1");
		cleanup();
		signIn();
		await open();
		expect(await screen.findByRole("link", { name: "Ada" })).toHaveAttribute("href", "/account");
	});

	it("asks the owner to sign in again when the token expired before the page opened", async () => {
		signIn();
		expired = true;
		await open();
		expect(await screen.findByText(DIALOG)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
		expect(await screen.findByText("at /sign-in?next=/play/g1")).toBeInTheDocument();
	});

	it("asks the owner to sign in again when the token expires while playing", async () => {
		signIn();
		await open();
		await screen.findByText("Your turn");
		expired = true;
		fireEvent.click(screen.getAllByRole("button", { name: /draw/i })[0]);
		expect(await screen.findByText(DIALOG)).toBeInTheDocument();
	});

	it("notices a sign-out, and lets the player just watch", async () => {
		signIn();
		await open();
		await screen.findByText("Your turn");
		const { signOut } = await import("../services/account");
		act(() => signOut());
		fireEvent.click(await screen.findByRole("button", { name: "Just watch" }));
		await waitFor(() => expect(screen.queryByText(DIALOG)).not.toBeInTheDocument());
		expect(await screen.findByText("Ada’s turn (Spectating)")).toBeInTheDocument();
	});

	it("sends a player without a game to the home page", async () => {
		await open("/play");
		expect(await screen.findByText("at /")).toBeInTheDocument();
	});

	it("opens the saved game when the address has none", async () => {
		signIn();
		localStorage.setItem("CE-currentGameId", "g1");
		await open("/play");
		expect(await screen.findByText("Your turn")).toBeInTheDocument();
	});

	it("leads from a game that's gone to the home page", async () => {
		await open("/play/gone");
		fireEvent.click(await screen.findByRole("button", { name: "Carry on…" }));
		expect(await screen.findByText("at /")).toBeInTheDocument();
	});
});
