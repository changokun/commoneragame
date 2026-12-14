/**
 * Helpers for an event's `date` field in the admin editor.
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
export function formatEventDateLabel(iso: string, datePrecision: string, dateBCE?: number): string {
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
