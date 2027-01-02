/**
 * Tests for src/app/game/placement.ts
 *
 * These are plain unit tests: no React, no rendering, no network. We build
 * a few fake events, call the function, and check the answer. That's only
 * possible because the placement rule was moved out of <Timeline> into a
 * plain function.
 *
 * GAP NUMBERING (same as findCorrectPosition's docs):
 *   timeline:   [ A ,  B ,  C ]
 *   gaps:      0    1    2    3
 * Gap 0 is before A, gap 3 is after C.
 *
 * DATES: a BCE event always has `dateBCE` and may also have a `date`, whose
 * YEAR must be ignored (only month/day/time mean anything there). CE events
 * have only `date`. The helpers below build both kinds.
 */
import { describe, it, expect } from 'vitest';
import { chronologicalSortKey, findCorrectPosition, gapStatuses, missDistance, sortEventsByDate } from './placement';
import { Event } from '../types';

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------
// The real Event type has many required fields (title, datePrecision...) that
// the placement rule never reads. These helpers build just enough of an event
// and cast it, so each test shows only the dates that matter.

/** A BCE event, e.g. bce(-44) for 44 BCE. */
function bce(year: number): Event {
	return { _id: `bce${year}`, title: `${-year} BCE`, dateBCE: year } as unknown as Event;
}

/**
 * A BCE event that also has a `date`, like the Ides of March (15 March 44 BCE).
 * The year inside `date` is deliberately misleading (1970) to prove the
 * placement rule ignores it.
 */
function bceWithDate(year: number): Event {
	return { _id: `bceD${year}`, title: `${-year} BCE`, dateBCE: year, date: '1970-03-15T00:00:00.000Z' } as unknown as Event;
}

/** A CE event, e.g. ce(1066). The date is an ISO string, as the API sends it. */
function ce(year: number): Event {
	const date = `${String(year).padStart(4, '0')}-01-01T00:00:00.000Z`;
	return { _id: `ce${year}`, title: `${year} CE`, date } as unknown as Event;
}

/** Just the ids, so failures print readably. */
const ids = (events: Event[]) => events.map((e) => e._id);

// ---------------------------------------------------------------------------
// sortEventsByDate
// ---------------------------------------------------------------------------
describe('sortEventsByDate', () => {
	it('orders BCE events by year, oldest first', () => {
		expect(ids(sortEventsByDate([bce(-44), bce(-500), bce(-100)]))).toEqual(['bce-500', 'bce-100', 'bce-44']);
	});

	it('orders CE events by date, oldest first', () => {
		expect(ids(sortEventsByDate([ce(1945), ce(476), ce(1066)]))).toEqual(['ce476', 'ce1066', 'ce1945']);
	});

	it('puts every BCE event before every CE event', () => {
		expect(ids(sortEventsByDate([ce(1), bce(-1), ce(2000), bce(-3000)]))).toEqual(['bce-3000', 'bce-1', 'ce1', 'ce2000']);
	});

	it('ignores the year inside a BCE event\'s date', () => {
		// bceWithDate stores 1970 inside `date`; it must still sort as 44 BCE
		expect(ids(sortEventsByDate([ce(1066), bceWithDate(-44), bce(-500)]))).toEqual(['bce-500', 'bceD-44', 'ce1066']);
	});

	it('sorts in place and returns the same array', () => {
		// Array.prototype.sort mutates. Callers in Timeline rely on the
		// return value, but it's worth knowing the input is reordered too.
		const events = [ce(2000), ce(1000)];
		const result = sortEventsByDate(events);
		expect(result).toBe(events);
		expect(ids(events)).toEqual(['ce1000', 'ce2000']);
	});

	it('handles an empty list', () => {
		expect(sortEventsByDate([])).toEqual([]);
	});
});

