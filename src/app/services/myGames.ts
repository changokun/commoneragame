/**
 * The signed-in player's own games: private results for the account page, and
 * the unfinished game to offer as "Resume". The API side is game-phase-api
 * `games/common-era/routes/accounts.js`. Anonymous players have neither,
 * because they all share one player on the server.
 */

import { getApiUrl } from '../config';
import { AccountError, signOut } from './account';
import { getToken } from './auth';

/** The player's results over all finished games with at least one move. */
export interface PlayerStats {
	played: number;
	won: number;
	/** Percentage of games won; null without games */
	winRate: number | null;
	/** Percentage of cards placed right on the first try; null without games */
	accuracy: number | null;
	/** Wins in a row, up to the latest game */
	currentStreak: number;
	longestStreak: number;
}

/**
 * GET an account route. Throws AccountError if the API refuses; a 401 (the
 * sign-in expired) also signs the player out.
 */
async function getMine<T>(path: string): Promise<T> {
	const token = getToken();
	const response = await fetch(`${getApiUrl()}${path}`, { headers: { Authorization: `Bearer ${token}` } });
	// Only if it's still the token we sent: the player may have signed in again.
	if (response.status === 401 && getToken() === token) signOut();
	if (!response.ok) throw new AccountError('Could not load your games.', response.status);
	return response.json();
}

/** The signed-in player's results. */
export const getMyStats = () => getMine<PlayerStats>('/auth/me/stats');

/** The id of the account's latest unfinished game, from any device, or null. */
export const getMyCurrentGameId = async (): Promise<string | null> =>
	(await getMine<{ gameId: string | null }>('/auth/me/current-game')).gameId;
