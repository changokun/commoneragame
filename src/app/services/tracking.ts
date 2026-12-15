/**
 * Usage tracking: the extra facts the game sends to the API so the admin
 * stats screen (/admin/stats) can describe how the game is actually played.
 *
 * Nothing here identifies a player. We send:
 * - the browser's timezone name, so "time of day" is the player's own time
 * - whether an admin has ever logged in from this browser ("internal"), so
 *   the admin's own test games can be left out of the stats
 * - the preset a game was started from
 * Per-move facts (miss distance) and why a game ended are sent with the moves
 * and end of game themselves; see game/placement.ts and game/gameEnd.ts.
 */

import { ADMIN_DEVICE_KEY, FAVORITED_EVENTS_KEY } from "../constants";

/** Fields added to every POST /games body. */
export interface GameTrackingFields {
	timezone?: string;
	internal: boolean;
	preset?: string;
}

/** Remember that an admin uses this browser. Called on admin login. */
export function markAdminDevice(): void {
	localStorage.setItem(ADMIN_DEVICE_KEY, "1");
}

/** Has an admin ever logged in from this browser? */
export function isAdminDevice(): boolean {
	return localStorage.getItem(ADMIN_DEVICE_KEY) === "1";
}

/**
 * The browser's IANA timezone name, e.g. "Europe/Berlin", or undefined if the
 * browser won't say. Intl.DateTimeFormat().resolvedOptions() reports the
 * timezone the OS is set to; it's not location tracking.
 */
export function browserTimezone(): string | undefined {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
	} catch {
		return undefined;
	}
}

/**
 * The tracking fields for a new game.
 * @param preset - the preset the game was started from, unchanged; omit for custom games
 */
export function gameTrackingFields(preset?: string): GameTrackingFields {
	return {
		timezone: browserTimezone(),
		internal: isAdminDevice(),
		...(preset ? { preset } : {}),
	};
}

/** The event ids this browser has favourited (empty if unreadable). */
function favoritedIds(): string[] {
	try {
		const parsed = JSON.parse(localStorage.getItem(FAVORITED_EVENTS_KEY) || "[]");
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return []; // corrupted value: start over rather than break the heart button
	}
}

/**
 * Has this browser already favourited the event? The API counts every
 * anonymous favourite (all anonymous players share one account), so the
 * browser is the only place a repeat can be stopped.
 */
export function hasFavorited(eventId: string): boolean {
	return favoritedIds().includes(eventId);
}

/** Remember that this browser favourited the event. */
export function rememberFavorite(eventId: string): void {
	const ids = favoritedIds();
	if (!ids.includes(eventId)) {
		localStorage.setItem(FAVORITED_EVENTS_KEY, JSON.stringify([...ids, eventId]));
	}
}
