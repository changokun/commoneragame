/**
 * Tests for who may play on the play page: the owner plays with their token,
 * others watch, and an owner who was signed out can sign in again.
 * fetch is a small fake API with one game that belongs to the account p1.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { FakeWebSocket } from "../../test/fakeWebSocket";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };
const events = ["e1", "e2", "e3"].map((_id, i) => ({ _id, title: `Event ${i + 1}`, date: `19${i}0-01-01T00:00:00.000Z`, tags: [] }));
const game = {
	_id: "g1", gameMode: "collaborative", deviceMode: "single",
	settings: { targetScore: 10, strikeLimit: 3, mistakeMode: "permanent" },
	players: [{ _id: "p1", username: "Ada" }],
	state: { state: "underway", timelineCollaborative: ["e1", "e2"], incorrectCardStack: [], limbo: null, currentTurn: 0, mistakeCount: 0 },
	remainingEventCount: 5,
};

/** A timeline of this many cards */
const cards = (count: number) => Array.from({ length: count }, (_, index) => `e${index + 1}`);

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
	return render(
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

	it("shows a shared game's players by name on its device", async () => {
		const seats = [{ name: "Sam", player: null }, { name: "Ada", player: "p1" }, { name: "Bo", player: "p2" }];
		Object.assign(game, { seats, players: [{ _id: "p1", username: "Ada" }, { _id: "p2", username: "Bo" }] });
		try {
			signIn();
			await open();
			// It's Sam's turn, on Ada's device: Ada's token draws the card.
			expect(await screen.findByText("Sam’s turn")).toBeInTheDocument();
			expect(screen.getByText("Sam, it’s your turn")).toBeInTheDocument();
			expect(screen.queryByText("Spectating")).not.toBeInTheDocument();
			// The drawn card says who has to place it.
			expect(screen.queryByText("Waiting for Sam")).not.toBeInTheDocument();
			fireEvent.click(screen.getAllByRole("button", { name: "Draw New Event…" })[0]);
			expect(await screen.findByText("Waiting for Sam")).toBeInTheDocument();
		} finally {
			Object.assign(game, { seats: undefined, players: [{ _id: "p1", username: "Ada" }] });
		}
	});

	describe("once the game is over, every card shows its year", () => {
		const running = game.state;
		const strike = { playerId: "p1", rangeKnownBad: "Must be after 1900" };
		/** e3 (1920) has been tried wrongly once; it's in hand or in the missed pile. */
		const withE3 = (where: "hand" | "missed", state: string) => Object.assign(game, { state: {
			...running, state, mistakeCount: 1,
			limbo: where === "hand" ? { _id: "e3", strikes: [strike] } : null,
			incorrectCardStack: where === "missed" ? [{ _id: "e3", strikes: [strike] }] : [],
		} });
		afterEach(() => { game.state = running; });

		it("shows it on a card that was being tried again when the player gave up", async () => {
			withE3("hand", "underway");
			signIn();
			await open();
			// The X is red, as in the missed pile.
			expect(await screen.findByText("X")).toHaveClass("text-miss-text");
			expect(screen.queryByText("X 1920")).not.toBeInTheDocument();
			fireEvent.click(screen.getByRole("button", { name: "Surrender" }));
			fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Surrender" }));
			expect(await screen.findByText("X 1920")).toBeInTheDocument();
			// The card in hand isn't in the missed pile, but its wrong guess counts.
			expect(screen.getByText("Incorrect guesses").nextSibling).toHaveTextContent("1");
			// Back at the timeline: on to a new game, and nothing left to surrender
			fireEvent.click(screen.getByRole("button", { name: "View Timeline" }));
			expect(await screen.findByRole("link", { name: "New game" })).toBeInTheDocument();
			expect(screen.queryByRole("button", { name: /^(Play again|Surrender)/ })).not.toBeInTheDocument();
		});

		it("shows it on missed cards, to spectators as well", async () => {
			withE3("missed", "complete");
			await open();
			// Twice: the phone and desktop layouts are both in the page.
			expect(await screen.findAllByText("X 1920")).toHaveLength(2);
		});
	});
});

