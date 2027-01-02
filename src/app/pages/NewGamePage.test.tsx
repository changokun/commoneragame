/**
 * Tests for "Who's playing?" on the New Game page: what's sent to the API for
 * one player and for several, and how its answers are shown. fetch is a small
 * fake API; the sign-in form's account calls are mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const ada = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };
const bo = { _id: "p2", username: "Bo", email: "bo@example.com", emailVerified: true, contributorBlocked: false };

/** The bodies sent to POST /games, and what it answers. */
let created: Record<string, unknown>[];
let answer: { status: number; body: unknown };
/** How many different years the matching events have. */
let years: number;

beforeEach(() => {
	localStorage.clear();
	created = [];
	years = 200;
	answer = { status: 201, body: { _id: "g1" } };
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const path = new URL(url).pathname.replace(/^\/common-era/, "");
		const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
		if (path === "/presets") return json([{ name: "World", beginningFrom: "", upThrough: "", filterTags: [], isDefault: true }]);
		if (path === "/stack") return json({ count: 300, years });
		if (path === "/auth/anonymous") return json({ token: "ANON", playerId: "anon" });
		if (path === "/auth/question") return json({ question: null });
		if (path === "/auth/code") return json({ sent: true });
		if (path === "/auth/verify") return json({ token: "T2", account: bo });
		if (path === "/games") {
			created.push(JSON.parse(String(init?.body)));
			return json(answer.body, answer.status);
		}
		return json([]);
	}));
});

vi.mock("../services/botCheck", () => ({ solveBotCheck: async () => undefined }));

/** Render with fresh modules, as after loading the page. */
async function open() {
	vi.resetModules();
	const { NewGamePage } = await import("./NewGamePage");
	render(
		<MemoryRouter initialEntries={["/new-game"]}>
			<Routes>
				<Route path="/new-game" element={<NewGamePage />} />
				<Route path="*" element={<p>Playing</p>} />
			</Routes>
		</MemoryRouter>,
	);
}
const signIn = () => {
	localStorage.setItem("CE-JWT", "T");
	localStorage.setItem("CE-PlayerId", "p1");
	localStorage.setItem("CE-account", JSON.stringify(ada));
};
const share = () => fireEvent.click(screen.getByLabelText("Two or more players, taking turns on this device"));
const name = (n: number, value: string) => fireEvent.change(screen.getByLabelText(`Name of player ${n}`), { target: { value } });
/** Press Play; it works once the number of events has loaded. */
const play = async (label = "Play World") => {
	const button = await screen.findByRole("button", { name: label });
	await waitFor(() => expect(button).toBeEnabled(), { timeout: 2000 });
	fireEvent.click(button);
};

