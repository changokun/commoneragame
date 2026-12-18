/**
 * The event form's values, and conversion to and from the API's submission
 * format. Plain functions (no React), so they can be tested directly.
 *
 * The form keeps everything as strings, because that's what inputs hold;
 * the year is split into a positive number and an era, which is how people
 * write dates ("44" + "BCE"), rather than the API's negative years.
 */
import type { EventSubmission } from '../../services/contribute';

export interface EventFormValues {
	title: string;
	description: string;
	/** Positive whole number, as typed. */
	year: string;
	era: 'CE' | 'BCE';
	/** "" or "1".."12" */
	month: string;
	/** "" or "1".."31" */
	day: string;
	datePrecision: string;
	/** "1".."5" */
	difficulty: string;
	tags: string[];
	/** One URL per line. */
	sources: string;
}

/** How exact the date is, in words, for each API precision value. */
export const PRECISION_LABELS: Record<string, string> = {
	minute: 'To the minute',
	hour: 'To the hour',
	day: 'To the day',
	month: 'To the month',
	year: 'To the year',
	decade: 'Within a decade',
	century: 'Within a century',
	millennium: 'Within a millennium',
	'million-years': 'Within a million years',
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** An empty form, for a new event. */
export const EMPTY_VALUES: EventFormValues = {
	title: '',
	description: '',
	year: '',
	era: 'CE',
	month: '',
	day: '',
	datePrecision: 'year',
	difficulty: '3',
	tags: [],
	sources: '',
};

/** Fill the form from a saved event. */
export function valuesFromEvent(event: EventSubmission): EventFormValues {
	return {
		title: event.title,
		description: event.description,
		year: String(Math.abs(event.year)),
		era: event.year < 0 ? 'BCE' : 'CE',
		month: event.month ? String(event.month) : '',
		day: event.day ? String(event.day) : '',
		datePrecision: event.datePrecision,
		difficulty: String(event.difficulty),
		tags: [...event.tags],
		sources: event.sources.join('\n'),
	};
}

/**
 * Turn the form into what the API takes. Only the shape is handled here:
 * the API checks the rules and explains any that are broken. A year that
 * isn't a number becomes NaN, which the API refuses with its own message.
 */
export function submissionFromValues(values: EventFormValues): EventSubmission {
	const yearNumber = Number(values.year.trim().replace(/[,\s]/g, ''));
	const submission: EventSubmission = {
		title: values.title.trim(),
		description: values.description.trim(),
		year: values.era === 'BCE' ? -yearNumber : yearNumber,
		datePrecision: values.datePrecision,
		difficulty: Number(values.difficulty),
		tags: values.tags,
		sources: values.sources.split('\n').map((line) => line.trim()).filter(Boolean),
	};
	if (values.month) submission.month = Number(values.month);
	if (values.month && values.day.trim()) submission.day = Number(values.day);
	return submission;
}

/**
 * Find a tag by name, ignoring case. Returns the tag's real spelling, or
 * null when there's no such tag.
 */
export function findTag(name: string, allTags: string[]): string | null {
	const wanted = name.trim().toLowerCase();
	return allTags.find((tag) => tag.toLowerCase() === wanted) ?? null;
}