describe("a competitive game on one shared device", () => {
	/** Ada and Sam, neither with an account; the signed-in p1 owns the device. */
	const race = (state: object = {}, seats: object[] = [{}, {}], updatedAt = "2027-01-01T00:00:00Z") => ({
		...game, gameMode: "competitive", updatedAt,
		seats: [{ name: "Ada", timeline: ["e1"] }, { name: "Sam", timeline: ["e2"] }].map((seat, index) => ({ player: null, missed: [], mistakes: 0, heartsLost: 0, ...seat, ...seats[index] })),
		state: { ...game.state, timelineCollaborative: [], ...state },
	});
	let current: ReturnType<typeof race>;

	beforeEach(() => {
		current = race();
		const answer = globalThis.fetch;
		vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
			if (url.endsWith("/games/g1")) return new Response(JSON.stringify(current));
			if (url.endsWith("/surrender")) {
				current = race({ currentTurn: 1 }, [{ out: "left" }, {}], "2027-01-01T00:01:00Z");
				return new Response(null, { status: 204 });
			}
			return answer(url, init);
		}));
		signIn();
	});

	it("asks to pass the device, and starts the next player on their own timeline", async () => {
		await open();
		fireEvent.click(await screen.findByRole("button", { name: "I’m Ada, show my timeline" }));
		expect(await screen.findByText("Event 1")).toBeInTheDocument();
		// Names, in turn order: there's no "You" on a shared device.
		expect(screen.getAllByRole("button", { name: /hearts left/ }).map((tab) => tab.getAttribute("aria-label"))).toEqual(["Ada, 1 event, 3 of 3 hearts left, whose turn it is", "Sam, 1 event, 3 of 3 hearts left"]);

		fireEvent.click(screen.getByRole("button", { name: "Surrender" }));
		expect(screen.getByRole("alertdialog", { name: /^Ada, are you sure/ })).toBeInTheDocument();
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Surrender" }));
		// A moment later, for the last player to see how it went
		const handover = await screen.findByRole("dialog", { name: "Pass to Sam" }, { timeout: 4000 });
		expect(handover).toHaveAccessibleDescription("Ada left the game.");
		fireEvent.click(within(handover).getByRole("button", { name: /^I’m Sam/ }));
		expect(await screen.findByText("Event 2")).toBeInTheDocument();
		expect(screen.queryByText("Event 1")).not.toBeInTheDocument();
	});

	it("celebrates the winner by name", async () => {
		current = race({ state: "complete", winners: [1] }, [{ place: 2 }, { place: 1, timeline: cards(10) }]);
		await open();
		expect((await screen.findByRole("dialog", { name: "Sam wins" })).className).toContain("victory");
	});
});

