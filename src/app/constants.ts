// Shared constants for the Common Era Game
// This file contains constants used across multiple components and pages

// Cache key prefix for storing events in localStorage
// Used by both Timeline component and PlayPage to share event data
// Full cache key format: `${EVENT_CACHE_KEY_PREFIX}${gameId}`
export const EVENT_CACHE_KEY_PREFIX = "CE-game-event-cache-";

// Storage key for the user session in localStorage
// This is a GLOBAL session that identifies the user across all games
// The session contains: { _id: string, name: string, isAnonymous: boolean }
// When a user is not logged in, isAnonymous will be true and name will be something like "Anonymous-<uuid>"
export const USER_SESSION_KEY = "CE-userSession";

// Storage key for the current game ID in localStorage
// Used to remember which game the user was last viewing
// This allows returning to the same game after page refresh or navigation
export const CURRENT_GAME_KEY = "CE-currentGameId";

// Storage key for tracking how many games the user has created
// Used to simplify the UI for new users (first-time experience)
export const GAMES_CREATED_COUNT_KEY = "ce-numberOfGamesCreated";

// Storage key marking this browser as one an admin has logged in from.
// Set on admin login and NOT cleared on logout, so the admin's own games stay
// flagged as internal (and out of the usage stats) even after logging out.
export const ADMIN_DEVICE_KEY = "CE-adminDevice";

// Storage key for the hearts, flags and comments this browser has given,
// with their server ids and owner keys (see services/myFeedback.ts). The API
// can't tell anonymous players apart, so the browser remembers.
export const MY_FEEDBACK_KEY = "CE-myFeedback";

// Storage key for the STORAGE_VERSION of the build that last prepared this
// browser's localStorage (see services/storage.ts). When a deploy changes
// the version, cached data from the older build is cleared before React mounts.
export const STORAGE_VERSION_KEY = "CE-storageVersion";

// Difficulty level labels for events
// Used to display human-readable difficulty levels instead of numeric values
// An event's difficulty is the level of education it belongs to for someone
// schooled in the country or continent where it HAPPENED, not worldwide fame.
export const DIFFICULTY_LABELS = {
	1: "Easy",
	2: "Elementary",
	3: "Secondary",
	4: "University",
	5: "PhD",
};

// Status labels for event review workflow
// Maps event status enum values to human-readable display labels
export const STATUS_LABELS = {
	pending: "Pending",
	rejected: "Rejected",
	published: "Published",
};

/**
 * localStorage key prefix for "this player has seen the first-mistake guide"
 * in a given mistake mode: `${prefix}permanent` / `${prefix}fixable`.
 */
export const MISTAKE_GUIDE_SEEN_KEY_PREFIX = "CE-mistake-guide-seen-";
