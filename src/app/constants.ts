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

// Storage key for the events this browser has already favourited, so the
// heart can't be pressed twice for the same event. The API can't de-duplicate
// anonymous favourites (every anonymous player is the same account).
export const FAVORITED_EVENTS_KEY = "CE-favoritedEvents";

// Difficulty level labels for events
// Used to display human-readable difficulty levels instead of numeric values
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