describe("PlayPage on several devices", () => {
	const seats = [{ name: "Ada", player: "p1" }, { name: "Sam", player: "s", isGuest: true }];
	/** The game with Sam's turn, then as the API sends it after each change. */
	const multi = (changes: object = {}, updatedAt = "2027-01-01T00:00:00Z") => ({
		...game, deviceMode: "multiple", inviteHash: 123456789, seats, updatedAt,
		players: [{ _id: "p1", username: "Ada" }, { _id: "s", username: "x" }],
		state: { ...game.state, currentTurn: 1, ...changes },
	});
	const receive = (message: unknown) => act(async () => FakeWebSocket.all.at(-1)!.receive(message));
	let current: ReturnType<typeof multi>;

	beforeEach(() => {
		FakeWebSocket.all = [];
		vi.stubGlobal("WebSocket", FakeWebSocket);
		current = multi();
		const answer = globalThis.fetch;
		vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
			if (url.endsWith("/games/g1")) return new Response(JSON.stringify(current));
			if (url.endsWith("/skip")) {
				calls.push("skip");
				return new Response(JSON.stringify(multi({ currentTurn: 0 }, "2027-01-01T00:09:00Z")));
			}
			if (url.endsWith("/draw/e3")) {
				calls.push("draw e3");
				current = { ...current, state: { ...current.state, limbo: { _id: "e3", fromSeat: 1 } } as typeof current.state };
				return new Response(null, { status: 204 });
			}
			return answer(url, init);
		}));
		signIn();
	});

	it("follows the other player: their card, where they look, and their move", async () => {
		await open();
		expect((await screen.findAllByText("Sam’s turn")).length).toBeGreaterThan(0);
		for (const button of screen.getAllByRole("button", { name: "Waiting for Sam" })) expect(button).toBeDisabled();

		await receive({ type: "game", game: multi({ limbo: { _id: "e3" } }, "2027-01-01T00:01:00Z") });
		expect(await screen.findByText("Event 3")).toBeInTheDocument();
		expect(screen.getByRole("switch", { name: "Follow their moves" })).toBeChecked();
		await receive({ type: "considering", gap: { earlierEventId: "e2" } });
		expect(screen.getByText("Sam is looking here: after 1910")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Place/ })).not.toBeInTheDocument();

		await receive({
			type: "game", from: "another page", move: { eventId: "e3", success: true, seat: 1 },
			game: multi({ timelineCollaborative: ["e1", "e2", "e3"], currentTurn: 0 }, "2027-01-01T00:02:00Z"),
		});
		expect(await screen.findByText("Your turn")).toBeInTheDocument();
		expect(screen.getByText(/^Sam placed a card\..*It’s your turn\.$/)).toBeInTheDocument();

		// An older copy, overtaken on the way, changes nothing.
		await receive({ type: "game", game: multi({}, "2027-01-01T00:01:30Z") });
		expect(screen.getByText("Your turn")).toBeInTheDocument();
	});

	it("sends an emoji for every click while waiting", async () => {
		await open();
		const agree = await screen.findByRole("button", { name: "I agree" });
		expect(agree).toBeDisabled(); // no connection yet
		act(() => FakeWebSocket.all.at(-1)!.open());
		await receive({ type: "game", game: current });
		for (let i = 0; i < 20; i++) fireEvent.click(agree);
		const sent = FakeWebSocket.all.at(-1)!.sent.filter((message) => message.type === "react");
		expect(sent).toEqual(Array(20).fill({ type: "react", reaction: "agree" }));
	});

	it("shows every emoji that arrives on your turn, until you mute them", async () => {
		current = multi({ currentTurn: 0 });
		const { container } = await open();
		await screen.findByText("Your turn");
		expect(screen.queryByRole("button", { name: "I agree" })).not.toBeInTheDocument();
		for (let i = 0; i < 20; i++) await receive({ type: "reaction", reaction: "up", player: "s" });
		await receive({ type: "reaction", reaction: "unknown", player: "s" });
		expect(container.querySelectorAll(".reaction")).toHaveLength(20);
		expect(screen.getByText("Sam: Further up, earlier")).toBeInTheDocument();
		expect(container.querySelector(".reaction-falls")).toBeNull();
		await receive({ type: "reaction", reaction: "down", player: "s" });
		expect(container.querySelector(".reaction-falls")).toHaveTextContent("⬇️");
		// jsdom knows only the prefixed name of this event, so that's what React listens for here.
		fireEvent(container.querySelector(".reaction")!, new Event("webkitAnimationEnd", { bubbles: true }));
		expect(container.querySelectorAll(".reaction")).toHaveLength(20);

		const mute = screen.getByRole("button", { name: "Mute emoji chatter" });
		fireEvent.click(mute);
		expect(mute).toHaveAttribute("aria-pressed", "true");
		await receive({ type: "reaction", reaction: "up", player: "s" });
		expect(container.querySelectorAll(".reaction")).toHaveLength(0);
		expect(localStorage.getItem("CE-emojiMuted")).toBe("1");
	});

	it("shows the ending the API decided, and doesn't report one itself", async () => {
		await open();
		await screen.findAllByText("Sam’s turn");
		await receive({ type: "game", game: { ...multi({ state: "complete", victor: "s" }, "2027-01-01T00:03:00Z"), endReason: "target" } });
		expect(await screen.findByText("Together you arranged 10 events in your timeline!")).toBeInTheDocument();
		expect(calls.some((call) => call.includes("/state"))).toBe(false);
	});

	it("lets the host skip a player", async () => {
		await open();
		fireEvent.click(await screen.findByRole("button", { name: "Skip Sam" }));
		expect(await screen.findByText("Your turn")).toBeInTheDocument();
		expect(calls).toContain("skip");
	});

	it("goes back to the waiting list before the start", async () => {
		current = multi({ state: "lobby" });
		await open();
		expect(await screen.findByText("at /join-game/123456789")).toBeInTheDocument();
	});

	it("shows what each player did, and joins the game another player started", async () => {
		await open();
		await screen.findAllByText("Sam’s turn");
		const over = {
			...multi({ state: "complete", victor: "s" }, "2027-01-01T00:03:00Z"), endReason: "target",
			seatStats: [{ placed: 3, missed: 1, bestStreak: 2, secondsPerCard: 65 }, { placed: 0, missed: 0, bestStreak: 0, secondsPerCard: null }],
		};
		await receive({ type: "game", game: over });
		expect(await screen.findByRole("row", { name: "Ada 3 1 2 1 min 5 s" })).toBeInTheDocument();
		expect(screen.getByRole("row", { name: "Sam 0 0 0 –" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Play again with the same players" })).toBeInTheDocument();

		await receive({ type: "game", game: { ...over, updatedAt: "2027-01-01T00:04:00Z", nextGame: { _id: "g2", startedBy: "s", name: "Sam" } } });
		const answer = globalThis.fetch;
		vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => (url.endsWith("/games/g1/again")
			? new Response(JSON.stringify({ ...multi({ state: "lobby" }), _id: "g2", inviteHash: 987654321 }))
			: answer(url, init))));
		// The header has the same buttons for who is looking at the timeline
		await screen.findByRole("button", { name: "Join Sam’s new game" });
		fireEvent.click(screen.getByRole("button", { name: "View Timeline" }));
		expect(await screen.findByRole("link", { name: "New game" })).toHaveAttribute("href", "/new-game");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Join Sam’s new game" }));
		expect(await screen.findByText("at /join-game/987654321")).toBeInTheDocument();
	});

	describe("when everybody has their own timeline", () => {
		/** Ada's turn, unless the changes say otherwise. */
		const race = (changes: { state?: object; seats?: object[]; endReason?: string } = {}, updatedAt = "2027-01-01T00:00:00Z") => {
			const own = [{ timeline: ["e1"], missed: [], mistakes: 0, heartsLost: 0 }, { timeline: ["e2"], missed: [], mistakes: 1, heartsLost: 1 }];
			return {
				...multi({ timelineCollaborative: [], currentTurn: 0, ...changes.state }, updatedAt), gameMode: "competitive", endReason: changes.endReason,
				seats: seats.map((seat, index) => ({ ...seat, ...own[index], ...changes.seats?.[index] })),
			} as unknown as typeof current;
		};
		const tab = (name: RegExp) => screen.getByRole("button", { name });

		it("has a tab for each player, and your card waits while you look around", async () => {
			current = race({ state: { limbo: { _id: "e3" } } });
			await open();
			expect(await screen.findByText("Event 1")).toBeInTheDocument();
			expect(screen.queryByText("Event 2")).not.toBeInTheDocument();
			expect(tab(/^Ada, you, 1 event/)).toHaveAttribute("aria-pressed", "true");
			// The length and hearts are in the tabs, so not in the header too
			expect(screen.queryByText(/^Timeline:/)).not.toBeInTheDocument();
			expect(screen.queryByTestId("health-bar")).not.toBeInTheDocument();

			act(() => FakeWebSocket.all.at(-1)!.open());
			fireEvent.click(tab(/^Sam, 1 event/));
			expect(await screen.findByRole("heading", { name: "Sam’s timeline" })).toBeInTheDocument();
			expect(screen.getByText("Event 2")).toBeInTheDocument();
			expect(screen.queryByRole("button", { name: /^Place (before|after|between)/ })).not.toBeInTheDocument();
			expect(screen.queryByRole("button", { name: /^Missed cards/ })).not.toBeInTheDocument();
			// The others follow along.
			expect(FakeWebSocket.all.at(-1)!.sent).toContainEqual({ type: "look", view: { seat: 1 } });

			fireEvent.click(screen.getByRole("button", { name: "Place it" }));
			expect(await screen.findByText("Event 1")).toBeInTheDocument();
			expect(screen.getByRole("button", { name: /^Place before/ })).toBeInTheDocument();
		});

		it("goes back to your own timeline when you draw, and points the way back only with a card in hand", async () => {
			current = race();
			await open();
			// Your turn starting puts your own timeline on the screen, so wait for that first.
			expect(await screen.findByText("Your turn")).toBeInTheDocument();
			expect(await screen.findByText("Event 1")).toBeInTheDocument();
			fireEvent.click(tab(/^Sam, 1 event/));
			expect(await screen.findByText("Event 2")).toBeInTheDocument();
			expect(screen.getByRole("button", { name: "Back to mine" })).toHaveClass("back-to-mine", "guide-0");

			fireEvent.click(screen.getAllByRole("button", { name: "Draw New Event…" })[0]);
			expect(await screen.findByText("Event 1")).toBeInTheDocument();
			expect(await screen.findByRole("button", { name: /^Place before/ })).toBeInTheDocument();
			expect(screen.queryByText("Event 2")).not.toBeInTheDocument();

			fireEvent.click(tab(/^Sam, 1 event/));
			expect(await screen.findByRole("button", { name: "Back to mine" })).not.toHaveClass("guide-0");
		});

		it("shows a waiting player what the current one sees, until they choose a tab or switch it off", async () => {
			current = race({ state: { currentTurn: 1 } });
			await open();
			expect(await screen.findByRole("heading", { name: "Sam is looking at their own timeline." })).toBeInTheDocument();
			await receive({ type: "looking", view: { seat: 0 } });
			expect(await screen.findByText("Event 1")).toBeInTheDocument();
			expect(screen.getByRole("heading", { name: "Sam is looking at your timeline." })).toBeInTheDocument();
			await receive({ type: "looking", view: null });
			expect(await screen.findByText("Event 2")).toBeInTheDocument();
			fireEvent.click(tab(/^Ada, you,/));
			expect(await screen.findByRole("heading", { name: "Your timeline" })).toBeInTheDocument();
			const follow = () => screen.getByRole("switch", { name: "Follow their moves" });
			expect(follow()).not.toBeChecked();
			fireEvent.click(follow());
			expect(await screen.findByRole("heading", { name: "Sam is looking at their own timeline." })).toBeInTheDocument();
			expect(follow()).toBeChecked();
			// What's on the screen already: still following
			fireEvent.click(tab(/^Sam,/));
			expect(follow()).toBeChecked();

			// Off: the screen stays as it is, whatever Sam looks at
			fireEvent.click(follow());
			await receive({ type: "looking", view: { seat: 0 } });
			expect(screen.getByRole("heading", { name: "Sam’s timeline" })).toBeInTheDocument();

			// It stays off over your own turn, which has no switch
			await receive({ type: "game", game: race({}, "2027-01-01T00:01:00Z") });
			expect(screen.queryByRole("switch")).not.toBeInTheDocument();
			await receive({ type: "game", game: race({ state: { currentTurn: 1 } }, "2027-01-01T00:02:00Z") });
			expect(await screen.findByRole("heading", { name: "Your timeline" })).toBeInTheDocument();
			expect(follow()).not.toBeChecked();
		});

		it("lets you take a card that somebody else missed, like one of your own", async () => {
			const missed = [{ _id: "e3", strikes: [{ playerId: "p2", rangeKnownBad: "Must be after 1950" }] }];
			current = race({ seats: [{}, { missed }] });
			await open();
			// Twice: in the phone's draw panel and in the desktop's. CSS shows one of them.
			expect(await screen.findAllByRole("heading", { name: "…or steal one of these mistakes:" })).toHaveLength(2);
			expect(screen.getAllByRole("region", { name: "Missed by Sam" })).toHaveLength(2);
			expect(screen.getAllByRole("button", { name: "Draw New Event…" })[0]).toBeEnabled();
			fireEvent.click(screen.getAllByRole("button", { name: /^Event 3/ })[0]);
			expect(await screen.findByText("Stealing from Sam")).toBeInTheDocument();
			expect(calls).toContain("draw e3");
			// Back on your own timeline, with the card in hand
			expect(screen.getByRole("button", { name: /^Place before/ })).toBeInTheDocument();
		});

		it("shows everybody's missed cards under the draw button, the current player's first", async () => {
			const miss = (id: string) => [{ _id: id, strikes: [{ rangeKnownBad: "Must be after 1950" }] }];
			current = race({ seats: [{ missed: miss("e3") }, { missed: miss("e2") }] });
			await open();
			// Your turn: everybody's cards can be picked
			expect((await screen.findAllByRole("heading", { name: "…or try one of your mistakes again:" })).length).toBeGreaterThan(0);
			expect(screen.getAllByRole("button", { name: /^Event [23]/ })).toHaveLength(4);
			// Sam's turn: Sam's come first, yours are with everybody else's
			await receive({ type: "game", game: race({ state: { currentTurn: 1 }, seats: [{ missed: miss("e3") }, { missed: miss("e2") }] }, "2027-01-01T00:01:00Z") });
			expect((await screen.findAllByText("Sam’s mistakes:"))).toHaveLength(2);
			expect(screen.getAllByRole("region", { name: "Missed by you" })).toHaveLength(2);
			expect(screen.queryByRole("button", { name: /^Event [23]/ })).not.toBeInTheDocument();
			expect(screen.queryByRole("region", { name: "Missed by Sam" })).not.toBeInTheDocument();
		});

		it("says that the game is about to end, and has its settings to look up", async () => {
			current = race({ state: { currentTurn: 1 }, seats: [{ timeline: cards(10) }] });
			await open();
			expect(await screen.findByText("Ada has a timeline of 10 events. The game ends after this round, unless it’s a tie.")).toBeInTheDocument();

			// A tie at the end of the round: an extra one
			current = race({ state: { currentTurn: 0, isTied: true }, seats: [{ timeline: cards(10) }, { timeline: cards(10) }] }, "2027-01-01T00:01:00Z");
			await receive({ type: "game", game: current });
			expect(await screen.findByText(/^The game is tied, so we play one more round\./)).toBeInTheDocument();

			fireEvent.click(screen.getByRole("button", { name: "Review Game Settings" }));
			const dialog = await screen.findByRole("dialog", { name: "Game settings" });
			expect(within(dialog).getByText(/^The longest timeline, once one is 10 events long, including the two/)).toBeInTheDocument();
			expect(within(dialog).getByText("3 each. Mistakes are permanent.")).toBeInTheDocument();
		});

		it("says who is stealing from whom", async () => {
			current = race({ state: { currentTurn: 1, limbo: { _id: "e3", fromSeat: 0 } } });
			await open();
			expect(await screen.findByText("Sam is stealing from you")).toBeInTheDocument();
		});

		it("tells a loser who won, with the ranking", async () => {
			const stats = { placed: 1, missed: 0, bestStreak: 1, secondsPerCard: 4 };
			current = { ...race({ state: { state: "complete", winners: [1] }, seats: [{ place: 2, timeline: cards(2) }, { place: 1, timeline: cards(10) }], endReason: "target" }), seatStats: [stats, stats] } as typeof current;
			await open();
			const dialog = await screen.findByRole("dialog", { name: "Sam wins" });
			expect(dialog).toHaveAccessibleDescription("Sam completed their timeline, with 10 events in the right order! Yours has 2 events.");
			expect(within(dialog).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Sam", "You"]);
			expect(dialog.className).not.toMatch(/defeat|victory/);
		});
	});

	describe("saving a guest's result", () => {
		const over = () => multi({ state: "complete", victor: "s" });
		const asGuest = () => {
			localStorage.clear();
			localStorage.setItem("CE-JWT", "GUEST");
			localStorage.setItem("CE-PlayerId", "s");
			localStorage.setItem("CE-guest", "Sam");
		};
		const offer = () => screen.queryByRole("link", { name: "Save this result" });

		it("offers a guest an account once the game is over, and comes back to the result", async () => {
			asGuest();
			await open();
			await screen.findByText("Your turn");
			expect(offer()).not.toBeInTheDocument();
			await receive({ type: "game", game: { ...over(), updatedAt: "2027-01-01T00:03:00Z" } });
			expect(offer()).toHaveAttribute("href", `/sign-in?next=${encodeURIComponent("/play/g1?saved")}`);
		});

		it("offers nothing to an account or a visitor", async () => {
			current = over();
			await open();
			await screen.findByRole("button", { name: "View Timeline" });
			expect(offer()).not.toBeInTheDocument();
			expect(screen.queryByText(/Saved to your account/)).not.toBeInTheDocument();
			cleanup();
			localStorage.clear();
			await open("/play/g1?saved");
			await screen.findByRole("button", { name: "View Timeline" });
			expect(offer()).not.toBeInTheDocument();
			expect(screen.queryByText(/Saved to your account/)).not.toBeInTheDocument();
		});

		it("says so once the game is the account's", async () => {
			current = over();
			await open("/play/g1?saved");
			expect(await screen.findByText(/Saved to your account/)).toBeInTheDocument();
			expect(screen.getByRole("link", { name: "See your results" })).toHaveAttribute("href", "/account");
		});

		it("doesn't claim it's saved while the guest still has the game", async () => {
			current = { ...over(), seats: [{ name: "Bo", player: "b" }, seats[1]], players: [{ _id: "b", username: "Bo" }, { _id: "s", username: "x" }] };
			localStorage.setItem("CE-guestToClaim", "GUEST");
			await open("/play/g1?saved");
			expect(await screen.findByText(/couldn’t save this result yet/)).toBeInTheDocument();
			expect(screen.queryByText(/Saved to your account/)).not.toBeInTheDocument();
		});
	});
});

