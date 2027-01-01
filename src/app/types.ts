// Shared TypeScript interfaces for the Common Era Game
// These interfaces are used across multiple components and pages
// Centralizing them here ensures consistency and makes them easy to update

// ============================================================================
// PLAYER TYPES
// ============================================================================

/**
 * Player interface: represents a player in the game
 * Contains all player data including name, identifier, and score
 * This is the Player object as returned from the backend API
 */
export interface Player {
  _id: string;           // Unique identifier for the player
  username: string;         // Display name of the player
  score?: number;       // Optional: current score (used in competitive mode)
}

// ============================================================================
// USER SESSION TYPES
// ============================================================================

/**
 * UserSession interface: represents the currently logged-in user's session
 * This is stored in localStorage and used to identify the user across all pages
 * 
 * Key points:
 * - This is GLOBAL, not scoped to a specific game
 * - It represents the person sitting in front of the screen
 * - When a game is loaded, we match this user against the game's players array
 * - If there's a match, the user is a participant; otherwise, they're a spectator
 * - Starts as anonymous (isAnonymous: true) until user logs in
 * - The _id should match one of the Player._id values in any game this user joins
 */
export interface UserSession {
  _id: string;           // Unique identifier for the user (matches Player._id)
  username: string;         // Display name of the user
  isAnonymous: boolean; // True if user hasn't logged in (default: true)
  // Future: could add avatar, email, etc. when login system is developed
}

// ============================================================================
// GAME STATE TYPES
// ============================================================================

/**
 * GameState interface: represents the complete state of a game
 * Received from the backend API when fetching /games/:id
 * 
 * Structure notes:
 * - gameMode: collaborative (all players work together) or competitive (players compete)
 * - deviceMode: single (one device per game) or multiple (multiple devices per game)
 * - settings: game configuration like target score and turn order
 * - state: contains the actual game state including timeline, turns, etc.
 * - players: array of Player objects participating in this game
 * - remainingEventCount: how many events are left to draw (optional, from API)
 */
/**
 * How mistakes count against the game's lives (settings.strikeLimit).
 * - permanent: every wrong placement costs a life for good.
 * - fixable: a missed card's strikes count only while it is in the missed
 *   pile; placing it correctly later wins those lives back.
 */
export type MistakeMode = "permanent" | "fixable";

/** The mode a new game gets unless a preset or the setup form says otherwise. */
export const DEFAULT_MISTAKE_MODE: MistakeMode = "permanent";

/** What one player did in a game for several players. */
export interface SeatStats {
	placed: number;
	missed: number;
	/** Most cards placed right one after another, over their own turns */
	bestStreak: number;
	/** Median time from drawing a card to placing it; null if they placed none */
	secondsPerCard: number | null;
	/** Competitive games: cards they placed right that somebody else had missed */
	stolen?: number;
}

export interface GameState {
  gameMode: "competitive" | "collaborative";
  deviceMode: "single" | "multiple";
  settings: {
    targetScore: number;    // Target score for victory in competitive mode
    strikeLimit: number;    // Lives: mistakes allowed before defeat
    mistakeMode?: MistakeMode; // How mistakes count; the API defaults to "permanent"
    turnOrder: string;      // Order in which players take turns
  };
  state: {
    state: string;          // Current state: 'lobby', 'underway', 'over'
    victor?: string;        // Player ID of the winner (if game is over)
    winners?: number[];     // Competitive games that are over: who won, as indexes in `seats`
    timelineCollaborative: any[];  // Array of event IDs in the timeline
    canSteal?: boolean;     // Competitive games: the current player placed a card, and may steal one now
    currentTurn: number;    // Whose turn it is: index into seats (several players) or players
    currentEventIndex: number;
    agreedEvents: any[];   // Events that all players have agreed on
    incorrectCardStack: any[];
    mistakeCount?: number;  // Every wrong placement ever made (used by permanent mode)  // Events that were guessed incorrectly
    limbo?: object;        // entire event object that has been drawn but not yet guessed at.
  };
  players: Player[];       // Array of Player objects in this game
	preset?: string; // The ready-made setup it was made with, if nothing was changed
	// What the cards are drawn from. from/to are years, negative for BCE;
	// fromText/toText are the same as the player typed them ("13.8 billion years
	// ago"). tagNames goes with tags (ids), in the same order.
	stack?: {
		from?: string; to?: string; fromText?: string; toText?: string;
		difficultyMin?: number; difficultyMax?: number;
		tags?: string[]; tagNames?: string[];
	};
	// Games for several players: who is playing, in turn order. `player` is the
	// account's or guest's id, or null for a name used once on a shared device.
	// See src/app/game/turns.ts.
	seats?: {
		name: string;
		player: string | null;
		isGuest?: boolean;
		// Competitive games, once started: this player's own cards and hearts.
		// See src/app/game/race.ts.
		timeline?: string[]; // ids of the events
		missed?: any[]; // like incorrectCardStack
		mistakes?: number; // every wrong placement
		heartsLost?: number; // can be less, in fixable mode
		score?: number; // cards placed
		out?: "hearts" | "left"; // why they stopped playing
		place?: number; // at the end: 1 = won
	}[];
	maxPlayers?: number; // Competitive games: how many can join with these settings
	inviteHash?: number; // Several devices: the code in the invite link
	updatedAt?: string; // When it last changed: tells which of two copies is newer
	// Games for several players, once they're over: what each seat did, in the
	// order of `seats`. Missing on older hot-seat games.
	seatStats?: SeatStats[];
	// Several devices: the game somebody started with "Play again", and who
	nextGame?: { _id: string; startedBy: string; name: string };
	endReason?: "target" | "allPlaced" | "outOfHearts" | "surrender" | "lastStanding"; // Once it's over
  remainingEventCount?: number;  // How many events are left to draw
	viewData: {}; // snippets that the view layer uses that do not need to be sent to the api.
}

