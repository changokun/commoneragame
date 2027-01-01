/**
 * Games on several devices: joining by code, and what the host can do. The API
 * side is game-phase-api `games/common-era/routes/multiplayer.js`.
 *
 * Somebody without an account joins as a guest: the API makes a player just for
 * them, and its token takes the place of the shared anonymous one (auth.ts).
 * That token is their seat, so a guest can come back only in this browser.
 */

import { getApiUrl } from "../config";
import type { GameState } from "../types";
import { playerFetch, setAuth } from "./auth";
import { PAGE_ID } from "./live";

/** Who the API says this player is, when they make or join a game. */
export interface Seated {
	playerId: string;
	name: string;
	/** Only for guests */
	token?: string;
}

/** An error the API explained in words, safe to show the player as is. */
export class MultiplayerError extends Error {
	constructor(message: string, readonly status: number, readonly code?: string) {
		super(message);
		this.name = "MultiplayerError";
	}
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
	let response: Response;
	try {
		response = await playerFetch(`${getApiUrl()}${path}`, {
			method,
			headers: { "Content-Type": "application/json", "X-Live-Client": PAGE_ID },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch {
		throw new MultiplayerError("We can’t reach the game server. Please try again.", 0);
	}
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new MultiplayerError(data.message || "Something went wrong. Please try again.", response.status, data.code);
	return data as T;
}

/** From now on, this browser is that guest. Does nothing for an account. */
export function becomeGuest({ token, playerId, name }: Seated): void {
	if (token) setAuth(token, playerId, name);
}

/** The game behind an invite code. */
export const getInvite = (code: string) => send<GameState>("GET", `/invites/${encodeURIComponent(code)}`);

/** Take a seat. `name` isn't needed with an account. */
export async function joinGame(code: string, name?: string): Promise<GameState> {
	const game = await send<GameState & { you: Seated }>("POST", `/invites/${encodeURIComponent(code)}/join`, { name });
	becomeGuest(game.you);
	return game;
}

/**
 * Play another game with the same players and settings. On several devices the
 * first player to ask makes the game, and this gives the others a seat in it.
 * On one device play starts at once.
 */
export const playAgain = (gameId: string) => send<GameState & { you?: Seated }>("POST", `/games/${gameId}/again`);

/** Where to go for a game: its waiting list, or the game itself. */
export const gameAddress = (game: GameState) =>
	(game.state.state === "lobby" ? `/join-game/${game.inviteHash}` : `/play/${game._id}`);

/** Host only, before the start: new settings, in the shape POST /games takes them. */
export const changeSettings = (gameId: string, settings: object) => send<GameState>("PATCH", `/games/${gameId}/setup`, settings);

/** Host only. */
export const startGame = (gameId: string) => send<GameState>("POST", `/games/${gameId}/start`);

/** Take a player out: yourself before the start, or anybody else if you're the host. */
export const removePlayer = (gameId: string, playerId: string) => send<GameState>("DELETE", `/games/${gameId}/seats/${playerId}`);

/** Pass over the player whose turn it is. Anybody may, once that player is offline. */
export const skipPlayer = (gameId: string, playerId: string) => send<GameState>("POST", `/games/${gameId}/skip`, { playerId });

/** "123456789" as people read it out: "123 456 789". */
export const formatCode = (code: number | string) => String(code).replace(/(\d{3})(?=\d)/g, "$1 ");

/** The link to share. */
export const inviteLink = (code: number | string) => `${window.location.origin}/join-game/${code}`;
