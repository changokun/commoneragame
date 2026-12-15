/**
 * Tests for services/storage.ts: the storage version check that clears old
 * caches after a deploy, and the reads that must never throw.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
	STORAGE_VERSION,
	prepareStorage,
	isDisposableKey,
	readJson,
	isRecord,
	readEventCache,
	cacheEvents,
	forgetGame,
	getSavedGameId,
	saveGameId,
	getGamesCreatedCount,
	incrementGamesCreatedCount,
	markMistakeGuideSeen,
} from "./storage";
import type { Event } from "../types";

/** A minimal event for the cache tests. */
const event = (id: string): Event => ({ _id: id, title: `Event ${id}`, date: "1900-01-01T00:00:00.000Z" }) as Event;

beforeEach(() => {
	localStorage.clear();
	vi.restoreAllMocks();
});

describe("prepareStorage", () => {
	it("clears caches but keeps identity and player records in a browser with no version", () => {
		localStorage.setItem("CE-JWT", "token");
		localStorage.setItem("CE-PlayerId", "player");
		localStorage.setItem("CE-account", "{}");
		localStorage.setItem("CE-Admin-Token", "admin");
		localStorage.setItem("CE-adminDevice", "1");
		localStorage.setItem("CE-myFeedback", "{}");
		localStorage.setItem("ce-numberOfGamesCreated", "3");
		localStorage.setItem("CE-mistake-guide-seen-permanent", "1");
		localStorage.setItem("CE-currentGameId", "g1");
		localStorage.setItem("CE-game-event-cache-g1", "{}");
		localStorage.setItem("CE-game-event-cache-g2", "{}");
		localStorage.setItem("CE-userSession", "{}"); // legacy key
		localStorage.setItem("umami.disabled", "1"); // not ours

		const result = prepareStorage();

		expect(result.from).toBeNull();
		expect(result.cleared.sort()).toEqual(["CE-currentGameId", "CE-game-event-cache-g1", "CE-game-event-cache-g2", "CE-userSession"]);
		expect(localStorage.getItem("CE-JWT")).toBe("token");
		expect(localStorage.getItem("CE-myFeedback")).toBe("{}");
		expect(localStorage.getItem("CE-mistake-guide-seen-permanent")).toBe("1");
		expect(localStorage.getItem("umami.disabled")).toBe("1");
		expect(localStorage.getItem("CE-storageVersion")).toBe(String(STORAGE_VERSION));
	});

	it("does nothing when the version matches", () => {
		localStorage.setItem("CE-storageVersion", String(STORAGE_VERSION));
		localStorage.setItem("CE-game-event-cache-g1", "{}");
		expect(prepareStorage().cleared).toEqual([]);
		expect(localStorage.getItem("CE-game-event-cache-g1")).toBe("{}");
	});

	it("clears caches after a rollback to an older build", () => {
		localStorage.setItem("CE-storageVersion", String(STORAGE_VERSION + 1));
		localStorage.setItem("CE-game-event-cache-g1", "{}");
		expect(prepareStorage().cleared).toEqual(["CE-game-event-cache-g1"]);
		expect(localStorage.getItem("CE-storageVersion")).toBe(String(STORAGE_VERSION));
	});

	it("never throws when storage is unavailable", () => {
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("SecurityError");
		});
		vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() => prepareStorage()).not.toThrow();
	});
});

describe("isDisposableKey", () => {
	it("treats unknown game keys as caches and other software's keys as not ours", () => {
		expect(isDisposableKey("CE-something-new")).toBe(true);
		expect(isDisposableKey("CE-JWT")).toBe(false);
		expect(isDisposableKey("CE-mistake-guide-seen-fixable")).toBe(false);
		expect(isDisposableKey("someone-else")).toBe(false);
	});
});

describe("readJson", () => {
	it("returns the fallback and removes a corrupt value", () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		localStorage.setItem("CE-x", "{not json");
		expect(readJson("CE-x", { ok: true }, (v): v is { ok: boolean } => isRecord(v))).toEqual({ ok: true });
		expect(localStorage.getItem("CE-x")).toBeNull();
	});

	it("returns the fallback for a value of the wrong shape", () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		localStorage.setItem("CE-x", "[1,2]");
		expect(readJson("CE-x", {}, isRecord)).toEqual({});
	});
});

describe("event cache", () => {
	it("merges new events into a game's cache", () => {
		cacheEvents("g1", [event("a")]);
		cacheEvents("g1", [event("b")]);
		expect(Object.keys(readEventCache("g1")).sort()).toEqual(["a", "b"]);
	});

	it("ignores a cache that isn't a map of events", () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		localStorage.setItem("CE-game-event-cache-g1", JSON.stringify({ a: "not an event" }));
		expect(readEventCache("g1")).toEqual({});
	});

	it("drops other games' caches when storage is full, then saves", () => {
		cacheEvents("old", [event("x")]);
		const realSetItem = Storage.prototype.setItem;
		let calls = 0;
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
			calls++;
			if (calls === 1) throw new DOMException("full", "QuotaExceededError");
			realSetItem.call(this, key, value);
		});
		cacheEvents("g1", [event("a")]);
		expect(localStorage.getItem("CE-game-event-cache-old")).toBeNull();
		expect(Object.keys(readEventCache("g1"))).toEqual(["a"]);
	});

	it("forgetGame removes the saved id and the cache of that game only", () => {
		saveGameId("g1");
		cacheEvents("g1", [event("a")]);
		cacheEvents("g2", [event("b")]);
		forgetGame("g1");
		expect(getSavedGameId()).toBeNull();
		expect(readEventCache("g1")).toEqual({});
		expect(Object.keys(readEventCache("g2"))).toEqual(["b"]);
	});

	it("forgetGame keeps the saved id of a different game", () => {
		saveGameId("g2");
		forgetGame("g1");
		expect(getSavedGameId()).toBe("g2");
	});
});

describe("player records", () => {
	it("counts created games, treating junk as zero", () => {
		localStorage.setItem("ce-numberOfGamesCreated", "NaN");
		expect(getGamesCreatedCount()).toBe(0);
		expect(incrementGamesCreatedCount()).toBe(1);
		expect(incrementGamesCreatedCount()).toBe(2);
	});

	it("reports a guide as new only the first time", () => {
		expect(markMistakeGuideSeen("permanent")).toBe(true);
		expect(markMistakeGuideSeen("permanent")).toBe(false);
		expect(markMistakeGuideSeen("fixable")).toBe(true);
	});
});
