import { describe, expect, it } from "vitest";
import type { Event, GameState } from "../types";
import { countMistakes } from "./gameEnd";
import { describeLooking, describeMaxRacers, gameOfSeat, lootFor, maxRacers, raceResult, seatIndexOf, shownView, tabOrder, victimName } from "./race";

const seat = (name: string, changes = {}) => ({ name, player: name.toLowerCase(), timeline: [`${name}1`, `${name}2`], missed: [], mistakes: 0, heartsLost: 0, score: 0, ...changes });
const race = (seats = [seat("Ada"), seat("Sam"), seat("Jo")], state = {}, rest = {}) => ({
	gameMode: "competitive", deviceMode: "multiple", seats, players: [],
	settings: { targetScore: 10, strikeLimit: 3, mistakeMode: "fixable" },
	state: { state: "underway", currentTurn: 0, timelineCollaborative: [], incorrectCardStack: [], ...state }, ...rest,
}) as unknown as GameState;

describe("gameOfSeat", () => {
	it("is the game with one player's own cards and hearts", () => {
		const game = race([seat("Ada"), seat("Sam", { missed: [{ _id: "x", strikes: [{}, {}, {}] }], heartsLost: 1 })]);
		const sams = gameOfSeat(game, 1);
		expect(sams.state).toMatchObject({ timelineCollaborative: ["Sam1", "Sam2"], incorrectCardStack: [{ _id: "x" }] });
		// What the API counted, not the strikes: some of those may be another player's.
		expect(countMistakes(sams, null)).toBe(1);
	});

	it("leaves other games, and people without a seat, alone", () => {
		const together = { ...race(), gameMode: "collaborative" } as GameState;
		expect(gameOfSeat(together, 0)).toBe(together);
		expect(seatIndexOf(race(), "nobody")).toBe(-1);
		expect(seatIndexOf(race(), undefined)).toBe(-1);
		const game = race();
		expect(gameOfSeat(game, -1)).toBe(game);
	});
});

it("says whose timeline the current player is looking at", () => {
	const game = race(); // Ada's turn
	expect(describeLooking(game, 1, 0)).toBe("Ada is looking at their own timeline.");
	expect(describeLooking(game, 1, 1)).toBe("Ada is looking at your timeline.");
	expect(describeLooking(game, 2, 1)).toBe("Ada is looking at Sam’s timeline.");
	expect(describeLooking(game, -1, 1)).toBe("Ada is looking at Sam’s timeline.");
});

describe("shownView", () => {
	const nothing = { chosen: null, lingering: null, followed: null };
	const timeline = (index: number) => ({ seat: index });

	it("is your own timeline on your turn, and the current player's while you wait", () => {
		expect(shownView({ game: race(), mine: 0, ...nothing })).toEqual(timeline(0));
		expect(shownView({ game: race(), mine: 1, ...nothing })).toEqual(timeline(0));
		expect(shownView({ game: race(), mine: -1, ...nothing })).toEqual(timeline(0));
	});

	it("follows the current player to another one's cards", () => {
		const followed = { seat: 2 };
		expect(shownView({ game: race(), mine: 1, ...nothing, followed })).toEqual(followed);
		expect(shownView({ game: race(), mine: 1, ...nothing, followed, chosen: { seat: 1 } })).toEqual(timeline(1));
	});

	it("stays for a moment where a card was placed", () => {
		const lingering = { seat: 1 };
		expect(shownView({ game: race(), mine: 0, ...nothing, lingering })).toEqual(lingering);
	});

	it("is your own after the game, or the winner's if you only watched", () => {
		const game = race(undefined, { state: "complete", winners: [2] });
		expect(shownView({ game, mine: 1, ...nothing })).toEqual(timeline(1));
		expect(shownView({ game, mine: -1, ...nothing })).toEqual(timeline(2));
	});
});

it("puts your tab first, then the players who come after you", () => {
	expect(tabOrder(4, 2)).toEqual([2, 3, 0, 1]);
	expect(tabOrder(3, -1)).toEqual([0, 1, 2]);
});

it("finds the cards to steal: everybody else's, also of players who are out", () => {
	const game = race([seat("Ada", { missed: [{ _id: "a" }] }), seat("Sam", { missed: [{ _id: "s" }], out: "hearts" }), seat("Jo")]);
	expect(lootFor(game, 2)).toEqual([{ seat: 0, cards: [{ _id: "a" }] }, { seat: 1, cards: [{ _id: "s" }] }]);
	expect(lootFor(game, 0).map(({ seat }) => seat)).toEqual([1]);
	const card = (fromSeat?: number) => ({ _id: "x", fromSeat }) as unknown as Event;
	// Ada's turn: a new card and her own missed one aren't stolen.
	expect([card(), card(0), card(1), null].map((held) => victimName(game, held))).toEqual([undefined, undefined, "Sam", undefined]);
});

it("limits the players to what the draw pile is enough for", () => {
	// The same numbers as in the API's raceService.test.js
	expect([27, 28, 55, 56, 84, 500].map((events) => maxRacers(events, { targetScore: 10, strikeLimit: 3 }))).toEqual([1, 2, 3, 4, 6, 6]);
	expect(describeMaxRacers(4)).toMatch(/^Maximum 4 players with these settings\. Add more topics/);
	expect(describeMaxRacers(6)).toBe("Maximum 6 players with these settings.");
	expect(describeMaxRacers(1)).toMatch(/^There aren’t enough events for two players/);
});

describe("raceResult", () => {
	const over = (seats: ReturnType<typeof seat>[], winners: number[], endReason = "target") => race(seats, { state: "complete", winners }, { endReason });

	it("speaks to the winner and to the others", () => {
		const game = over([seat("Ada", { score: 10, place: 1 }), seat("Sam", { score: 8, place: 2 })], [0]);
		expect(raceResult(game, 0)).toEqual({ title: "You win!", description: "You win with 10 points.", isMine: true });
		expect(raceResult(game, 1)).toEqual({ title: "Ada wins", description: "Ada wins with 10 points.", isMine: false });
	});

	it("says what decided it", () => {
		const points = over([seat("Ada", { score: 10, place: 1 }), seat("Sam", { score: 10, place: 2 })], [0]);
		expect(raceResult(points, 1).description).toBe("Ada wins with 10 points and the fewest mistakes.");
		const shared = over([seat("Ada", { score: 1, place: 1 }), seat("Sam", { score: 1, place: 1 }), seat("Jo", { place: 3 })], [0, 1]);
		expect(raceResult(shared, 0)).toMatchObject({ title: "Shared win", description: "You and Sam share the win, with 1 point each and equally few mistakes." });
		expect(raceResult(shared, 2).description).toMatch(/^Ada and Sam share the win/);
		expect(raceResult(over([seat("Ada", { place: 1 }), seat("Sam", { out: "left", place: 2 })], [0], "lastStanding"), 0).description).toBe("You are the last player left.");
	});
});
