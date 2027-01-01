/**
 * Helpers for an event's date in the admin editor: the time picker, labels,
 * and the date's text field (at the end of this file).
 *
 * THE PROBLEM THESE SOLVE:
 * `date` is a wall-clock value with no timezone ("15 March, 00:00, wherever
 * it happened"). The API stores it in the UTC slot of an ISO string, e.g.
 * "1450-01-01T00:00:00.000Z". JavaScript's Date and date-picker widgets
 * (rsuite) always think in the BROWSER's timezone, so handing them that
 * string directly shifts it: in New York it shows as 31 Dec 1449, 19:00,
 * and saving it back moves the stored value by 5 hours.
 *
 * THE FIX: treat the UTC parts as plain numbers (year, month, day, hour,
 * minute) and copy them across, unchanged, at the boundary:
 *   API string  --wallClockToPickerDate-->  local Date for the picker
 *   picker Date --pickerDateToWallClock-->  API string
 * Labels are formatted with timeZone: 'UTC', which also prints the stored
 * parts unchanged.
 *
 * Feedback timestamps (createdAt/updatedAt) are real moments in time, not
 * wall-clock values, so they should NOT go through these helpers.
 */

/**
 * API wall-clock string -> a local Date showing the same numbers.
 * "1450-01-01T00:00:00.000Z" becomes 1 Jan 1450, 00:00 in the browser's zone.
 *
 * @param iso - The event's `date` from the API
 * @returns A Date for a date/time picker
 */
export function wallClockToPickerDate(iso: string): Date {
	const utc = new Date(iso);
	// Start from any Date and overwrite every part. setFullYear (not the
	// Date(y, m, d) constructor) because the constructor turns years 0-99
	// into 1900-1999, and BCE events' month/day dates may use a small year.
	const local = new Date(0);
	local.setFullYear(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
	local.setHours(utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds(), utc.getUTCMilliseconds());
	return local;
}

/**
 * Picker's local Date -> API wall-clock string with the same numbers.
 * 1 Jan 1450, 00:00 picked in any timezone becomes "1450-01-01T00:00:00.000Z".
 *
 * @param local - The Date a date/time picker returned
 * @returns The ISO string to save as the event's `date`
 */
export function pickerDateToWallClock(local: Date): string {
	const utc = new Date(0);
	utc.setUTCFullYear(local.getFullYear(), local.getMonth(), local.getDate());
	utc.setUTCHours(local.getHours(), local.getMinutes(), local.getSeconds(), local.getMilliseconds());
	return utc.toISOString();
}

/**
 * Label for an event's `date`, showing only as much as `datePrecision` says
 * is known. For BCE events the year inside `date` is meaningless, so it is
 * left out (the BCE year is shown from `dateBCE` instead).
 *
 * Examples: "March 15, 1945 at 08:15 AM" (minute), "May 1260" (month),
 * "1450" (year/century...), "March 15, 44 BCE" (BCE event, day).
 *
 * @param iso - The event's `date` from the API
 * @param datePrecision - The event's precision
 * @param dateBCE - The event's BCE year, if it has one (e.g. -44)
 */
export function formatEventDateLabel(iso: string, datePrecision: string, dateBCE?: number | null): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) {
		return iso; // unparseable: show it raw rather than "Invalid Date"
	}

	// timeZone: 'UTC' prints the stored wall-clock parts without shifting them
	const fmt = (options: Intl.DateTimeFormatOptions) =>
		date.toLocaleString('en-US', { timeZone: 'UTC', ...options });

	// Year part: the real BCE year for BCE events, the stored year otherwise
	const year = dateBCE ? `${Math.abs(dateBCE)} BCE` : String(date.getUTCFullYear());

	switch (datePrecision) {
		case 'exact':
		case 'minute':
			return `${fmt({ month: 'long', day: 'numeric' })}, ${year}, ${fmt({ hour: '2-digit', minute: '2-digit' })}`;
		case 'hour':
			return `${fmt({ month: 'long', day: 'numeric' })}, ${year}, ${fmt({ hour: '2-digit' })}`;
		case 'day':
			return `${fmt({ month: 'long', day: 'numeric' })}, ${year}`;
		case 'month':
			return `${fmt({ month: 'long' })} ${year}`;
		default: // year, decade, century, millennium, million-years
			return year;
	}
}

// ============================================================================
// THE EVENT EDITOR'S DATE FIELD
// Plain text: YYYY, YYYY-MM or YYYY-MM-DD. A minus in front means BCE, as in
// the API's dateBCE: "-44" is 44 BCE, "-44-03-15" is 15 March 44 BCE.
// ============================================================================

/** The parts of an event that make up its date, as the API stores them. */
export interface StoredDate {
	/** Wall-clock ISO string. For BCE events only its month, day and time count. */
	date: string | null;
	/** Negative year for BCE events, null for CE events */
	dateBCE: number | null;
	datePrecision: string;
}

