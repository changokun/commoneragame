/**
 * Admin calls for the New Game page's presets (/admin/presets), plus the
 * count of events a preset would offer.
 */
import { adminFetch } from "./adminAuth";
import { getApiUrl } from "../config";
import { openDates } from "../game/presets";
import type { MistakeMode } from "../types";

/** What an admin can set. Empty dates mean no limit; no topics means all. */
export interface PresetFields {
	name: string;
	beginningFrom: string;
	upThrough: string;
	/** 1-5, both ends included */
	difficultyMin: number;
	difficultyMax: number;
	filterTags: string[];
	/** null = not pinned: the game's usual mode */
	mistakeMode: MistakeMode | null;
	isDefault: boolean;
	hidden: boolean;
}

/** A stored preset, as the admin routes send it. */
export interface AdminPreset extends Omit<PresetFields, "mistakeMode"> {
	_id: string;
	tagNames: string[];
	mistakeMode?: MistakeMode;
}

export interface TagOption {
	_id: string;
	name: string;
}

/** A refused change. `errors` lists every reason the API gave. */
export class PresetError extends Error {
	errors: string[];
	constructor(errors: string[]) {
		super(errors[0]);
		this.name = "PresetError";
		this.errors = errors;
	}
}

/** Call an admin route and return its JSON, or throw a PresetError. */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
	const response = await adminFetch(path, {
		method,
		...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
	});
	if (response.status === 204) return undefined as T;
	const data = await response.json().catch(() => ({}));
	if (!response.ok) {
		throw new PresetError(Array.isArray(data.errors) && data.errors.length ? data.errors : [data.message || `The request failed (${response.status}).`]);
	}
	return data as T;
}

/** Every preset in list order, hidden ones included. */
export const listPresets = async () => (await request<{ presets: AdminPreset[] }>("GET", "/admin/presets")).presets;

export const createPreset = async (fields: PresetFields) =>
	(await request<{ preset: AdminPreset }>("POST", "/admin/presets", fields)).preset;

export const updatePreset = async (id: string, fields: Partial<PresetFields>) =>
	(await request<{ preset: AdminPreset }>("PATCH", `/admin/presets/${encodeURIComponent(id)}`, fields)).preset;

export const deletePreset = (id: string) => request<void>("DELETE", `/admin/presets/${encodeURIComponent(id)}`);

/** Save a new order; returns the list in that order. */
export const reorderPresets = async (ids: string[]) =>
	(await request<{ presets: AdminPreset[] }>("POST", "/admin/presets/order", { ids })).presets;

/** Every tag, for choosing topics. */
export const listAllTags = () => request<TagOption[]>("GET", "/tags/all");

/**
 * How many published events a preset offers: the same
 * question the New Game page asks before it lets a game start.
 */
export async function countPresetEvents(preset: Pick<PresetFields, "beginningFrom" | "upThrough" | "difficultyMin" | "difficultyMax" | "filterTags">): Promise<number> {
	const { beginningFrom, upThrough } = openDates(preset);
	const response = await fetch(`${getApiUrl()}/stack`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			from: beginningFrom,
			to: upThrough,
			filterTags: preset.filterTags,
			difficultyMin: preset.difficultyMin,
			difficultyMax: preset.difficultyMax,
		}),
	});
	if (!response.ok) throw new Error(`Counting events failed (${response.status}).`);
	return (await response.json()).count ?? 0;
}
