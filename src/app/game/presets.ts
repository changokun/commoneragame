/**
 * Presets on the New Game page: what a preset fills in, and whether the
 * player has changed anything since.
 *
 * Plain functions with no React (like the rest of src/app/game/), so they
 * can be unit-tested directly. NewGamePage uses them to keep its one start
 * button honest: "Play European History" while the settings are exactly the
 * preset's, "Play custom game" once anything differs.
 */

import { DEFAULT_MISTAKE_MODE, MistakeMode, Preset } from "../types";

/**
 * The game settings a player can change on the New Game page, in the
 * shape the form keeps them (dates split into a number and a suffix).
 */
export interface GameSetup {
	beginningFromNumber: string;
	beginningFromSuffix: string;
	upThroughNumber: string;
	upThroughSuffix: string;
	filterTags: string[];
	mistakeMode: MistakeMode;
	strikeLimit: number;
	targetScore: number;
	difficultyRange: [number, number];
}

/** The settings a preset fills in. The rest (lives, target, difficulty) stay at the defaults. */
export type PresetSetup = Pick<GameSetup, "beginningFromNumber" | "beginningFromSuffix" | "upThroughNumber" | "upThroughSuffix" | "filterTags" | "mistakeMode">;

/**
 * Split a preset date such as "13.8 billion years ago" or "2000 BCE" into
 * the form's number and suffix ("13.8" and "billion years ago").
 */
function splitPresetDate(value: string): { number: string; suffix: string } {
	return {
		number: parseFloat(value).toString(),
		suffix: value.replace(/^[\d,.]+\s+/, ""),
	};
}

/**
 * What a preset puts into the New Game form.
 * Presets are about content; they only set a mistake mode if they pin one.
 *
 * @param preset - a preset from GET /presets (empty dates already filled in)
 */
export function settingsFromPreset(preset: Preset): PresetSetup {
	const from = splitPresetDate(preset.beginningFrom);
	const to = splitPresetDate(preset.upThrough);
	return {
		beginningFromNumber: from.number,
		beginningFromSuffix: from.suffix,
		upThroughNumber: to.number,
		upThroughSuffix: to.suffix,
		filterTags: [...preset.filterTags],
		mistakeMode: preset.mistakeMode ?? DEFAULT_MISTAKE_MODE,
	};
}

/** Same members, any order (topic tags are a set, not a list). */
function sameSet(a: string[], b: string[]): boolean {
	const set = new Set(a);
	return a.length === b.length && b.every((item) => set.has(item));
}

/**
 * Has the player changed any setting away from the preset's?
 *
 * @param current - the form's settings now
 * @param preset - the settings the preset produces (defaults plus settingsFromPreset)
 */
export function changedFromPreset(current: GameSetup, preset: GameSetup): boolean {
	return (
		current.beginningFromNumber !== preset.beginningFromNumber ||
		current.beginningFromSuffix !== preset.beginningFromSuffix ||
		current.upThroughNumber !== preset.upThroughNumber ||
		current.upThroughSuffix !== preset.upThroughSuffix ||
		current.mistakeMode !== preset.mistakeMode ||
		current.strikeLimit !== preset.strikeLimit ||
		current.targetScore !== preset.targetScore ||
		current.difficultyRange[0] !== preset.difficultyRange[0] ||
		current.difficultyRange[1] !== preset.difficultyRange[1] ||
		!sameSet(current.filterTags, preset.filterTags)
	);
}
