/**
 * "My feedback": the hearts, flags and comments this player has given, so
 * event cards can show them every time the event comes up (a filled heart,
 * a filled flag), instead of a colour that fades after a few seconds.
 *
 * WHERE IT LIVES
 * Anonymous players all share one account on the server, so the server can't
 * say which hearts are *this* player's. The browser remembers instead, in
 * localStorage. For each piece of feedback it keeps the server's id and the
 * owner key the API handed out (POST /events/:id/feedback), which is what lets
 * the player un-heart later (DELETE needs the key).
 *
 * LOGGED-IN PLAYERS (planned)
 * Components only use the functions and the hook below, never localStorage.
 * When accounts arrive, a logged-in player's feedback can come from the
 * server behind this same interface, and on first login allMyFeedback() gives
 * every id + owner key so the account can claim what the browser gave
 * anonymously.
 */
import { useSyncExternalStore } from "react";
import { MY_FEEDBACK_KEY } from "../constants";

/** One piece of feedback the server stored. */
export interface FeedbackRef {
	/** Server id; null if an older API didn't return one */
	id: string | null;
	/** Proves ownership for DELETE; only anonymous feedback has one */
	ownerKey?: string;
	/** When it was given (ISO), for showing and for a future account claim */
	at: string;
}

/** A flag, with the reason the player picked. */
export interface FlagRef extends FeedbackRef {
	reason: string;
}

/** Everything this player has given one event. */
export interface MyEventFeedback {
	favorite?: FeedbackRef;
	flags: FlagRef[];
	comments: FeedbackRef[];
}

type Store = Record<string, MyEventFeedback>;

/** Shared "nothing given" value: one object, so React sees no change between reads. */
const NONE: MyEventFeedback = Object.freeze({ flags: [], comments: [] }) as MyEventFeedback;

// ---------------------------------------------------------------------------
// Reading and writing localStorage
// ---------------------------------------------------------------------------

// The parsed store, cached so every read doesn't re-parse JSON. It's reset on
// each write and when another tab changes the value (the "storage" event).
let cache: Store | null = null;

function readStore(): Store {
	if (cache) return cache;
	try {
		const parsed = JSON.parse(localStorage.getItem(MY_FEEDBACK_KEY) || "{}");
		cache = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
	} catch {
		cache = {}; // corrupted value: start over rather than break the cards
	}
	return cache!;
}

function writeStore(next: Store): void {
	cache = next;
	localStorage.setItem(MY_FEEDBACK_KEY, JSON.stringify(next));
	listeners.forEach((listener) => listener());
}

/** Applies a change to one event's entry, copying instead of mutating (so React sees new objects). */
function updateEvent(eventId: string, change: (current: MyEventFeedback) => MyEventFeedback): void {
	const store = readStore();
	const current = store[eventId] ?? NONE;
	writeStore({ ...store, [eventId]: change({ flags: [...current.flags], comments: [...current.comments], favorite: current.favorite }) });
}

// ---------------------------------------------------------------------------
// Subscribing (for the React hook)
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();

/**
 * Register a callback for any change. Returns the unsubscribe function, the
 * shape useSyncExternalStore expects. Changes from other tabs arrive as
 * "storage" events, so hearting in one tab fills the heart in another.
 */
function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	const onStorage = (e: StorageEvent) => {
		if (e.key === MY_FEEDBACK_KEY) {
			cache = null;
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** What this player has given one event (an empty entry if nothing). */
export function getMyFeedback(eventId: string): MyEventFeedback {
	return readStore()[eventId] ?? NONE;
}

/** Every event's feedback, e.g. for an account to claim on first login. */
export function allMyFeedback(): Store {
	return readStore();
}

/** Remember a heart. */
export function recordFavorite(eventId: string, ref: FeedbackRef): void {
	updateEvent(eventId, (e) => ({ ...e, favorite: ref }));
}

/** Forget a heart (after the server deleted it, or if it can't be found there). */
export function forgetFavorite(eventId: string): void {
	updateEvent(eventId, (e) => ({ ...e, favorite: undefined }));
}

/** Remember a flag and its reason. */
export function recordFlag(eventId: string, ref: FlagRef): void {
	updateEvent(eventId, (e) => ({ ...e, flags: [...e.flags, ref] }));
}

/** Remember a comment (its text stays on the server only). */
export function recordComment(eventId: string, ref: FeedbackRef): void {
	updateEvent(eventId, (e) => ({ ...e, comments: [...e.comments, ref] }));
}

/**
 * React hook: this player's feedback for one event, re-rendering the
 * component whenever it changes (here, in another card for the same event,
 * or in another tab).
 *
 * useSyncExternalStore is React's way to read a store that lives outside
 * React (here, localStorage). It needs subscribe() and a snapshot function
 * that returns the same object until something changes, which the cache and
 * the shared NONE value make true.
 */
export function useMyFeedback(eventId: string): MyEventFeedback {
	return useSyncExternalStore(subscribe, () => getMyFeedback(eventId));
}