describe("PlayPage after a game on one device", () => {
	it("fetches the stats once every move is counted, and starts again with the same players", async () => {
		signIn();
		const stats = [{ placed: 1, missed: 0, bestStreak: 1, secondsPerCard: 4 }, { placed: 0, missed: 0, bestStreak: 0, secondsPerCard: null }];
		const over = {
			...game, seats: [{ name: "Ada", player: "p1" }, { name: "Jo", player: null }], endReason: "target",
			state: { ...game.state, state: "complete", victor: "p1", timelineCollaborative: ["e1", "e2", "e3"] },
		};
		let reads = 0;
		const answer = globalThis.fetch;
		vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
			// First without stats (the page opens), then with the last move missing, then complete.
			if (url.endsWith("/games/g1")) {
				reads += 1;
				return new Response(JSON.stringify(reads === 1 ? over : { ...over, seatStats: reads === 2 ? [stats[1], stats[1]] : stats }));
			}
			if (url.endsWith("/games/g1/again")) return new Response(JSON.stringify({ message: "This game was a while ago." }), { status: 409 });
			return answer(url, init);
		}));
		await open();
		expect(await screen.findByRole("row", { name: "Ada 1 0 1 4 s" }, { timeout: 3000 })).toBeInTheDocument();
		expect(reads).toBe(3);
		fireEvent.click(screen.getByRole("button", { name: "Play again with the same players" }));
		expect(await screen.findByText("This game was a while ago.")).toBeInTheDocument();
	});
});
