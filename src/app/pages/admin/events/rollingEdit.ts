/**
 * Rolling edit: going through the filtered events one after another on the
 * edit page. The events list starts it; each edit page reads where it is.
 *
 * The event ids are fixed when it starts. Going by the live filter instead
 * would shift the list: publish an event while looking at pending ones and
 * it drops out.
 *
 * Kept in sessionStorage, which belongs to one tab and survives a reload, so
 * rolling edits in two tabs don't mix. (services/storage.ts is for
 * localStorage, which all tabs share and which outlives deploys.)
 */
import { isRecord } from "../../../services/storage";

const ROLLING_EDIT_KEY = "CE-rollingEdit";

/** What was done with an event: the status it was given, deleted as a duplicate, or nothing. */
export type RollingResult = "published" | "pending" | "rejected" | "skipped" | "deleted";

export interface RollingEdit {
	/** The events to go through, in the list's order */
	ids: string[];
	/** What was done so far, by event id */
	results: Record<string, RollingResult>;
}

/** An event's address within a rolling edit. Without ?rolling, the edit page is the ordinary one. */
export function rollingEditPath(eventId: string): string {
	return `/admin/events/edit/${eventId}?rolling`;
}

/** Start a new one, replacing any earlier one in this tab. */
export function startRollingEdit(ids: string[]): void {
	save({ ids, results: {} });
}

/** The rolling edit in this tab, or null if there is none (or it's unreadable). */
export function readRollingEdit(): RollingEdit | null {
	try {
		const value: unknown = JSON.parse(sessionStorage.getItem(ROLLING_EDIT_KEY) ?? "null");
		return isRecord(value) && Array.isArray(value.ids) && isRecord(value.results) ? (value as unknown as RollingEdit) : null;
	} catch {
		return null;
	}
}

/**
 * Note what was done with an event. Setting a status again (after Previous)
 * replaces the earlier one; skipping never hides a status already given.
 */
export function recordRollingResult(eventId: string, result: RollingResult): void {
	const rolling = readRollingEdit();
	if (!rolling || (result === "skipped" && rolling.results[eventId])) return;
	save({ ...rolling, results: { ...rolling.results, [eventId]: result } });
}

/** End it, and say what was done, for the events list to show. */
export function finishRollingEdit(): string {
	const rolling = readRollingEdit();
	try {
		sessionStorage.removeItem(ROLLING_EDIT_KEY);
	} catch {
		// storage unavailable: nothing to remove
	}
	return rolling ? rollingSummary(rolling) : "";
}

/** "Rolling edit done: 12 published, 3 rejected, 2 skipped." */
export function rollingSummary({ ids, results }: RollingEdit): string {
	const done = Object.values(results);
	const count = (result: RollingResult) => done.filter((r) => r === result).length;
	const parts = [
		[count("published"), "published"],
		[count("rejected"), "rejected"],
		[count("pending"), "set to pending"],
		[count("deleted"), "deleted"],
		[count("skipped"), "skipped"],
	].filter(([n]) => n !== 0).map(([n, label]) => `${n} ${label}`);
	const heading = done.length === ids.length ? "Rolling edit done" : `Rolling edit stopped after ${done.length} of ${ids.length}`;
	return `${heading}${parts.length ? `: ${parts.join(", ")}` : ""}.`;
}

function save(rolling: RollingEdit): void {
	try {
		sessionStorage.setItem(ROLLING_EDIT_KEY, JSON.stringify(rolling));
	} catch (error) {
		console.error("Could not save the rolling edit:", error);
	}
}
