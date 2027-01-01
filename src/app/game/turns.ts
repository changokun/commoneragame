/**
 * Turn rules: who may play this game, and whose turn it is.
 *
 * In a hot-seat game several named players share one device. The API sends
 * them as `seats`, in turn order, and `state.currentTurn` points into that
 * list. The device's player comes first in `players` and sends everybody's
 * moves. A game without seats has one player: the one in `players`.
 */

import type { GameState } from "../types";

/** Do several players share this game's device? */
export function isHotSeat(game: GameState): boolean {
	return Boolean(game.seats?.length);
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
	return isHotSeat(game) ? (game.state.currentTurn + 1) % game.seats!.length : game.state.currentTurn;
}
