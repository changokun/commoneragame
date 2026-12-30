/**
 * How the admin last left the events list: filters, sorting and page. Kept in
 * localStorage, which all tabs share, because events open in a new tab and
 * "Back to events" then shows the list there.
 *
 * The key isn't on storage.ts's keep list, so a STORAGE_VERSION change
 * clears it. That only costs setting the filters again.
 */
import { isRecord, readJson, write } from "../../../services/storage";

const EVENTS_VIEW_KEY = "CE-adminEventsView";

export interface EventsView {
	searchQuery: string;
	/** Difficulties to show, 1-5. Empty = all. */
	difficulties: number[];
	/** Statuses to show. Empty = all. */
	statuses: string[];
	/** Tag ids to show, tags under them included (tagMatcher). Empty = all. */
	tags: string[];
	/** Only events submitted by players */
	onlyContributed: boolean;
	/** Column to sort by. null = the API's order. */
	sortBy: string | null;
	sortDirection: "asc" | "desc";
	itemsPerPage: number;
	/** 1 = the first page */
	currentPage: number;
}

export const DEFAULT_EVENTS_VIEW: EventsView = {
	searchQuery: "",
	difficulties: [],
	statuses: [],
	tags: [],
	onlyContributed: false,
	sortBy: null,
	sortDirection: "asc",
	itemsPerPage: 50,
	currentPage: 1,
};

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) > 0;

/** Does a stored value have the right shape? If not, the defaults are used. */
function isEventsView(value: unknown): value is EventsView {
	return (
		isRecord(value) &&
		typeof value.searchQuery === "string" &&
		Array.isArray(value.difficulties) && value.difficulties.every((d) => typeof d === "number") &&
		Array.isArray(value.statuses) && value.statuses.every((s) => typeof s === "string") &&
		Array.isArray(value.tags) && value.tags.every((t) => typeof t === "string") &&
		typeof value.onlyContributed === "boolean" &&
		(value.sortBy === null || typeof value.sortBy === "string") &&
		(value.sortDirection === "asc" || value.sortDirection === "desc") &&
		isCount(value.itemsPerPage) &&
		isCount(value.currentPage)
	);
}

/** The list as it was last left, or the defaults. */
export function readEventsView(): EventsView {
	return readJson(EVENTS_VIEW_KEY, DEFAULT_EVENTS_VIEW, isEventsView);
}

/** Remember how the list looks now. */
export function saveEventsView(view: EventsView): void {
	write(EVENTS_VIEW_KEY, JSON.stringify(view));
}
