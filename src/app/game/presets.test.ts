import { describe, it, expect } from "vitest";
import { changedFromPreset, difficultyRangeLabel, GameSetup, openDates, settingsFromPreset } from "./presets";
import { Preset } from "../types";

/** A preset as GET /presets sends it (after the page fills in empty dates). */
function preset(overrides: Partial<Preset> = {}): Preset {
	return { name: "European History", beginningFrom: "2000 BCE", upThrough: "2026 CE", filterTags: ["europe"], ...overrides } as Preset;
}

/** Defaults plus a preset: what the form holds right after picking it. */
function setupFor(p: Preset): GameSetup {
	return { strikeLimit: 3, targetScore: 10, ...settingsFromPreset(p) };
}

describe("settingsFromPreset", () => {
	it("splits the dates into number and suffix", () => {
		expect(settingsFromPreset(preset())).toMatchObject({
			beginningFromNumber: "2000", beginningFromSuffix: "BCE",
			upThroughNumber: "2026", upThroughSuffix: "CE",
		});
	});

	it("keeps decimals in deep-time dates", () => {
		const s = settingsFromPreset(preset({ beginningFrom: "13.8 billion years ago" }));
		expect([s.beginningFromNumber, s.beginningFromSuffix]).toEqual(["13.8", "billion years ago"]);
	});

	it("uses the default mistake mode unless the preset pins one", () => {
		expect(settingsFromPreset(preset()).mistakeMode).toBe("permanent");
		expect(settingsFromPreset(preset({ mistakeMode: "fixable" })).mistakeMode).toBe("fixable");
	});

	it("uses the preset's difficulty range, or 2 to 3 from an API without one", () => {
		expect(settingsFromPreset(preset({ difficultyMin: 1, difficultyMax: 5 })).difficultyRange).toEqual([1, 5]);
		expect(settingsFromPreset(preset()).difficultyRange).toEqual([2, 3]);
	});

	it("copies the tags, so editing the form can't change the preset", () => {
		const p = preset();
		settingsFromPreset(p).filterTags.push("asia");
		expect(p.filterTags).toEqual(["europe"]);
	});
});

describe("a preset without limits", () => {
	it("works without a topic list (Pre-History, from an older API)", () => {
		expect(settingsFromPreset(preset({ filterTags: undefined })).filterTags).toEqual([]);
	});

	it("gets real dates for its open ends", () => {
		expect(openDates({})).toEqual({ beginningFrom: "13.8 billion years ago", upThrough: `${new Date().getFullYear()} CE` });
		expect(openDates({ beginningFrom: "4000 BCE", upThrough: "1950 CE" })).toEqual({ beginningFrom: "4000 BCE", upThrough: "1950 CE" });
	});
});

describe("difficultyRangeLabel", () => {
	it("names both ends, or the only level", () => {
		expect(difficultyRangeLabel([2, 3])).toBe("Elementary to Secondary");
		expect(difficultyRangeLabel([5, 5])).toBe("PhD");
	});
});

describe("changedFromPreset", () => {
	const base = setupFor(preset({ filterTags: ["europe", "war"] }));

	it("is false right after picking the preset", () => {
		expect(changedFromPreset({ ...base }, base)).toBe(false);
	});

	it("ignores the order of topic tags", () => {
		expect(changedFromPreset({ ...base, filterTags: ["war", "europe"] }, base)).toBe(false);
	});

	it.each([
		["a date", { beginningFromNumber: "1000" }],
		["a date suffix", { upThroughSuffix: "BCE" }],
		["a topic", { filterTags: ["europe"] }],
		["the mistake mode", { mistakeMode: "fixable" as const }],
		["the lives", { strikeLimit: 5 }],
		["the target", { targetScore: 15 }],
		["the difficulty", { difficultyRange: [1, 3] as [number, number] }],
	])("is true after changing %s", (_, change) => {
		expect(changedFromPreset({ ...base, ...change }, base)).toBe(true);
	});
});
