/**
 * Presets on the New Game page: what a preset fills in, and whether the
 * player has changed anything since.
 *
 * Plain functions with no React (like the rest of src/app/game/), so they
 * can be unit-tested directly. NewGamePage uses them to keep its one start
 * button honest: "Play European History" while the settings are exactly the
 * preset's, "Play custom game" once anything differs.
 */

import { DIFFICULTY_LABELS } from "../constants";
import { DEFAULT_MISTAKE_MODE, GameState, MistakeMode, Preset } from "../types";

/** A game can't be started with fewer matching events than this. */
export const MIN_EVENTS_TO_PLAY = 10;

/** The difficulty range of a new preset, or of one from an API that doesn't send a range. */
export const DEFAULT_DIFFICULTY_RANGE: [number, number] = [2, 3];

/** A difficulty range in words: "Elementary to Secondary", or just "Secondary". */
export function difficultyRangeLabel([min, max]: [number, number]): string {
	const label = (level: number) => DIFFICULTY_LABELS[level as keyof typeof DIFFICULTY_LABELS];
	return min === max ? label(min) : `${label(min)} to ${label(max)}`;
}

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

/** The settings a preset fills in. The rest (lives, target) stay at the defaults. */
export type PresetSetup = Pick<GameSetup, "beginningFromNumber" | "beginningFromSuffix" | "upThroughNumber" | "upThroughSuffix" | "filterTags" | "mistakeMode" | "difficultyRange">;

/**
 * Split a preset date such as "13.8 billion years ago" or "2000 BCE" into
 * the form's number and suffix ("13.8" and "billion years ago").
 */
export function splitPresetDate(value: string): { number: string; suffix: string } {
	return {
		number: parseFloat(value).toString(),
		suffix: value.replace(/^[\d,.]+\s+/, ""),
	};
}

/**
 * Fill in a preset's open ends: no start means from the Big Bang, no end
 * means up to this year.
 */
export function openDates(preset: { beginningFrom?: string; upThrough?: string }): { beginningFrom: string; upThrough: string } {
	return {
		beginningFrom: preset.beginningFrom || "13.8 billion years ago",
		upThrough: preset.upThrough || `${new Date().getFullYear()} CE`,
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
		// ?? []: an API from before presets moved to the database leaves the
		// list out for a preset without topics.
		filterTags: [...(preset.filterTags ?? [])],
		mistakeMode: preset.mistakeMode ?? DEFAULT_MISTAKE_MODE,
		difficultyRange: [
			preset.difficultyMin ?? DEFAULT_DIFFICULTY_RANGE[0],
			preset.difficultyMax ?? DEFAULT_DIFFICULTY_RANGE[1],
		],
	};
}

/** A game's first or last year as text: as it was typed, or else from the year. */
function gameDate(text: string | undefined, year: string | undefined): string {
	if (text) return text;
	const number = Number(year);
	return number < 0 ? `${-number} BCE` : `${number} CE`;
}

/** The years a game's events come from, as text: "4000 BCE" and "2027 CE". */
export function gameDates({ stack }: Pick<GameState, "stack">): { from: string; to: string } {
	return { from: gameDate(stack?.fromText, stack?.from), to: gameDate(stack?.toText, stack?.to) };
}

/** A game's settings in the form's shape, to change them before it starts. */
export function settingsFromGame(game: GameState): GameSetup {
	const dates = gameDates(game);
	const from = splitPresetDate(dates.from);
	const to = splitPresetDate(dates.to);
	return {
		beginningFromNumber: from.number,
		beginningFromSuffix: from.suffix,
		upThroughNumber: to.number,
		upThroughSuffix: to.suffix,
		filterTags: [...(game.stack?.tags ?? [])],
		mistakeMode: game.settings.mistakeMode ?? DEFAULT_MISTAKE_MODE,
		strikeLimit: game.settings.strikeLimit,
		targetScore: game.settings.targetScore,
		difficultyRange: [
			game.stack?.difficultyMin ?? DEFAULT_DIFFICULTY_RANGE[0],
			game.stack?.difficultyMax ?? DEFAULT_DIFFICULTY_RANGE[1],
		],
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
