/**
 * Tests for joining a game on several devices: the code form, taking a seat as a
 * guest, the host's controls, and going to play when the game starts. fetch is
 * a small fake API, and FakeWebSocket plays its live updates.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { FakeWebSocket } from "../../test/fakeWebSocket";

const host = { name: "Ada", player: "a", isGuest: true };
const sam = { name: "Sam", player: "s", isGuest: true };
const make = (seats: { name: string; player: string }[], state = "lobby", updatedAt = "2027-01-01T00:00:00Z") => ({
	_id: "g1", gameMode: "collaborative", deviceMode: "multiple", inviteHash: 123456789, updatedAt, seats,
	players: seats.map((seat) => ({ _id: seat.player, username: seat.name })),
	settings: { targetScore: 10, strikeLimit: 3 }, state: { state, currentTurn: 0 },
});

let calls: string[];
/** What the API answers, by "METHOD /path". */
let routes: Record<string, [number, unknown]>;

beforeEach(() => {
	localStorage.clear();
	calls = [];
	routes = { "GET /invites/123456789": [200, make([host])], "POST /auth/anonymous": [200, { token: "ANON", playerId: "anon" }] };
	FakeWebSocket.all = [];
	vi.stubGlobal("WebSocket", FakeWebSocket);
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const key = `${init?.method ?? "GET"} ${new URL(url).pathname.replace(/^\/common-era/, "")}`;
		calls.push(`${key} ${init?.body ?? ""}`.trim());
		if (key === "GET /auth/me") return new Response(JSON.stringify({ account: null }));
		const [status, body] = routes[key] ?? [404, { message: "We can’t find a game with this code." }];
		return new Response(JSON.stringify(body), { status });
	}));
});

function Address() {
	return <p>{`at ${useLocation().pathname}`}</p>;
}
async function open(address = "/join-game/123456789") {
	vi.resetModules();
	const { JoinGamePage } = await import("./JoinGamePage");
	render(
		<MemoryRouter initialEntries={[address]}>
			<Routes>
				<Route path="/join-game/:code?" element={<JoinGamePage />} />
				<Route path="*" element={<Address />} />
			</Routes>
		</MemoryRouter>,
	);
}
const beGuest = (id: string, name: string) => {
	localStorage.setItem("CE-JWT", `T-${id}`);
	localStorage.setItem("CE-PlayerId", id);
	localStorage.setItem("CE-guest", name);
};

describe("JoinGamePage", () => {
	it("takes a code with spaces, and refuses one that's too short", async () => {
		await open("/join-game");
		fireEvent.change(screen.getByLabelText("Game code"), { target: { value: "123 45" } });
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(screen.getByRole("alert")).toHaveTextContent("9 digits");
		fireEvent.change(screen.getByLabelText("Game code"), { target: { value: "123 456 789" } });
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(await screen.findByRole("heading", { name: "Join Ada’s game" })).toBeInTheDocument();
	});

	it("explains a code without a game", async () => {
		await open("/join-game/999999999");
		expect(await screen.findByRole("alert")).toHaveTextContent("can’t find a game");
	});

	it("joins as a guest, and goes to play when the host starts", async () => {
		routes["POST /invites/123456789/join"] = [200, { ...make([host, sam]), you: { playerId: "s", name: "Sam", token: "T-s" } }];
		await open();
		fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: " Sam " } });
		fireEvent.click(screen.getByRole("button", { name: "Join the game" }));
		expect(await screen.findByText("Waiting for Ada to start the game…")).toBeInTheDocument();
		expect(calls).toContain('POST /invites/123456789/join {"name":"Sam"}');
		expect([localStorage.getItem("CE-JWT"), localStorage.getItem("CE-guest"), localStorage.getItem("CE-currentGameId")]).toEqual(["T-s", "Sam", "g1"]);

		const socket = FakeWebSocket.all.at(-1)!;
		act(() => {
			socket.open();
			socket.receive({ type: "game", game: make([host, sam], "underway", "2027-01-01T00:01:00Z") });
		});
		expect(socket.sent[0].token).toBe("T-s");
		expect(await screen.findByText("at /play/g1")).toBeInTheDocument();
	});

	it("shows why a name can't be used", async () => {
		routes["POST /invites/123456789/join"] = [400, { message: "Somebody in this game is already called Ada." }];
		await open();
		fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "Ada" } });
		fireEvent.click(screen.getByRole("button", { name: "Join the game" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("already called Ada");
	});

	it("lets the host start once somebody has joined, and remove them", async () => {
		beGuest("a", "Ada");
		routes["DELETE /games/g1/seats/s"] = [200, make([host], "lobby", "2027-01-01T00:02:00Z")];
		await open();
		const start = await screen.findByRole("button", { name: "Start the game" });
		expect(start).toBeDisabled();
		expect(screen.getByText("123 456 789")).toBeInTheDocument();
		act(() => FakeWebSocket.all.at(-1)!.receive({ type: "game", game: make([host, sam], "lobby", "2027-01-01T00:01:00Z") }));
		expect(start).toBeEnabled();
		fireEvent.click(screen.getByRole("button", { name: "Remove Sam" }));
		await waitFor(() => expect(screen.queryByText("Sam")).not.toBeInTheDocument());
	});

	it("offers latecomers to watch", async () => {
		routes["GET /invites/123456789"] = [200, make([host, sam], "underway")];
		await open();
		expect(await screen.findByRole("link", { name: "Watch the game" })).toHaveAttribute("href", "/play/g1");
	});
});
