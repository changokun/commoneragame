import { describe, it, expect } from "vitest";
import { CardStat, DayCounts, groupDay, heatLevel, percent, rangeFor, sortCards } from "./statsData";

const day = (overrides: Partial<DayCounts> = {}): DayCounts => ({
	date: "2026-12-15", target: 0, allPlaced: 0, outOfHearts: 0, surrender: 0,
	abandoned: 0, inProgress: 0, unknown: 0, ...overrides,
});

const card = (title: string, overrides: Partial<CardStat> = {}): CardStat => ({
	eventId: title, title, adminDifficulty: 3, draws: 10,
	tries: [10, 0, 0], misses: [0, 0, 0], missRates: [0, null, null],
	medianMissGaps: null, medianMissYears: null, medianDecideSeconds: null,
	favorites: 0, flags: {}, flagCount: 0, ...overrides,
});

describe("groupDay", () => {
	it("joins both wins and the leftovers", () => {
		expect(groupDay(day({ target: 2, allPlaced: 1, outOfHearts: 3, inProgress: 1, unknown: 1 })))
			.toEqual({ date: "2026-12-15", won: 3, outOfHearts: 3, surrender: 0, abandoned: 0, other: 2 });
	});
});

describe("percent", () => {
	it("rounds, and shows a dash with nothing to divide by", () => {
		expect(percent(1, 3)).toBe("33%");
		expect(percent(0, 0)).toBe("–");
	});
});

describe("heatLevel", () => {
	it("is 0 for no games and 1–5 up to the busiest hour", () => {
		expect(heatLevel(0, 10)).toBe(0);
		expect(heatLevel(1, 10)).toBe(1);
		expect(heatLevel(5, 10)).toBe(3);
		expect(heatLevel(10, 10)).toBe(5);
	});
});

describe("sortCards", () => {
	const cards = [
		card("Rarely seen", { draws: 2, missRates: [100, null, null] }),
		card("Hard", { missRates: [70, 50, null] }),
		card("Easy", { missRates: [10, null, null], favorites: 4 }),
		card("Second-try trouble", { missRates: [40, 90, null] }),
	];

	it("hides cards under the minimum draws", () => {
		expect(sortCards(cards, "miss1", 5).map((c) => c.title)).toEqual(["Hard", "Second-try trouble", "Easy"]);
	});

	it("puts cards with no second tries last when sorting by the second try", () => {
		expect(sortCards(cards, "miss2", 0).map((c) => c.title)).toEqual(["Second-try trouble", "Hard", "Easy", "Rarely seen"]);
	});

	it("sorts by favourites", () => {
		expect(sortCards(cards, "favorites", 5)[0].title).toBe("Easy");
	});
});

describe("rangeFor", () => {
	const today = new Date("2026-12-15T18:00:00Z");
	it("counts today as the last day", () => {
		expect(rangeFor(7, today)).toEqual({ from: "2026-12-09", to: "2026-12-15" });
	});
	it("starts 'All' at the tracking start", () => {
		expect(rangeFor(0, today).from).toBe("2026-12-01");
	});
});
