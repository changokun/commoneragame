import { describe, it, expect } from "vitest";
import { describeDraw, describeCorrectMove, describeIncorrectMove } from "./announcements";
import type { Event } from "../types";

/** Minimal event; only the fields the announcements read. */
const event = (overrides: Partial<Event> = {}): Event =>
	({ _id: "e1", title: "Cyrus the Great Becomes King of Persia", dateBCE: -559, ...overrides }) as Event;

describe("describeDraw", () => {
	it("names the card and the task", () => {
		expect(describeDraw(event())).toBe(
			"Drew Cyrus the Great Becomes King of Persia. Choose where it goes in the timeline.",
		);
	});

	it("repeats what earlier misses taught about a redrawn card", () => {
		const redrawn = event({
			strikes: [
				{ playerId: "p", rangeKnownBad: "Must be after 600 BCE" },
				{ playerId: "p" }, // a strike with no range adds nothing
				{ playerId: "p", rangeKnownBad: "Must be before 500 BCE" },
			],
		});
		expect(describeDraw(redrawn)).toBe(
			"Drew Cyrus the Great Becomes King of Persia. Must be after 600 BCE. Must be before 500 BCE. Choose where it goes in the timeline.",
		);
	});
});

describe("describeDraw ruled-out places", () => {
	it("says how many places earlier tries rule out", () => {
		expect(describeDraw(event({}), 3)).toContain("3 places are ruled out by earlier tries.");
		expect(describeDraw(event({}), 1)).toContain("1 place is ruled out by earlier tries.");
		expect(describeDraw(event({}))).not.toContain("ruled out");
	});
});

describe("describeCorrectMove", () => {
	it("gives the revealed year and progress towards the target", () => {
		expect(describeCorrectMove(event(), 4, 10)).toBe(
			"Correct. Cyrus the Great Becomes King of Persia, 559 BCE. Timeline: 4 of 10 events.",
		);
	});

	it("reads a CE year in UTC", () => {
		const ce = event({ title: "Angkor Wat begun", dateBCE: undefined, date: "1113-01-01T00:00:00.000Z" });
		expect(describeCorrectMove(ce, 5, 10)).toContain("Angkor Wat begun, 1113.");
	});
});

describe("describeIncorrectMove", () => {
	it("gives the newest hint and the hearts left, but not the year", () => {
		const missed = event({
			strikes: [
				{ playerId: "p", rangeKnownBad: "Must be after 600 BCE" },
				{ playerId: "p", rangeKnownBad: "Must be before 500 BCE" },
			],
		});
		const text = describeIncorrectMove(missed, 2, 3);
		expect(text).toBe(
			"Not there. Cyrus the Great Becomes King of Persia moved to your missed cards. Must be before 500 BCE. 1 of 3 hearts left.",
		);
		expect(text).not.toContain("559");
	});

	it("leaves the hint out when the miss has none", () => {
		expect(describeIncorrectMove(event({ strikes: [{ playerId: "p" }] }), 1, 3)).toBe(
			"Not there. Cyrus the Great Becomes King of Persia moved to your missed cards. 2 of 3 hearts left.",
		);
	});
});
