/** Tests for whose turn it is, in the three kinds of games. */
import { describe, expect, it } from "vitest";
import type { GameState } from "../types";
import { currentPlayerName, isHost, isHotSeat, isMultiDevice, isTurnOf, mayPlay, nextTurn } from "./turns";

const make = (deviceMode: string, seats: unknown, currentTurn = 0) => ({
	deviceMode, seats, players: [{ _id: "a", username: "Ada" }, { _id: "b", username: "Bo" }], state: { currentTurn },
}) as unknown as GameState;
const SEATS = [{ name: "Ada", player: "a" }, { name: "Bo", player: "b" }];

describe("turns", () => {
	it("several devices: only the player in the current seat has the turn", () => {
		const game = make("multiple", SEATS, 1);
		expect(isMultiDevice(game)).toBe(true);
		expect(isHotSeat(game)).toBe(false);
		expect([isTurnOf(game, "a"), isTurnOf(game, "b"), isTurnOf(game, "c")]).toEqual([false, true, false]);
		expect(currentPlayerName(game)).toBe("Bo");
		expect(nextTurn(game)).toBe(0);
		expect([mayPlay(game, "b"), mayPlay(game, "c")]).toEqual([true, false]);
		expect([isHost(game, "a"), isHost(game, "b")]).toEqual([true, false]);
	});

	it("one device: it's always the device's turn", () => {
		const game = make("single", SEATS, 1);
		expect(isHotSeat(game)).toBe(true);
		expect(isTurnOf(game, "a")).toBe(true);
	});

	it("one player: their turn every time", () => {
		const game = make("single", undefined);
		expect(isTurnOf(game, "a")).toBe(true);
		expect(nextTurn(game)).toBe(0);
	});
});