// ============================================================================
// EVENT TYPES
// ============================================================================

/**
 * Feedback interface: represents user feedback on an event
 * Fetched from the API alongside event data
 * 
 * Note: player can be either a string ID or an object with username.
 * Use getPlayerName() helper to safely extract the display name.
 */
export interface Feedback {
  _id: string;
  event: string;         // Event ID this feedback belongs to
  player: string | { _id: string; username?: string }; // Player ID or player object with username
  playerName?: string;   // Optional direct player name field (fallback)
  type: "favorite" | "flag" | "comment";  // Type of feedback action
  reason?: string;       // Optional reason for flag feedback
  text?: string;      // Optional comment text
  isResolved: boolean;   // Whether this feedback has been addressed
  createdAt: string;    // ISO date string
  updatedAt: string;    // ISO date string
  __v: number;          // MongoDB version key
}

/**
 * Event interface: represents a historical event card in the game
 * These are fetched from the /events endpoint or cached in localStorage
 */
export interface Event {
  _id: string;
  title: string;
  name?: string;          // Alternative to title
  // Wall-clock ISO string from the API, e.g. "1260-05-05T00:00:00.000Z" (a
  // string at runtime, not a Date). CE events always have it. BCE events may
  // have it for month/day/time, but then its YEAR is meaningless: use dateBCE.
  // Read it with UTC getters, or via src/app/utils.ts / src/app/eventDates.ts.
  date?: string;
  dateBCE?: number | null;   // negative integer year for BCE events: -44 = 44 BCE (no year 0)
	datePrecision: "minute" | "hour" | "day" | "month" | "year" | "decade" | "century" | "millennium" | "million-years" | "exact",
  description?: string;   // Detailed description of the event
  strikes?: object[];     // Array of {player IDs & the date ranges} who got this wrong
  fromSeat?: number;      // Competitive games, the card in hand: whose missed pile it came from (index in `seats`)
  tags?: string[];        // Array of tag IDs associated with this event
  feedbacks?: Feedback[]; // Array of feedback objects for this event
	difficulty?: number; // 1-5
  sources?: string[]; // Array of source URLs
	dateSortIndex?: number; // Calculated timestamp for sorting, not persisted
  status?: 'pending' | 'rejected' | 'published'; // Review workflow status
  // Admin views only: the player who submitted it through /contribute, or
  // null when an admin added it.
  submitter?: { _id: string; username: string; contributorBlocked?: boolean } | null;

}

export interface Strike {
	playerId: string;
	rangeKnownBad?: string;
	/** The tried gap: the timeline event just before it (missing at the start of the timeline) */
	earlierEventId?: string;
	/** The tried gap: the timeline event just after it (missing at the end of the timeline) */
	laterEventId?: string;
}
// ============================================================================
// GAME END TYPES
// ============================================================================

/**
 * Represents the result of a game for display in GameEndScreen
 * Used to pass data between PlayPage and GameEndScreen component
 */
export interface GameResult {
  isVictory: boolean;     // Whether the game ended in victory
  gameMode: "competitive" | "collaborative";
  players: Player[];
  timelineLength: number;
  incorrectCount: number;
  remainingEvents: number;
}



export interface Preset {
	_id?: string;
	name: string;
	mistakeMode?: MistakeMode; // Optional: presets are about content, but may pin a mode
	// maxEvents: number;
	// strikeLimit: number;
	beginningFrom: string;
	upThrough: string;
	/** Difficulty range, 1-5, both ends included. Missing from an older API: use the default range. */
	difficultyMin?: number;
	difficultyMax?: number;
	filterTags: string[];
	isDefault?: boolean;
	tagNames?: string[];
	hidden?: boolean; // Admin views only: not offered to players
}
