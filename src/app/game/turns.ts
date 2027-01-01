/**
 * Turn rules: who may play this game, and whose turn it is.
 *
 * Games for several players have `seats`, in turn order, and
 * `state.currentTurn` points into that list. There are two kinds:
 * - One device ("hot-seat"): the device's player comes first in `players` and
 *   sends everybody's moves.
 * - Several devices: every seat has its own player, who makes their own moves.
 *   The host, who made the game, comes first in `players`.
 * A game without seats has one player: the one in `players`.
 */

import type { GameState } from "../types";

/** Do several players build this timeline together, on one device or on several? */
export function isTeamGame(game: GameState): boolean {
	return Boolean(game.seats?.length);
}

/** Do several players share this game's device? */
export function isHotSeat(game: GameState): boolean {
	return isTeamGame(game) && game.deviceMode !== "multiple";
}

/** Does every player have their own device? */
export function isMultiDevice(game: GameState): boolean {
	return isTeamGame(game) && game.deviceMode === "multiple";
}

/**
 * May this player make moves in the game? In a hot-seat game only the device's
 * player may. Another player with an account gets the result in their stats,
 * but only watches when they open the game on their own device.
 */
export function mayPlay(game: GameState, playerId: string | undefined): boolean {
	const allowed = isHotSeat(game) ? game.players.slice(0, 1) : game.players;
	return allowed.some((player) => player._id === playerId);
}

/**
 * May this player draw or place a card right now? In a hot-seat game it's always
 * "this device's" turn: somebody here plays.
 */
export function isTurnOf(game: GameState, playerId: string): boolean {
	if (isHotSeat(game)) return mayPlay(game, playerId);
	const turn = game.state.currentTurn;
	return (isMultiDevice(game) ? game.seats![turn]?.player : game.players[turn]?._id) === playerId;
}

/** Several devices: did this player make the game? */
export function isHost(game: GameState, playerId: string | undefined): boolean {
	return game.players[0]?._id === playerId;
}

/** The name of the player whose turn it is. */
export function currentPlayerName(game: GameState): string {
	const turn = game.state.currentTurn;
	return game.seats?.[turn]?.name ?? game.players[turn]?.username ?? `Player ${turn + 1}`;
}

/**
 * Whose turn comes after this one, as an index. The API does the same after
 * every placement, right or wrong; this keeps the screen in step with it.
 */
export function nextTurn(game: GameState): number {
	// % (remainder) wraps around: after the last seat comes seat 0.
	return isTeamGame(game) ? (game.state.currentTurn + 1) % game.seats!.length : game.state.currentTurn;
}
