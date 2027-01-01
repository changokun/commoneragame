/**
 * Storage: everything the game keeps in this browser's localStorage, and how
 * it survives a deploy.
 *
 * WHY THIS EXISTS
 * localStorage outlives deploys. A new build reads whatever an old build
 * wrote, and if the shape or meaning changed, the game can break until the
 * player clears their storage by hand. This module stops that in two ways:
 *
 * 1. A storage version. `prepareStorage()` runs in main.tsx before React
 *    mounts. If the browser's data was written by a build with a different
 *    STORAGE_VERSION, it deletes everything that can be rebuilt from the API
 *    (the caches) and keeps what can't (who the player is, what they gave).
 *    Bump STORAGE_VERSION in any change that makes old cached data wrong.
 *
 * 2. Reads that can't throw. Every JSON read goes through `readJson()`, which
 *    returns a default for a missing, corrupt or wrongly shaped value, and
 *    writes go through `write()`, which never throws (full storage, private
 *    browsing). Bad data costs a refetch, never a broken page.
 *
 * WHAT IS KEPT AND WHAT IS NOT
 * | Kind          | Keys                                          | On a version change |
 * |---------------|-----------------------------------------------|---------------------|
 * | Identity      | CE-JWT, CE-PlayerId, CE-guest, CE-account, admin keys | kept                |
 * | Player record | CE-myFeedback, games-created count, guide flags, CE-emojiMuted | kept (add a migration if its shape changes) |
 * | Cache         | CE-game-event-cache-*, CE-currentGameId, anything else starting CE- | deleted |
 *
 * The rule is an allow-list (KEPT_KEYS / KEPT_PREFIXES), so a cache key added
 * later is cleared by default; a key that must survive has to be listed.
 * Keys of other software on the same site (e.g. analytics) don't start with
 * "CE-" / "ce-" and are never touched.
 *
 * Identity keys are still read and written by their own services
 * (auth.ts, adminAuth.ts, account.ts, myFeedback.ts, tracking.ts); this module
 * owns the caches, the saved game and the small player records.
 */

import type { Event } from "../types";
import {
	EVENT_CACHE_KEY_PREFIX,
	CURRENT_GAME_KEY,
	GAMES_CREATED_COUNT_KEY,
	ADMIN_DEVICE_KEY,
	MY_FEEDBACK_KEY,
	MISTAKE_GUIDE_SEEN_KEY_PREFIX,
	STORAGE_VERSION_KEY,
} from "../constants";

// ---------------------------------------------------------------------------
// Version and what survives it
// ---------------------------------------------------------------------------

/**
 * The shape of what this build stores. Bump it (any new number) when a
 * change makes data an older build stored wrong for this one: a new field the
 * code relies on in cached events, a renamed key, a changed meaning.
 *
 * History:
 * 1 - first versioned build (2026-12-15). Browsers with no version get
 *     their caches cleared once.
 */
export const STORAGE_VERSION = 1;

/** The token of a guest whose games the account is still to get (services/account.ts). */
export const GUEST_TO_CLAIM_KEY = "CE-guestToClaim";

/** "1" when this player doesn't want to see the others' emoji. */
const EMOJI_MUTED_KEY = "CE-emojiMuted";

/** Keys that survive a version change: they can't be rebuilt from the API. */
const KEPT_KEYS = new Set<string>([
	"CE-JWT", // player token (services/auth.ts)
	"CE-PlayerId", // player id (services/auth.ts)
	"CE-guest", // a guest's name (services/auth.ts)
	GUEST_TO_CLAIM_KEY,
	"CE-account", // signed-in account details (services/account.ts)
	"CE-Admin-Token", // admin token (services/adminAuth.ts)
	ADMIN_DEVICE_KEY,
	MY_FEEDBACK_KEY,
	GAMES_CREATED_COUNT_KEY,
	EMOJI_MUTED_KEY,
	STORAGE_VERSION_KEY,
]);

/** Key prefixes that survive a version change. */
const KEPT_PREFIXES = [MISTAKE_GUIDE_SEEN_KEY_PREFIX];

/** Only keys starting with one of these belong to the game. */
const OUR_PREFIXES = ["CE-", "ce-"];

