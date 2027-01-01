import { Event } from "./types";

/*
 * WHY getUTCFullYear() AND NOT getFullYear():
 * The API sends `date` as an ISO string ending in "Z", for example
 * "1450-01-01T00:00:00.000Z". The "UTC" slot holds the event's own wall-clock
 * time; it is not a real UTC instant to convert. getFullYear() would convert
 * it to the PLAYER's timezone, so in New York that date becomes
 * 31 Dec 1449, 19:00, and the card would say 1449. getUTCFullYear() reads the
 * stored year unchanged, wherever the player is.
 */

/**
 * The year of an event as a number: negative for BCE, positive for CE.
 * BCE events use `dateBCE`. The year inside a BCE event's `date` is
 * meaningless and must be ignored.
 */
function eventYear(event: Event): number {
	if (event.dateBCE) {
		return event.dateBCE;
	}
	return new Date(event.date).getUTCFullYear();
}

/**
 * Human-readable year for a card, e.g. "44 BCE", "476 CE", "1945",
 * or "65,000,000 years ago" for the deep past.
 */
export function formatEventDateForDisplay(event: Event): string {
	return formatYearForDisplay(eventYear(event));
}

/**
 * Human-readable form of a year number (negative for BCE), by the same
 * rules as formatEventDateForDisplay. For places that have a year but no
 * Event, such as the "My events" list.
 */
export function formatYearForDisplay(year: number): string {
	// todo this is english heavy.
	// todo months and days.
	if (year < -9999) {
		return `${new Intl.NumberFormat().format(Math.abs(year))} years ago`;
	} else if (year < 0) {
		return `${Math.abs(year)} BCE`;
	} else if (year <= 1100) {
		return `${year} CE`;
	} else {
		return `${year}`;
	}
}

/**
 * Hide the last two digits of a displayed year: "1986" -> "19??",
 * "490 BCE" -> "4?? BCE". For the homepage mini-game.
 */
export function maskYear(displayYear: string): string {
	// \d{1,2}(?=\D*$): one or two digits with no more digits after them
	return displayYear.replace(/\d{1,2}(?=\D*$)/, (digits) => "?".repeat(digits.length));
}

/**
 * The year of an event as a number, for comparing or for reporting a
 * placement range to the API. Negative for BCE.
 */
export function formatEventDateForComparison(event: Event): number {
	// todo figure out months and days for compare. initial thoughts, put the month as .01 thru 0.12 and the same for the day. easy float comparison.
	return eventYear(event);
}

/** A short time for a table: "8 s", "1 min 5 s", or a dash when it's unknown. */
export function formatSeconds(seconds: number | null): string {
	if (seconds === null) return "–";
	if (seconds < 60) return `${seconds} s`;
	const rest = seconds % 60;
	return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} s` : ""}`;
}
