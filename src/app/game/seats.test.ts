/** Tests for the players' list of a shared game, and for whose turn it is. */
import { describe, expect, it } from "vitest";
import { newSeat, seatProblem, seatsForApi, withHost } from "./seats";
import { currentPlayerName, mayPlay, nextTurn } from "./turns";
import type { GameState } from "../types";

const ada = { _id: "p1", username: "Ada", email: "a@example.com", emailVerified: true, contributorBlocked: false };
const host = () => newSeat({ isHost: true, name: "Ada" });
const friend = () => newSeat({ name: "Bo", linked: { accountId: "p2", token: "T2" } });

describe("seats", () => {
	it("sends names, the host and proven accounts in order, without empty rows", () => {
		expect(seatsForApi([newSeat({ name: " Sam " }), newSeat(), host(), friend()]))
			.toEqual([{ name: "Sam" }, { isHost: true }, { token: "T2" }]);
	});

	it("finds the first problem, and says which row it's about", () => {
		const short = newSeat({ name: "J" });
		const double = newSeat({ name: "ADA" });
		expect(seatProblem([host(), newSeat()])).toEqual({ message: "Please name at least 2 players." });
		expect(seatProblem([host(), short])?.seatId).toBe(short.id);
		expect(seatProblem([host(), double])?.seatId).toBe(double.id);
		expect(seatProblem([host(), friend(), newSeat()])).toBeNull();
	});

	it("follows the signed-in account: renamed, or signed out", () => {
		const seats = [host(), newSeat({ name: "Sam" })];
		expect(withHost(seats, { ...ada, username: "Ada L" }).map((s) => s.name)).toEqual(["Ada L", "Sam"]);
		expect(withHost(seats, null).map((s) => s.name)).toEqual(["Sam"]);
	});
});

describe("turns", () => {
	const game = (currentTurn: number, seats?: GameState["seats"]) => ({
		players: [{ _id: "p1", username: "Ada" }, { _id: "p2", username: "Bo" }],
		seats, state: { currentTurn },
	}) as unknown as GameState;
	const seats = [{ name: "Sam", player: null }, { name: "Ada", player: "p1" }, { name: "Bo", player: "p2" }];

	it("goes round the seats and starts again", () => {
		expect(currentPlayerName(game(2, seats))).toBe("Bo");
		expect(nextTurn(game(0, seats))).toBe(1);
		expect(nextTurn(game(2, seats))).toBe(0);
	});

	it("stays with the one player in a game without seats", () => {
		expect(nextTurn(game(0))).toBe(0);
		expect(currentPlayerName(game(0))).toBe("Ada");
	});

	it("lets only the device's player move in a shared game", () => {
		expect(mayPlay(game(0, seats), "p1")).toBe(true);
		expect(mayPlay(game(0, seats), "p2")).toBe(false);
		expect(mayPlay(game(0), "p2")).toBe(true);
	});
});
