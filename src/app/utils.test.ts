/**
 * Tests for src/app/utils.ts (event year formatting)
 *
 * The timezone tests change process.env.TZ while running. Node applies a
 * new TZ immediately, so `new Date(...)` local-time methods behave as if the
 * player were in that city. That lets us prove the year is read the same
 * way everywhere.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { formatEventDateForDisplay, formatEventDateForComparison } from './utils';
import { Event } from './types';

/** Build just the date fields of an event. */
const event = (fields: { date?: string; dateBCE?: number }) => fields as unknown as Event;

describe('formatEventDateForDisplay', () => {
	it('shows BCE years with "BCE"', () => {
		expect(formatEventDateForDisplay(event({ dateBCE: -44 }))).toBe('44 BCE');
	});

	it('shows the deep past as "years ago" with thousands separators', () => {
		// Intl.NumberFormat uses the test machine's locale; en-US gives commas
		expect(formatEventDateForDisplay(event({ dateBCE: -65000000 }))).toMatch(/^65.000.000 years ago$/);
	});

	it('shows early CE years with "CE"', () => {
		expect(formatEventDateForDisplay(event({ date: '0476-09-04T00:00:00.000Z' }))).toBe('476 CE');
	});

	it('shows later CE years as a bare number', () => {
		expect(formatEventDateForDisplay(event({ date: '1945-05-08T00:00:00.000Z' }))).toBe('1945');
	});

	it('ignores the year inside a BCE event\'s date', () => {
		// The Ides of March: 15 March 44 BCE. Only month/day matter in `date`.
		expect(formatEventDateForDisplay(event({ dateBCE: -44, date: '1970-03-15T00:00:00.000Z' }))).toBe('44 BCE');
	});
});

describe('formatEventDateForComparison', () => {
	it('returns dateBCE for BCE events', () => {
		expect(formatEventDateForComparison(event({ dateBCE: -44, date: '1970-03-15T00:00:00.000Z' }))).toBe(-44);
	});

	it('returns the year of `date` for CE events', () => {
		expect(formatEventDateForComparison(event({ date: '1260-05-05T00:00:00.000Z' }))).toBe(1260);
	});
});

describe('the year does not depend on the player\'s timezone', () => {
	const originalTZ = process.env.TZ;
	afterEach(() => {
		process.env.TZ = originalTZ;
	});

	// A real event from the API: Haudenosaunee Confederacy, stored as midnight
	// on 1 January 1450. Read in local time, New York would see 31 Dec 1449.
	const newYearsDay = event({ date: '1450-01-01T00:00:00.000Z' });

	for (const tz of ['UTC', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
		it(`reads 1450 in ${tz}`, () => {
			process.env.TZ = tz;
			expect(formatEventDateForComparison(newYearsDay)).toBe(1450);
			expect(formatEventDateForDisplay(newYearsDay)).toBe('1450');
		});
	}

	it('also works for the last minute of the year', () => {
		// 23:59 on 31 Dec would become the NEXT year east of UTC with local time
		process.env.TZ = 'Asia/Tokyo';
		expect(formatEventDateForComparison(event({ date: '1999-12-31T23:59:00.000Z' }))).toBe(1999);
	});
});
