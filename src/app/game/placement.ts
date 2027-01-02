/**
 * Placement rules: where does a drawn card belong in the timeline?
 *
 * WHY THIS IS A PLAIN MODULE AND NOT PART OF <Timeline>:
 * These functions take data in and return data out. They don't use React
 * state, hooks or the DOM, so tests can call them directly with a handful
 * of fake events, with no rendering. <Timeline> just calls them while it
 * renders. Separating "rules" from "rendering" like this is a common React
 * pattern: components stay about what's on screen, and the logic that
 * decides who wins can be tested on its own.
 *
 * HOW EVENTS STORE DATES (see Event in ../types):
 * - A BCE event ALWAYS has `dateBCE`, a negative year (-44 = 44 BCE). It MAY
 *   also have `date`, but only its month/day/time mean anything there. The
 *   year inside a BCE event's `date` must be ignored.
 * - A CE event has only `date`: an ISO string from the API, such as
 *   "1260-05-05T00:00:00.000Z", holding the event's wall-clock time.
 *
 * So the rules here are:
 *   - Every BCE event is older than every CE event.
 *   - BCE events are compared with each other by `dateBCE` (years only, for now).
 *   - CE events are compared with each other by `date`.
 *   - A BCE event's `date` is never compared with a CE event's `date`.
 *
 * The API is expected never to put two events with the same year in one
 * game, so each drawn card should have exactly one correct gap.
 */

import { Event } from "../types";

/** True for events before the common era (they always have `dateBCE`). */
function isBCE(event: Event): boolean {
	return Boolean(event.dateBCE);
}

/**
 * A CE event's `date` as a number (milliseconds), for comparisons.
 * Date.parse compares real points in time, so it doesn't depend on the
 * string's exact format the way comparing the strings with < and > would.
 */
function ceTime(event: Event): number {
	return Date.parse(event.date ?? '');
}

/**
 * Sort events oldest first.
 *
 * BCE events always come before CE events. BCE events are compared by
 * `dateBCE`, CE events by `date`. Months and days of BCE events are not
 * considered yet.
 *
 * Note: Array.prototype.sort sorts IN PLACE, so the array passed in is
 * reordered, and the same array is returned.
 *
 * @param events - The events to sort
 * @returns The same array, sorted oldest first
 */
export function sortEventsByDate(events: Event[]): Event[] {
	return events.sort((a, b) => {
		if (isBCE(a) && isBCE(b)) {
			// todo still ignoring months/days
			return a.dateBCE - b.dateBCE;
		}
		if (isBCE(a)) return -1; // a is BCE, b is CE
		if (isBCE(b)) return 1; // a is CE, b is BCE
		return ceTime(a) - ceTime(b);
	});
}

/** Milliseconds at 0001-01-01T00:00:00Z, the first moment of the common era. */
const START_OF_CE_MS = Date.parse('0001-01-01T00:00:00.000Z');
/** Average Gregorian year in milliseconds; only used to space BCE years apart. */
const YEAR_MS = 365.2425 * 24 * 60 * 60 * 1000;

/**
 * One number per event that sorts chronologically, for tables and lists
 * (e.g. the admin events list) that sort by a single value.
 *
 * - CE events: their `date` in milliseconds.
 * - BCE events: placed BEFORE year 1 CE, one average year apart per BCE
 *   year (1 BCE just before 1 CE, 44 BCE 43 years earlier...). The year
 *   inside a BCE event's `date` is ignored.
 * - No date at all: Infinity, so they sort last.
 *
 * Gives the same order as sortEventsByDate.
 */
export function chronologicalSortKey(event: Event): number {
	if (isBCE(event)) {
		return START_OF_CE_MS + event.dateBCE * YEAR_MS;
	}
	const time = event.date ? ceTime(event) : NaN;
	return Number.isNaN(time) ? Infinity : time;
}

/**
 * Is `event` newer than the drawn card?
 * This one comparison is the whole placement rule; see the module comment.
 */
function isNewerThan(event: Event, drawnCard: Event): boolean {
	if (isBCE(drawnCard)) {
		// Any CE event is newer than a BCE card; a BCE event is newer if its year is later.
		return !isBCE(event) || event.dateBCE > drawnCard.dateBCE;
	}
	// Drawn card is CE: BCE events are never newer, CE events compare by date.
	return !isBCE(event) && ceTime(event) > ceTime(drawnCard);
}

/**
 * Find the one gap in the timeline where the drawn card belongs.
 *
 * Gaps are numbered like array insertion points:
 *   gap 0 = before the first event,
 *   gap i = between timeline[i - 1] and timeline[i],
 *   gap timeline.length = after the last event.
 * <Timeline> numbers its "Place here" buttons the same way, so the button
 * whose gap equals the result is the correct move.
 *
 * The answer is the gap just before the first event that is newer than the
 * drawn card. If no event is newer, the card goes last.
 *
 * @param timeline - The placed events, already sorted oldest first
 * @param drawnCard - The card the player is trying to place
 * @returns The correct gap index (0 for an empty timeline)
 */
export function findCorrectPosition(timeline: Event[], drawnCard: Event): number {
	const index = timeline.findIndex((event) => isNewerThan(event, drawnCard));
	return index === -1 ? timeline.length : index;
}

