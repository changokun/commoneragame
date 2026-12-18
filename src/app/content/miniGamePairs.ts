/**
 * The homepage mini-game's pairs of events ("Which came first?"), picked by
 * hand. One pair is chosen at random each time, and its two cards are shown
 * in random order, so the order in here doesn't matter.
 *
 * Each environment has its own database, so each has its own ids. An event's
 * id is at the end of its edit page's address (/admin/events/edit/<id>).
 *
 * A good pair: two published events from the same century, in different
 * years, easy enough for someone's first try. The same century matters: the
 * cards show "18??" or "19??", so two centuries would give the answer away. A pair with a missing or unpublished event is skipped.
 */

/** Two event ids. */
export type EventPair = [string, string];

/** The live site's database. */
const PRODUCTION_PAIRS: EventPair[] = [
	["6accf638eeb3db27d058b4ed", "6accf638eeb3db27d058b4f1"], // First Test-Tube Baby Is Born, Chernobyl Nuclear Disaster
	["6accf638eeb3db27d058b493", "6accf638eeb3db27d058b4fc"],
	["6accf638eeb3db27d058b498", "6accf638eeb3db27d058b48b"]
];

/** The local dev database. */
const DEV_PAIRS: EventPair[] = [
	["6ac3c031bdf689d6cf848641", "6ac3c031bdf689d6cf84863d"], // Euro Is Introduced, Chernobyl Nuclear Disaster
	["6ac3c031bdf689d6cf8485e2", "6ac3c031bdf689d6cf8485e0"]
];

// import.meta.env.DEV is Vite's own flag: true under `npm run dev`, false in
// a build. It matches which API is used (.env.development vs .env).
export const MINI_GAME_PAIRS: EventPair[] = import.meta.env.DEV ? DEV_PAIRS : PRODUCTION_PAIRS;
