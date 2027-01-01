/**
 * Tests for src/app/eventDates.ts (admin editor date handling)
 *
 * Each timezone-sensitive test runs once per timezone by changing
 * process.env.TZ; Node applies it immediately. The point is that the numbers
 * an admin sees and saves never change with where the admin is.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { wallClockToPickerDate, pickerDateToWallClock, formatEventDateLabel, parseDateText, storedDateToText, typedDateToStored } from './eventDates';

const ZONES = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Tokyo', 'Pacific/Kiritimati'];

const originalTZ = process.env.TZ;
afterEach(() => {
	process.env.TZ = originalTZ;
});

describe('wallClockToPickerDate', () => {
	for (const tz of ZONES) {
		it(`shows the stored numbers unchanged in ${tz}`, () => {
			process.env.TZ = tz;
			// Hiroshima: 6 August 1945, 08:15 local time
			const d = wallClockToPickerDate('1945-08-06T08:15:00.000Z');
			// The picker reads LOCAL parts, so those must equal the stored parts
			expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]).toEqual([1945, 8, 6, 8, 15]);
		});
	}

	it('keeps small years (BCE month/day dates may use one) instead of turning them into 19xx', () => {
		process.env.TZ = 'America/New_York';
		const d = wallClockToPickerDate('0044-03-15T00:00:00.000Z');
		expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([44, 3, 15]);
	});
});

describe('pickerDateToWallClock', () => {
	for (const tz of ZONES) {
		it(`saves the picked numbers unchanged in ${tz}`, () => {
			process.env.TZ = tz;
			// What a picker hands back: a local Date for 1 Jan 1450, 00:00
			const picked = new Date(1450, 0, 1, 0, 0);
			expect(pickerDateToWallClock(picked)).toBe('1450-01-01T00:00:00.000Z');
		});

		it(`round-trips API -> picker -> API without drift in ${tz}`, () => {
			process.env.TZ = tz;
			for (const iso of ['1260-05-05T00:00:00.000Z', '1945-08-06T08:15:00.000Z', '1999-12-31T23:59:00.000Z', '0044-03-15T00:00:00.000Z']) {
				expect(pickerDateToWallClock(wallClockToPickerDate(iso))).toBe(iso);
			}
		});
	}
});

describe('formatEventDateLabel', () => {
	for (const tz of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
		it(`labels the stored date, not a shifted one, in ${tz}`, () => {
			process.env.TZ = tz;
			// A real event: Haudenosaunee Confederacy, stored as 1 Jan 1450
			expect(formatEventDateLabel('1450-01-01T00:00:00.000Z', 'century')).toBe('1450');
			expect(formatEventDateLabel('1450-01-01T00:00:00.000Z', 'day')).toBe('January 1, 1450');
		});
	}

	it('shows only as much as the precision says', () => {
		const iso = '1945-08-06T08:15:00.000Z';
		expect(formatEventDateLabel(iso, 'minute')).toBe('August 6, 1945, 08:15 AM');
		expect(formatEventDateLabel(iso, 'hour')).toBe('August 6, 1945, 08 AM');
		expect(formatEventDateLabel(iso, 'day')).toBe('August 6, 1945');
		expect(formatEventDateLabel(iso, 'month')).toBe('August 1945');
		expect(formatEventDateLabel(iso, 'year')).toBe('1945');
	});

	it('uses the BCE year, never the year inside a BCE event\'s date', () => {
		// The Ides of March: 15 March 44 BCE. `date` holds a meaningless 1970.
		expect(formatEventDateLabel('1970-03-15T00:00:00.000Z', 'day', -44)).toBe('March 15, 44 BCE');
		expect(formatEventDateLabel('1970-03-15T00:00:00.000Z', 'year', -44)).toBe('44 BCE');
	});

	it('shows an unparseable value as-is instead of "Invalid Date"', () => {
		expect(formatEventDateLabel('not a date', 'day')).toBe('not a date');
	});
});

describe('the date field', () => {
	const ce = (date: string, datePrecision = 'day') => ({ date: `${date}.000Z`, dateBCE: null, datePrecision });

	it.each([
		['1945-08-06', ce('1945-08-06T08:15:00')],
		['1945-01-01', ce('1945-01-01T00:00:00')],
		['1945-01', ce('1945-01-01T00:00:00', 'month')],
		['1945', ce('1945-01-01T00:00:00', 'century')],
		['1945-08-06', ce('1945-08-06T00:00:00', 'century')], // what's stored is never hidden
		['0476-09', ce('0476-09-01T00:00:00', 'month')],
		['-44-03-15', { date: '1970-03-15T00:00:00.000Z', dateBCE: -44, datePrecision: 'day' }],
		['-9500', { date: null, dateBCE: -9500, datePrecision: 'century' }],
		['', { date: null, dateBCE: null, datePrecision: 'year' }],
	])('shows %s', (text, stored) => {
		expect(storedDateToText(stored)).toBe(text);
	});

	it.each([
		['1945', { year: 1945 }],
		[' 1945-08 ', { year: 1945, month: 8 }],
		['0044-02-29', { year: 44, month: 2, day: 29 }], // a leap year; 0045 below isn't
		['-44-03-15', { year: -44, month: 3, day: 15 }],
		['-66000000', { year: -66000000 }],
	])('reads %s', (text, parts) => {
		expect(parseDateText(text)).toEqual(parts);
	});

	it.each(['', '194', '19450', '1945-8-6', '1945/08/06', '1945-', '1945-13', '1945-00', '1945-02-30', '0045-02-29', '0000', '-0', '9998', '44 BCE'])('refuses "%s"', (text) => {
		expect(parseDateText(text)).toHaveProperty('error');
	});

	it('stores 1 for a missing month or day, and makes a too fine precision coarser', () => {
		const before = ce('1945-08-06T08:15:00', 'minute');
		expect(typedDateToStored({ year: 1946 }, before)).toEqual(ce('1946-01-01T00:00:00', 'year'));
		expect(typedDateToStored({ year: 1946, month: 5 }, before)).toEqual(ce('1946-05-01T00:00:00', 'month'));
	});

	it('keeps the time with a full date, and a coarse precision', () => {
		expect(typedDateToStored({ year: 44, month: 5, day: 2 }, ce('1945-08-06T08:15:00', 'minute'))).toEqual(ce('0044-05-02T08:15:00', 'minute'));
		expect(typedDateToStored({ year: 1450, month: 5, day: 2 }, ce('1450-01-01T00:00:00', 'century'))).toEqual(ce('1450-05-02T00:00:00', 'century'));
	});

	it('moves between CE and BCE', () => {
		expect(typedDateToStored({ year: -44, month: 3, day: 15 }, ce('0044-03-15T00:00:00'))).toEqual({ date: '2000-03-15T00:00:00.000Z', dateBCE: -44, datePrecision: 'day' });
		expect(typedDateToStored({ year: -44 }, ce('0044-03-15T00:00:00'))).toEqual({ date: null, dateBCE: -44, datePrecision: 'year' });
		expect(typedDateToStored({ year: 44 }, { date: null, dateBCE: -44, datePrecision: 'year' })).toEqual(ce('0044-01-01T00:00:00', 'year'));
	});
});