/** What parseDateText() returns: the parts that were typed, or what's wrong. */
export type ParsedDateText = { year: number; month?: number; day?: number } | { error: string };

// The year inside a BCE event's `date` means nothing. The API uses 2000 too: a
// leap year, so 29 February fits.
const BCE_PLACEHOLDER_YEAR = 2000;

const DAY_PRECISIONS = ['exact', 'minute', 'hour', 'day'];

/** 1 -> "01"; years get four digits */
const pad = (value: number, length = 2) => String(value).padStart(length, '0');

/**
 * The text to show in the date field for a stored date.
 *
 * The API always stores a month and day for CE events, and 1 January stands
 * for "only the year is known". So 1 January is shown as just the year,
 * unless datePrecision says the day (or month) is known. Any other month or
 * day is always shown, even with a precision like "century": hiding it would
 * hide what's really stored.
 */
export function storedDateToText({ date, dateBCE, datePrecision }: StoredDate): string {
	const stored = date ? new Date(date) : null;
	const isUsable = stored !== null && !Number.isNaN(stored.getTime());
	if (!dateBCE && !isUsable) return '';

	const year = dateBCE ? String(dateBCE) : pad(stored!.getUTCFullYear(), 4);
	if (!isUsable) return year; // a BCE event with only a year

	const month = stored.getUTCMonth() + 1;
	const day = stored.getUTCDate();
	if (day !== 1 || DAY_PRECISIONS.includes(datePrecision)) return `${year}-${pad(month)}-${pad(day)}`;
	if (month !== 1 || datePrecision === 'month') return `${year}-${pad(month)}`;
	return year;
}

/**
 * Read what was typed in the date field.
 *
 * CE years need all four digits (0476), so a year with a digit missing is
 * caught instead of saved. BCE years can have any length, because some events
 * are millions of years old.
 */
export function parseDateText(text: string): ParsedDateText {
	const match = /^(?:(\d{4})|-(\d{1,11}))(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(text.trim());
	if (!match) {
		return { error: 'Use YYYY, YYYY-MM or YYYY-MM-DD, with a minus in front for BCE (-44-03-15).' };
	}
	const [, ceYear, bceYear, monthText, dayText] = match;
	const year = ceYear ? Number(ceYear) : -Number(bceYear);
	if (year === 0) return { error: 'There is no year 0: 1 BCE is followed by 1 CE.' };
	if (year > new Date().getUTCFullYear()) return { error: `The year ${year} is in the future.` };
	if (monthText === undefined) return { year };

	const month = Number(monthText);
	if (month < 1 || month > 12) return { error: `There is no month ${monthText}.` };
	if (dayText === undefined) return { year, month };

	const day = Number(dayText);
	// Day 0 of the next month is the last day of this one. setUTCFullYear,
	// because Date.UTC() would read the years 0-99 as 1900-1999.
	const lastDay = new Date(0);
	lastDay.setUTCFullYear(year < 0 ? BCE_PLACEHOLDER_YEAR : year, month, 0);
	if (day < 1 || day > lastDay.getUTCDate()) return { error: `There is no day ${dayText} in that month.` };
	return { year, month, day };
}

/**
 * Turn typed parts into what the API stores.
 *
 * - A missing month or day is stored as 1. For a BCE year alone there's no
 *   `date` at all, as in the API's own contributions.
 * - A precision finer than what was typed is made coarser: with only "1945"
 *   typed, the precision can't stay "day". It's never made finer, because a
 *   conventional full date can still be disputed by decades.
 * - The time of day is kept when the full date is given (it has its own field).
 */
export function typedDateToStored(typed: { year: number; month?: number; day?: number }, before: StoredDate): StoredDate {
	const { year, month, day } = typed;
	const isBCE = year < 0;

	let datePrecision = before.datePrecision;
	if (!month && [...DAY_PRECISIONS, 'month'].includes(datePrecision)) datePrecision = 'year';
	else if (!day && DAY_PRECISIONS.includes(datePrecision)) datePrecision = 'month';

	if (isBCE && !month) return { date: null, dateBCE: year, datePrecision };

	const date = new Date(0); // midnight; the date parts are set below
	date.setUTCFullYear(isBCE ? BCE_PLACEHOLDER_YEAR : year, (month ?? 1) - 1, day ?? 1);
	if (day && before.date) {
		const old = new Date(before.date);
		if (!Number.isNaN(old.getTime())) {
			date.setUTCHours(old.getUTCHours(), old.getUTCMinutes(), old.getUTCSeconds(), old.getUTCMilliseconds());
		}
	}
	return { date: date.toISOString(), dateBCE: isBCE ? year : null, datePrecision };
}