// ---------------------------------------------------------------------------
// findCorrectPosition
// ---------------------------------------------------------------------------
describe('findCorrectPosition', () => {
	it('returns gap 0 for an empty timeline', () => {
		expect(findCorrectPosition([], ce(1500))).toBe(0);
		expect(findCorrectPosition([], bce(-500))).toBe(0);
	});

	describe('CE card on an all-CE timeline', () => {
		const timeline = [ce(500), ce(1066), ce(1945)];

		it('goes first when older than everything', () => {
			expect(findCorrectPosition(timeline, ce(100))).toBe(0);
		});

		it('goes in the gap between the events it falls between', () => {
			expect(findCorrectPosition(timeline, ce(800))).toBe(1); // between 500 and 1066
			expect(findCorrectPosition(timeline, ce(1500))).toBe(2); // between 1066 and 1945
		});

		it('goes last when newer than everything', () => {
			expect(findCorrectPosition(timeline, ce(2001))).toBe(3);
		});

		it('works with a one-event timeline', () => {
			expect(findCorrectPosition([ce(1000)], ce(900))).toBe(0);
			expect(findCorrectPosition([ce(1000)], ce(1100))).toBe(1);
		});
	});

	describe('BCE card on an all-BCE timeline', () => {
		const timeline = [bce(-3000), bce(-500), bce(-44)];

		it('goes first when older than everything', () => {
			expect(findCorrectPosition(timeline, bce(-10000))).toBe(0);
		});

		it('goes in the gap between the events it falls between', () => {
			expect(findCorrectPosition(timeline, bce(-1000))).toBe(1); // between 3000 BCE and 500 BCE
			expect(findCorrectPosition(timeline, bce(-200))).toBe(2); // between 500 BCE and 44 BCE
		});

		it('goes last when newer than everything', () => {
			expect(findCorrectPosition(timeline, bce(-10))).toBe(3);
		});
	});

	describe('mixed BCE and CE timeline', () => {
		const timeline = [bce(-500), bce(-44), ce(476), ce(1066)];

		it('BCE card older than everything goes first', () => {
			expect(findCorrectPosition(timeline, bce(-1000))).toBe(0);
		});

		it('BCE card between BCE events goes between them', () => {
			expect(findCorrectPosition(timeline, bce(-200))).toBe(1);
		});

		it('BCE card newer than all BCE events goes just before the first CE event', () => {
			expect(findCorrectPosition(timeline, bce(-1))).toBe(2);
		});

		it('CE card older than all CE events goes just after the last BCE event', () => {
			expect(findCorrectPosition(timeline, ce(100))).toBe(2);
		});

		it('CE card between CE events goes between them', () => {
			expect(findCorrectPosition(timeline, ce(800))).toBe(3);
		});

		it('CE card newer than everything goes last', () => {
			expect(findCorrectPosition(timeline, ce(1945))).toBe(4);
		});
	});

	it('BCE card on an all-CE timeline goes first', () => {
		expect(findCorrectPosition([ce(476), ce(1066)], bce(-44))).toBe(0);
	});

	// This was a real bug: a CE card on a timeline made only of BCE events
	// without a `date` matched no gap, so every placement was marked wrong.
	it('CE card on an all-BCE timeline goes last', () => {
		expect(findCorrectPosition([bce(-500), bce(-44)], ce(1066))).toBe(2);
	});

	describe('BCE events that also have a date (e.g. the Ides of March)', () => {
		// Each of these was wrong before: the CE comparison read the year
		// stored in the BCE event's `date` (1970 here) instead of ignoring it.
		it('CE card goes after a BCE event even if its date says 1970', () => {
			expect(findCorrectPosition([bceWithDate(-44), ce(1500)], ce(1066))).toBe(1);
		});

		it('CE card goes last on an all-BCE timeline with dates', () => {
			expect(findCorrectPosition([bce(-500), bceWithDate(-44)], ce(2000))).toBe(2);
		});

		it('BCE card is still placed by dateBCE', () => {
			expect(findCorrectPosition([bce(-500), bceWithDate(-44), ce(1066)], bceWithDate(-100))).toBe(1);
		});
	});

	describe('same-year events (should not happen: the API gives each game unique years)', () => {
		// Defensive only: a card with the same year as an existing event goes
		// right after it. These record that so a change is noticed.
		it('CE card with the same date as a middle event goes after it', () => {
			expect(findCorrectPosition([ce(500), ce(1066), ce(1945)], ce(1066))).toBe(2);
		});

		it('card with the same year as the last event goes last', () => {
			expect(findCorrectPosition([ce(500), ce(1066)], ce(1066))).toBe(2);
			expect(findCorrectPosition([bce(-500), bce(-44)], bce(-44))).toBe(2);
		});
	});
});