/**
 * What a gap ("Place here" button) means for the card in hand.
 * - open: the card might go here.
 * - tried: the player already put this card here and was wrong. For a try at
 *   an end of the timeline ("before 1920"), it's the gap still next to 1920.
 * - ruledOut: an earlier miss rules this gap out, though it wasn't tried
 *   itself. This happens when the timeline grew after the miss. Example: the
 *   card was tried "before 1920" (so it is later than 1920), and since then
 *   1850 and 1900 were placed. Every gap before 1920 is ruled out now.
 */
export type GapStatus = "open" | "tried" | "ruledOut";

/**
 * Work out, for every gap in the timeline, whether the drawn card's earlier
 * misses rule it out.
 *
 * Each strike remembers the tried gap as the events either side of it
 * (earlierEventId / laterEventId; one is missing at an end of the timeline).
 * A wrong guess there means the card's date is NOT between those two events,
 * so any gap lying entirely inside that range is ruled out too.
 *
 * Safety: the correct gap is always "open", even if the data says otherwise,
 * so the game can never become unwinnable. Strikes without ids (from games
 * before this rule existed) or naming unknown events are ignored.
 *
 * @param timeline - The placed events, already sorted oldest first
 * @param drawnCard - The card in hand, with its strikes; null when none
 * @param known - other events of the game, by id. In a competitive game the card
 *   may have been tried on another player's timeline, between events that aren't
 *   in this one. What matters is their dates, so those misses count too.
 * @returns One status per gap, numbered as in findCorrectPosition
 */
export function gapStatuses(timeline: Event[], drawnCard: Event | null, known: Record<string, Event> = {}): GapStatus[] {
	const statuses: GapStatus[] = Array.from({ length: timeline.length + 1 }, () => "open");
	if (!drawnCard?.strikes?.length) return statuses;

	// Where each event sits on one number line (see chronologicalSortKey).
	const keyById = new Map(timeline.map((event) => [String(event._id), chronologicalSortKey(event)]));
	const keyOf = (id: string): number | undefined => keyById.get(id) ?? (known[id] && chronologicalSortKey(known[id]));
	const gapBounds = (gap: number): [number, number] => [
		gap > 0 ? chronologicalSortKey(timeline[gap - 1]) : -Infinity,
		gap < timeline.length ? chronologicalSortKey(timeline[gap]) : Infinity,
	];

	for (const strike of drawnCard.strikes) {
		const { earlierEventId, laterEventId } = strike;
		if (!earlierEventId && !laterEventId) continue; // no position recorded
		const badFrom = earlierEventId ? keyOf(String(earlierEventId)) : -Infinity;
		const badTo = laterEventId ? keyOf(String(laterEventId)) : Infinity;
		if (badFrom === undefined || badTo === undefined) continue; // unknown event

		for (let gap = 0; gap < statuses.length; gap++) {
			const [from, to] = gapBounds(gap);
			// The "tried" gap is the one the player would recognise: the same
			// two neighbours, or, for a try at an end of the timeline, the gap
			// still touching the named event (events added past it since then
			// make ruled-out gaps, not tried ones).
			const isTriedGap = earlierEventId && laterEventId
				? from === badFrom && to === badTo
				: earlierEventId ? from === badFrom : to === badTo;
			if (isTriedGap) {
				statuses[gap] = "tried";
			} else if (from >= badFrom && to <= badTo && statuses[gap] === "open") {
				statuses[gap] = "ruledOut";
			}
		}
	}

	// Never block the right answer.
	statuses[findCorrectPosition(timeline, drawnCard)] = "open";
	return statuses;
}

/**
 * How far off a wrong placement was, for the usage stats.
 *
 * - missGaps: how many gaps away from the correct one the chosen gap is
 *   (1 = the gap right next to the correct one).
 * - missYears: years between the card and the nearest edge of the chosen gap,
 *   i.e. how far the card's date is from the range the player picked. Placing
 *   1969 "before 1960" is 9 years off, however early the gap starts.
 *
 * Uses the same gap numbering as findCorrectPosition. Years come from
 * chronologicalSortKey, so BCE and CE mix correctly; they're rounded to whole
 * years (a game never holds two events in the same year).
 *
 * @param timeline - The placed events, sorted oldest first
 * @param drawnCard - The card that was placed
 * @param chosenGap - The gap the player picked
 * @returns The distances; both 0 if the chosen gap was in fact correct
 */
export function missDistance(timeline: Event[], drawnCard: Event, chosenGap: number): { missGaps: number; missYears: number } {
	const correct = findCorrectPosition(timeline, drawnCard);
	const missGaps = Math.abs(chosenGap - correct);
	if (missGaps === 0) return { missGaps: 0, missYears: 0 };

	const cardKey = chronologicalSortKey(drawnCard);
	// Too early: the card is newer than the event just after the chosen gap.
	// Too late: the card is older than the event just before the chosen gap.
	const edge = chosenGap < correct ? timeline[chosenGap] : timeline[chosenGap - 1];
	const missYears = Math.round(Math.abs(cardKey - chronologicalSortKey(edge)) / YEAR_MS);
	return { missGaps, missYears };
}