/**
 * Migrations for KEPT data whose shape changes. `MIGRATIONS[n]` turns data
 * stored by version n-1 into version n. Caches need none: they're deleted.
 * Leave a version out when it changed only caches.
 *
 * Example for a future version 2 that renames a field in CE-myFeedback:
 *   2: () => { const old = readJson(MY_FEEDBACK_KEY, {}, isRecord); write(MY_FEEDBACK_KEY, convert(old)); },
 */
const MIGRATIONS: Record<number, () => void> = {};

/** Is this key a cache (safe to delete), not identity or a player record? */
export function isDisposableKey(key: string): boolean {
	if (!OUR_PREFIXES.some((prefix) => key.startsWith(prefix))) return false; // not ours
	if (KEPT_KEYS.has(key)) return false;
	return !KEPT_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/**
 * Bring this browser's stored data up to this build's STORAGE_VERSION.
 * Call once, before React mounts (main.tsx), so no component ever reads
 * data from an older build.
 *
 * - Same version: nothing to do.
 * - Older or missing: run the migrations in between, then delete the caches.
 * - Newer (the site was rolled back): no migrations, delete the caches.
 *
 * Never throws: if storage is unavailable the game simply runs uncached.
 *
 * @returns what was done, for logging and tests
 */
export function prepareStorage(): { from: number | null; cleared: string[] } {
	try {
		const raw = localStorage.getItem(STORAGE_VERSION_KEY);
		const from = raw === null ? null : Number(raw);
		if (from === STORAGE_VERSION) return { from, cleared: [] };

		// Migrations only run forward, from the stored version to this one.
		if (from !== null && from < STORAGE_VERSION) {
			for (let v = from + 1; v <= STORAGE_VERSION; v++) {
				try {
					MIGRATIONS[v]?.();
				} catch (error) {
					console.error(`Storage migration to version ${v} failed:`, error);
				}
			}
		}

		// Collect first, then delete: removing while looping over
		// localStorage.key(i) shifts the indexes and skips keys.
		const cleared: string[] = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (key && isDisposableKey(key)) cleared.push(key);
		}
		cleared.forEach((key) => localStorage.removeItem(key));

		localStorage.setItem(STORAGE_VERSION_KEY, String(STORAGE_VERSION));
		if (cleared.length) console.info(`Storage updated from version ${from ?? "none"} to ${STORAGE_VERSION}; cleared ${cleared.length} cached item(s).`);
		return { from, cleared };
	} catch (error) {
		console.error("Could not prepare local storage:", error);
		return { from: null, cleared: [] };
	}
}

// ---------------------------------------------------------------------------
// Safe low-level access
// ---------------------------------------------------------------------------

/** A plain object (not null, not an array). Handy as a readJson() check. */
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Read and parse a JSON value. Returns `fallback` if the key is missing, the
 * JSON is corrupt, the value fails `isValid`, or storage can't be read.
 * A corrupt value is removed so it isn't parsed again on every read.
 *
 * @param key - the localStorage key
 * @param fallback - what to return when there's nothing usable
 * @param isValid - type guard for the parsed value's shape
 */
export function readJson<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
	let raw: string | null;
	try {
		raw = localStorage.getItem(key);
	} catch {
		return fallback; // storage disabled
	}
	if (raw === null) return fallback;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (isValid(parsed)) return parsed;
	} catch {
		// fall through: corrupt JSON
	}
	console.warn(`Ignoring unreadable stored value for ${key}`);
	remove(key);
	return fallback;
}

/**
 * Store a string. Never throws.
 * @returns false if the browser refused (storage full or disabled)
 */