// ---------------------------------------------------------------------------
// chronologicalSortKey (used by the admin events list)
// ---------------------------------------------------------------------------
describe('chronologicalSortKey', () => {
	const byKey = (events: Event[]) => ids([...events].sort((a, b) => chronologicalSortKey(a) - chronologicalSortKey(b)));

	it('puts recent BCE years before year 1 CE (the old key put 5 BCE near 385 CE)', () => {
		expect(byKey([ce(385), bce(-5), ce(1), bce(-1), ce(1653)])).toEqual(['bce-5', 'bce-1', 'ce1', 'ce385', 'ce1653']);
	});

	it('orders deep-past years correctly', () => {
		expect(byKey([bce(-44), bce(-65000000), bce(-3000)])).toEqual(['bce-65000000', 'bce-3000', 'bce-44']);
	});

	it('ignores the year inside a BCE event\'s date', () => {
		expect(byKey([ce(1500), bceWithDate(-44)])).toEqual(['bceD-44', 'ce1500']);
	});

	it('gives the same order as sortEventsByDate', () => {
		const events = [ce(1945), bce(-1), bceWithDate(-44), ce(1), bce(-3000), ce(476)];
		expect(byKey(events)).toEqual(ids(sortEventsByDate([...events])));
	});

	it('sorts events with no date at all last', () => {
		const noDate = { _id: 'none' } as unknown as Event;
		expect(chronologicalSortKey(noDate)).toBe(Infinity);
	});
});

// ---------------------------------------------------------------------------
// gapStatuses
// ---------------------------------------------------------------------------
describe('gapStatuses', () => {
	/** A drawn card with misses, each given as [earlierEventId, laterEventId]. */
	function missed(card: Event, ...tries: Array<[string | undefined, string | undefined]>): Event {
		return { ...card, strikes: tries.map(([earlierEventId, laterEventId]) => ({ playerId: 'p', earlierEventId, laterEventId })) } as Event;
	}

	it('leaves every gap open for a card with no misses', () => {
		expect(gapStatuses([ce(1800), ce(1900)], ce(1850))).toEqual(['open', 'open', 'open']);
	});

	it('marks only the tried gap after a miss in the middle', () => {
		const timeline = [ce(1700), ce(1800), ce(1900)];
		// Tried between 1800 and 1900; it belongs after 1900.
		expect(gapStatuses(timeline, missed(ce(1950), ['ce1800', 'ce1900']))).toEqual(['open', 'open', 'tried', 'open']);
	});

	it('rules out every gap placed before the first event since the card was tried there', () => {
		// Tried "before 1920" when 1920 came first; since then 1850 and 1900 were placed.
		const timeline = [ce(1850), ce(1900), ce(1920), ce(2000)];
		expect(gapStatuses(timeline, missed(ce(1950), [undefined, 'ce1920']))).toEqual(['ruledOut', 'ruledOut', 'tried', 'open', 'open']);
	});

	it('rules out every gap placed after the last event since the card was tried there', () => {
		const timeline = [ce(1500), ce(1920), ce(1950), ce(1990)];
		expect(gapStatuses(timeline, missed(ce(1600), ['ce1920', undefined]))).toEqual(['open', 'open', 'tried', 'ruledOut', 'ruledOut']);
	});

	it('rules out the gaps that split a tried range', () => {
		// Tried between 1800 and 1900; 1850 was placed since.
		const timeline = [ce(1800), ce(1850), ce(1900)];
		expect(gapStatuses(timeline, missed(ce(1950), ['ce1800', 'ce1900']))).toEqual(['open', 'ruledOut', 'ruledOut', 'open']);
	});

	it('combines several misses, across BCE and CE', () => {
		const timeline = [bce(-500), bce(-100), ce(100), ce(900)];
		const card = missed(ce(500), [undefined, 'bce-500'], ['bce-100', 'ce100']);
		expect(gapStatuses(timeline, card)).toEqual(['tried', 'open', 'tried', 'open', 'open']);
	});

	it('ignores strikes from older games, with no position recorded', () => {
		const card = { ...ce(1950), strikes: [{ playerId: 'p', rangeKnownBad: 'Must be after 1800' }] } as Event;
		expect(gapStatuses([ce(1800), ce(1900)], card)).toEqual(['open', 'open', 'open']);
	});

	it('ignores strikes naming events that are not in the timeline', () => {
		expect(gapStatuses([ce(1800), ce(1900)], missed(ce(1950), ['ce1066', 'ce1900']))).toEqual(['open', 'open', 'open']);
	});

	it('never blocks the correct gap, even if the strikes disagree', () => {
		// Bad data: claims the card was wrong before 1800, but it does belong there.
		expect(gapStatuses([ce(1800), ce(1900)], missed(ce(1700), [undefined, 'ce1800']))).toEqual(['open', 'open', 'open']);
	});
});