describe("NewGamePage players", () => {
	it("sends no players for a game alone", async () => {
		await open();
		await play();
		await screen.findByText("Playing");
		expect(created[0]).not.toHaveProperty("seats");
	});

	it("starts with the signed-in player, and sends the names in order", async () => {
		signIn();
		await open();
		share();
		expect(screen.getByText("Ada")).toBeInTheDocument();
		name(2, "Sam");
		fireEvent.click(screen.getByRole("button", { name: "Add a player" }));
		expect(screen.getByLabelText("Name of player 3")).toHaveFocus();
		name(3, "Jo");
		await play();
		await screen.findByText("Playing");
		expect(created[0].seats).toEqual([{ isHost: true }, { name: "Sam" }, { name: "Jo" }]);
	});

	it("asks for two players before calling the API", async () => {
		await open();
		share();
		name(1, "Sam");
		await play();
		expect(await screen.findByRole("alert")).toHaveTextContent("at least 2 players");
		expect(created).toHaveLength(0);
	});

	it("shows the API's reason at the player it's about, skipping empty rows", async () => {
		answer = { status: 400, body: { message: "Please choose a different name.", seat: 1 } };
		await open();
		share();
		fireEvent.click(screen.getByRole("button", { name: "Add a player" }));
		name(1, "Sam");
		name(3, "Badname");
		await play();
		expect(await screen.findByRole("alert")).toHaveTextContent("different name");
		expect(screen.getByLabelText("Name of player 3")).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByLabelText("Name of player 1")).toHaveAttribute("aria-invalid", "false");
	});

	it("links another player's account without signing out the first", async () => {
		signIn();
		await open();
		share();
		fireEvent.click(screen.getByRole("button", { name: "Use an account for player 2" }));
		const dialog = within(await screen.findByRole("dialog"));
		fireEvent.change(dialog.getByLabelText("Email"), { target: { value: "bo@example.com" } });
		await waitFor(() => expect(dialog.getByRole("button", { name: "Email me a code" })).toBeEnabled());
		fireEvent.click(dialog.getByRole("button", { name: "Email me a code" }));
		fireEvent.change(await dialog.findByLabelText("Code"), { target: { value: "ABCD-2345" } });
		fireEvent.click(dialog.getByRole("button", { name: "Continue" }));

		expect(await screen.findByText("Bo")).toBeInTheDocument();
		expect(localStorage.getItem("CE-JWT")).toBe("T");
		expect(JSON.stringify({ ...localStorage })).not.toContain("T2");
		await play();
		await screen.findByText("Playing");
		expect(created[0].seats).toEqual([{ isHost: true }, { token: "T2" }]);
	});

	it("makes a guest of a host without an account, and opens the waiting list", async () => {
		answer = { status: 201, body: { _id: "g1", inviteHash: 123456789, you: { playerId: "guest1", name: "Ada", token: "GUEST" } } };
		await open();
		fireEvent.click(screen.getByLabelText("Two or more players, each on their own device"));
		await play("Get the invite link");
		expect(await screen.findByRole("alert")).toHaveTextContent("at least 2 characters");
		expect(created).toHaveLength(0);
		fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ada" } });
		await play("Get the invite link");
		await screen.findByText("Playing");
		expect(created[0]).toMatchObject({ deviceMode: "multiple", hostName: "Ada" });
		expect(created[0]).not.toHaveProperty("seats");
		expect(localStorage.getItem("CE-JWT")).toBe("GUEST");
	});

	it("makes a competitive game, and says how many can play", async () => {
		years = 50; // 10 events + 3 hearts - 1 = 12 each
		signIn();
		answer = { status: 201, body: { _id: "g1", inviteHash: 123456789, you: { playerId: "p1", name: "Ada" } } };
		await open();
		expect(screen.queryByText("How do you play?")).not.toBeInTheDocument();
		fireEvent.click(screen.getByLabelText("Two or more players, each on their own device"));
		fireEvent.click(screen.getByLabelText(/Against each other/));
		expect(await screen.findByText(/^Maximum 4 players with these settings\. Add more topics/, {}, { timeout: 2000 })).toBeInTheDocument();
		await play("Get the invite link");
		await screen.findByText("Playing");
		expect(created[0]).toMatchObject({ gameMode: "competitive", deviceMode: "multiple" });
	});

	it("doesn't make a competitive game that's too small for two", async () => {
		years = 20;
		signIn();
		await open();
		fireEvent.click(screen.getByLabelText("Two or more players, each on their own device"));
		fireEvent.click(screen.getByLabelText(/Against each other/));
		expect(await screen.findByText(/^There aren’t enough events for two players/, {}, { timeout: 2000 })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Get the invite link" })).toBeDisabled();
		// Together, the same settings are fine.
		fireEvent.click(screen.getByLabelText(/Together/));
		expect(screen.getByRole("button", { name: "Get the invite link" })).toBeEnabled();
	});

	it("makes a competitive game on one device, unless the list is too long", async () => {
		years = 30; // enough for 2
		signIn();
		await open();
		fireEvent.click(screen.getByLabelText("Two or more players, taking turns on this device"));
		fireEvent.click(screen.getByLabelText(/Against each other/));
		await screen.findByText(/^Maximum 2 players/, {}, { timeout: 2000 });
		fireEvent.change(screen.getByLabelText("Name of player 2"), { target: { value: "Sam" } });
		fireEvent.click(screen.getByRole("button", { name: "Add a player" }));
		fireEvent.change(screen.getByLabelText("Name of player 3"), { target: { value: "Jo" } });
		await play("Play World");
		expect(screen.getByRole("alert")).toHaveTextContent(/You have 3\.$/);
		expect(created).toEqual([]);
		fireEvent.click(screen.getByRole("button", { name: "Remove Jo" }));
		await play("Play World");
		await screen.findByText("Playing");
		expect(created[0]).toMatchObject({ gameMode: "competitive", deviceMode: "single", seats: [{ isHost: true }, { name: "Sam" }] });
	});
});
