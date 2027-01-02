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
	stack: { from: "-4000", to: "2027", fromText: "4000 BCE", toText: "2027 CE", difficultyMin: 2, difficultyMax: 3, tags: ["t1"], tagNames: ["Science"] },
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
	const { GameSettingsPage } = await import("./GameSettingsPage");
	render(
		<MemoryRouter initialEntries={[address]}>
			<Routes>
				<Route path="/join-game/:code?" element={<JoinGamePage />} />
				<Route path="/join-game/:code/settings" element={<GameSettingsPage />} />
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

	it("shows everybody the settings, and follows a change", async () => {
		await open();
		expect(await screen.findByText("4000 BCE to 2027 CE")).toBeInTheDocument();
		expect(screen.getByText("Science")).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Change settings" })).not.toBeInTheDocument(); // not the host
		act(() => FakeWebSocket.all.at(-1)!.receive({ type: "game", game: { ...make([host], "lobby", "2027-01-01T00:01:00Z"), settings: { targetScore: 20, strikeLimit: 3 } } }));
		expect(screen.getByText(/^20 events in the timeline/)).toBeInTheDocument();
	});

	it("lets the host change the settings, starting from the game's own", async () => {
		beGuest("a", "Ada");
		routes["GET /presets"] = [200, [{ name: "World", beginningFrom: "", upThrough: "", filterTags: [], isDefault: true }]];
		routes["GET /tags"] = [200, []];
		routes["POST /stack"] = [200, { count: 300 }];
		routes["PATCH /games/g1/setup"] = [200, make([host])];
		await open();
		fireEvent.click(await screen.findByRole("link", { name: "Change settings" }));
		expect(await screen.findByRole("heading", { name: "Change the game settings" })).toBeInTheDocument();
		await screen.findByText("Custom game"); // the default preset doesn't replace the game's settings
		expect(screen.getByLabelText("Beginning from")).toHaveValue("4000");
		expect(screen.queryByText("Who’s playing?")).not.toBeInTheDocument();
		fireEvent.click(screen.getByLabelText(/Can be fixed/));
		const save = screen.getByRole("button", { name: "Save settings" });
		await waitFor(() => expect(save).toBeEnabled(), { timeout: 2000 });
		fireEvent.click(save);
		expect(await screen.findByRole("heading", { name: "Waiting for players" })).toBeInTheDocument();
		const sent = JSON.parse(calls.find((call) => call.startsWith("PATCH"))!.replace("PATCH /games/g1/setup ", ""));
		expect(sent).toMatchObject({ beginningFrom: "4000 BCE", upThrough: "2027 CE", filterTags: ["t1"], mistakeMode: "fixable", strikeLimit: 3, targetScore: 10, difficultyMin: 2, difficultyMax: 3 });
		expect(sent).not.toHaveProperty("preset");
	});

	it("says how many can join a competitive game, and when it's full", async () => {
		routes["GET /invites/123456789"] = [200, { ...make([host, sam]), gameMode: "competitive", maxPlayers: 3 }];
		await open();
		expect(await screen.findByRole("heading", { name: "Players (2 of 3)" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Join the game" })).toBeInTheDocument();
		expect(screen.getByText(/^The longest timeline, once one is 10 events long/)).toBeInTheDocument();
		act(() => FakeWebSocket.all.at(-1)!.receive({ type: "game", game: { ...make([host, sam], "lobby", "2027-01-01T00:01:00Z"), gameMode: "competitive", maxPlayers: 2 } }));
		expect(screen.getByRole("status")).toHaveTextContent("This game is full. Ada can make room by changing the settings.");
		expect(screen.queryByRole("button", { name: "Join the game" })).not.toBeInTheDocument();
	});

	it("sends a friend who opens the settings to the waiting list", async () => {
		await open("/join-game/123456789/settings");
		expect(await screen.findByRole("heading", { name: "Join Ada’s game" })).toBeInTheDocument();
	});

	it("offers latecomers to watch", async () => {
		routes["GET /invites/123456789"] = [200, make([host, sam], "underway")];
		await open();
		expect(await screen.findByRole("link", { name: "Watch the game" })).toHaveAttribute("href", "/play/g1");
	});
});