describe("missDistance", () => {
	// Minimal events: CE years in `date`, BCE years in `dateBCE`.
	const ce = (year: number, id = `ce${year}`) => ({ _id: id, title: id, date: `${String(year).padStart(4, "0")}-06-01T00:00:00.000Z` }) as unknown as Event;
	const bce = (year: number, id = `bce${year}`) => ({ _id: id, title: id, dateBCE: -year }) as unknown as Event;
	const timeline = [bce(500), ce(1066), ce(1492), ce(1914)];

	it("is zero for the correct gap", () => {
		expect(missDistance(timeline, ce(1600), 3)).toEqual({ missGaps: 0, missYears: 0 });
	});

	it("measures a too-early guess to the event after the chosen gap", () => {
		// 1600 belongs between 1492 and 1914 (gap 3); "between 500 BCE and 1066" is gap 1.
		expect(missDistance(timeline, ce(1600), 1)).toEqual({ missGaps: 2, missYears: 534 });
	});

	it("measures a too-late guess to the event before the chosen gap", () => {
		// "after 1914" (gap 4) for 1600: 314 years off.
		expect(missDistance(timeline, ce(1600), 4)).toEqual({ missGaps: 1, missYears: 314 });
	});

	it("crosses the BCE/CE line", () => {
		// 44 BCE belongs in gap 1; "after 1914" is 3 gaps off and 1957 years (no year 0).
		expect(missDistance(timeline, bce(44), 4)).toEqual({ missGaps: 3, missYears: 1957 });
	});
});

describe("gapStatuses for a card that was tried on another timeline", () => {
	const year = (id: string, y: number, strikes?: object[]) => ({ _id: id, title: id, date: `${y}-01-01T00:00:00.000Z`, strikes }) as unknown as Event;

	it("rules out gaps by the dates of events that aren't in this one", () => {
		const timeline = [year("a", 1500), year("b", 1600), year("c", 1900)];
		const known = { x: year("x", 1400), y: year("y", 1700) };
		const card = year("card", 1950, [{ earlierEventId: "x", laterEventId: "y" }]);
		// Not between 1400 and 1700: that covers 1500-1600, but only part of the gaps beside it.
		expect(gapStatuses(timeline, card, known)).toEqual(["open", "ruledOut", "open", "open"]);
		expect(gapStatuses(timeline, card)).toEqual(["open", "open", "open", "open"]);
	});
});
