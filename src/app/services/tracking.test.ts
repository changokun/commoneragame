/**
 * Tests for the usage-tracking fields sent with a new game.
 * jsdom gives us a real localStorage; it's cleared before each test.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { browserTimezone, gameTrackingFields, isAdminDevice, markAdminDevice } from './tracking';

describe('tracking', () => {
	beforeEach(() => localStorage.clear());
	afterEach(() => vi.restoreAllMocks());

	it('marks a browser as an admin device for good', () => {
		expect(isAdminDevice()).toBe(false);
		markAdminDevice();
		expect(isAdminDevice()).toBe(true);
	});

	it('reports the browser timezone, or nothing if the browser fails', () => {
		expect(typeof browserTimezone()).toBe('string');
		vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('no Intl'); });
		expect(browserTimezone()).toBeUndefined();
	});

	it('builds the fields for POST /games, with the preset only when given', () => {
		expect(gameTrackingFields()).toEqual({ timezone: browserTimezone(), internal: false });
		markAdminDevice();
		expect(gameTrackingFields('Quick')).toEqual({ timezone: browserTimezone(), internal: true, preset: 'Quick' });
	});
});
