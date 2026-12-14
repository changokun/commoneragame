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
