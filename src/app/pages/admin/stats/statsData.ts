/**
 * The admin usage-stats data: the shape GET /admin/stats returns, and plain
 * functions that reshape it for the charts and tables.
 *
 * No React here, so every function can be unit-tested directly
 * (statsData.test.ts). The components in this folder only render.
 */

/** Why a game ended, or the state it was left in (statsService OUTCOMES in the API). */
export type Outcome = "target" | "allPlaced" | "outOfHearts" | "surrender" | "abandoned" | "inProgress" | "unknown" | "lastStanding";

/** One day of games, counted by outcome. */
export type DayCounts = { date: string } & Record<Outcome, number>;

/** Per-event numbers. Index 0/1/2 of tries, misses and missRates = 1st, 2nd, 3rd-or-later try. */
export interface CardStat {
	eventId: string;
	title: string;
	adminDifficulty: number | null;
	draws: number;
	tries: [number, number, number];
	misses: [number, number, number];
	missRates: [number | null, number | null, number | null];
	medianMissGaps: number | null;
	medianMissYears: number | null;
	medianDecideSeconds: number | null;
	favorites: number;
	flags: Record<string, number>;
	flagCount: number;
}

/** Events players submitted on one (UTC) day, counted by their status now. */
export interface ContributionDay {
	date: string;
	published: number;
	pending: number;
	rejected: number;
}

/** A row of the tags or presets table. */
export interface TopicStat {
	name: string;
	games: number;
	finished: number;
	won: number;
}

/** The whole GET /admin/stats response. */
export interface UsageStats {
	range: { from: string; to: string };
	settings: { pauseMinutes: number; abandonHours: number };
	totals: {
		started: number;
		finished: number;
		won: number;
		abandoned: number;
		inProgress: number;
		withMoves: number;
		medianActiveMinutes: number | null;
		medianMoves: number | null;
		medianDeckPlacedPercent: number | null;
	};
	perDay: DayCounts[];
	/** 7 rows (Monday first) x 24 hours, in each player's local time */
	heatmap: number[][];
	durations: { label: string; count: number }[];
	mistakesPerGame: { mistakes: number; count: number }[];
	heartsRanOutAt: { timelineLength: number; count: number }[];
	bySettings: { hearts: number | null; mistakeMode: string; games: number; won: number }[];
	dropOff: { moves: number; count: number }[];
	tags: TopicStat[];
	presets: TopicStat[];
	cards: CardStat[];
	/** Missing when the API is older than this page */
	contributions?: {
		perDay: ContributionDay[];
		/** pending now, whenever they were submitted */
		waitingForReview: number;
	};
}

/** The four outcome groups the per-day chart stacks, in fixed colour order. */
export interface DayGroups {
	date: string;
	won: number;
	outOfHearts: number;
	surrender: number;
	abandoned: number;
	/** still being played, or ended by a client that sent no reason */
	other: number;
}

/**
 * Folds the outcomes into the groups the per-day chart shows.
 * All ways of winning are one "won" series (a competitive game always has a
 * winner, so it's one of them): the chart is about whether people
 * finish and how, and two shades of winning would crowd it.
 */
export function groupDay(day: DayCounts): DayGroups {
	return {
		date: day.date,
		won: day.target + day.allPlaced + (day.lastStanding ?? 0), // ?? 0: an older API doesn't send it
		outOfHearts: day.outOfHearts,
		surrender: day.surrender,
		abandoned: day.abandoned,
		other: day.inProgress + day.unknown,
	};
}

/** "12 of 40" as a whole percent, or "–" when there's nothing to divide by. */
export function percent(part: number, whole: number): string {
	return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–";
}

/**
 * Which of the five heatmap shades a count gets: 0 for no games, then 1–5
 * spread evenly up to the busiest hour. A fixed 5-step scale is easier to
 * read than a continuous one and keeps the colours in theme tokens.
 */
export function heatLevel(count: number, max: number): number {
	if (count <= 0 || max <= 0) return 0;
	return Math.min(5, Math.ceil((count / max) * 5));
}

/** The columns the card table can be sorted by. */
export type CardSort = "draws" | "miss1" | "miss2" | "miss3" | "missYears" | "favorites" | "flags";

/**
 * Cards to show, sorted (highest first) and filtered.
 * Cards with fewer than `minDraws` draws are hidden: one unlucky game
 * shouldn't put a card at the top of "hardest". Cards with only feedback (no
 * draws in the range) are kept when minDraws is 0.
 * Sorting by a miss rate puts cards with no tries at that attempt last.
 */
export function sortCards(cards: CardStat[], sort: CardSort, minDraws: number): CardStat[] {
	const value = (c: CardStat): number => {
		switch (sort) {
			case "draws": return c.draws;
			case "miss1": return c.missRates[0] ?? -1;
			case "miss2": return c.missRates[1] ?? -1;
			case "miss3": return c.missRates[2] ?? -1;
			case "missYears": return c.medianMissYears ?? -1;
			case "favorites": return c.favorites;
			case "flags": return c.flagCount;
		}
	};
	return cards
		.filter((c) => c.draws >= minDraws)
		.sort((a, b) => value(b) - value(a) || b.draws - a.draws || a.title.localeCompare(b.title));
}

/** "Mon".."Sun", matching the heatmap's row order (Monday first). */
export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The date range choices above the charts, in days. 0 = everything since tracking began. */
export const RANGE_OPTIONS = [
	{ days: 7, label: "7 days" },
	{ days: 30, label: "30 days" },
	{ days: 90, label: "90 days" },
	{ days: 0, label: "All" },
];

/** The first day tracking could have data: anything earlier is empty. */
export const TRACKING_START = "2026-12-01";

/**
 * The `from` and `to` query values for a range ending today.
 * @param days - how many days, today included; 0 for everything since TRACKING_START
 * @param today - injectable for tests
 */
export function rangeFor(days: number, today: Date = new Date()): { from: string; to: string } {
	const to = today.toISOString().slice(0, 10);
	if (days === 0) return { from: TRACKING_START, to };
	const start = new Date(`${to}T00:00:00Z`);
	start.setUTCDate(start.getUTCDate() - (days - 1));
	return { from: start.toISOString().slice(0, 10), to };
}
