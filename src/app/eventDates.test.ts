/**
 * Tests for src/app/eventDates.ts (admin editor date handling)
 *
 * Each timezone-sensitive test runs once per timezone by changing
 * process.env.TZ; Node applies it immediately. The point is that the numbers
 * an admin sees and saves never change with where the admin is.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { wallClockToPickerDate, pickerDateToWallClock, formatEventDateLabel } from './eventDates';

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