export function write(key: string, value: string): boolean {
	try {
		localStorage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
}

/** Read a string, or null if missing or storage is unavailable. Never throws. */
export function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** Remove a key. Never throws. */
export function remove(key: string): void {
	try {
		localStorage.removeItem(key);
	} catch {
		// nothing to do
	}
}

// ---------------------------------------------------------------------------
// Per-game event cache
// ---------------------------------------------------------------------------

/** Event id -> event, as cached for one game. */
export type EventCache = Record<string, Event>;

/** Is this a cache of event objects (each with an _id)? */
function isEventCache(value: unknown): value is EventCache {
	return isRecord(value) && Object.values(value).every((event) => isRecord(event) && typeof event._id === "string");
}

/** The localStorage key of one game's event cache. */
function eventCacheKey(gameId: string): string {
	return `${EVENT_CACHE_KEY_PREFIX}${gameId}`;
}

/**
 * The events cached for a game (an empty object if none or unreadable).
 * Used by PlayPage and Timeline, which share one cache per game.
 */
export function readEventCache(gameId: string): EventCache {
	return readJson<EventCache>(eventCacheKey(gameId), {}, isEventCache);
}

/**
 * Add events to a game's cache (merged with what's there) and return the
 * new cache. If storage is full, the caches of every OTHER game are dropped
 * and the write tried once more; if it still fails the game carries on, it
 * will just fetch these events again next time.
 *
 * @param gameId - the game the events belong to
 * @param events - events to add or replace, by _id
 */
export function cacheEvents(gameId: string, events: Event[]): EventCache {
	const next: EventCache = { ...readEventCache(gameId) };
	for (const event of events) {
		if (event?._id) next[event._id] = event;
	}
	const json = JSON.stringify(next);
	if (!write(eventCacheKey(gameId), json)) {
		clearEventCaches(gameId);
		write(eventCacheKey(gameId), json);
	}
	return next;
}

/** Delete one game's event cache (when the game is over or can't be loaded). */
export function clearEventCache(gameId: string): void {
	remove(eventCacheKey(gameId));
}

/**
 * Delete every game's event cache, except optionally one.
 * @param exceptGameId - a game whose cache to keep
 */
export function clearEventCaches(exceptGameId?: string): void {
	const keep = exceptGameId ? eventCacheKey(exceptGameId) : null;
	try {
		const keys: string[] = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (key?.startsWith(EVENT_CACHE_KEY_PREFIX) && key !== keep) keys.push(key);
		}
		keys.forEach(remove);
	} catch {
		// storage unavailable: nothing cached anyway
	}
}

// ---------------------------------------------------------------------------
// The saved game (for "Resume" and /play with no id)
// ---------------------------------------------------------------------------

/** The game this browser last played, or null. */
export function getSavedGameId(): string | null {
	return read(CURRENT_GAME_KEY);
}

/** Remember the game being played, so /play and "Resume" can return to it. */
export function saveGameId(gameId: string): void {
	write(CURRENT_GAME_KEY, gameId);
}

/**
 * Stop offering a game for "Resume" (when it's over). Only removes the saved
 * id if it's this game, so finishing an old game in one tab doesn't drop
 * the game another tab is playing.
 */
export function forgetSavedGameId(gameId: string): void {
	if (getSavedGameId() === gameId) remove(CURRENT_GAME_KEY);
}

/**
 * Forget a game entirely: the saved id (if it's this game) and its event
 * cache. Called when a game can no longer be loaded.
 */
export function forgetGame(gameId: string): void {
	forgetSavedGameId(gameId);
	clearEventCache(gameId);
}

// ---------------------------------------------------------------------------
// Small player records
// ---------------------------------------------------------------------------

/** Has this player muted the emoji of the others? */
export const isEmojiMuted = (): boolean => read(EMOJI_MUTED_KEY) === "1";

/** Remember it for the next games too. */
export function saveEmojiMuted(isMuted: boolean): void {
	if (isMuted) write(EMOJI_MUTED_KEY, "1");
	else remove(EMOJI_MUTED_KEY);
}

/** How many games this browser has created (0 if unknown or unreadable). */
export function getGamesCreatedCount(): number {
	const count = parseInt(read(GAMES_CREATED_COUNT_KEY) ?? "0", 10);
	return Number.isFinite(count) && count > 0 ? count : 0;
}

/** Count one more created game; returns the new count. */
export function incrementGamesCreatedCount(): number {
	const next = getGamesCreatedCount() + 1;
	write(GAMES_CREATED_COUNT_KEY, String(next));
	return next;
}

/**
 * Mark a one-time guide as seen. Returns true the FIRST time only, so the
 * caller shows the guide exactly once per browser.
 *
 * @param name - which guide, e.g. the mistake mode ("permanent")
 */
export function markMistakeGuideSeen(name: string): boolean {
	const key = `${MISTAKE_GUIDE_SEEN_KEY_PREFIX}${name}`;
	if (read(key)) return false;
	write(key, "1");
	return true;
}
