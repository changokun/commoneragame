/**
 * Tests for the player's remembered hearts, flags and comments.
 * jsdom gives a real localStorage; the module caches what it read, so each
 * test reloads the module after clearing storage (vi.resetModules).
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

/** A fresh copy of the module, with empty storage. */
async function load() {
	vi.resetModules();
	return import("./myFeedback");
}

const at = "2026-12-15T12:00:00.000Z";

describe("myFeedback", () => {
	beforeEach(() => localStorage.clear());

	it("starts empty", async () => {
		const { getMyFeedback } = await load();
		expect(getMyFeedback("e1")).toEqual({ flags: [], comments: [] });
	});

	it("remembers a heart with its id and owner key, and forgets it", async () => {
		const { getMyFeedback, recordFavorite, forgetFavorite } = await load();
		recordFavorite("e1", { id: "f1", ownerKey: "k1", at });
		expect(getMyFeedback("e1").favorite).toEqual({ id: "f1", ownerKey: "k1", at });
		forgetFavorite("e1");
		expect(getMyFeedback("e1").favorite).toBeUndefined();
	});

	it("keeps flags and comments per event, and survives a reload", async () => {
		const first = await load();
		first.recordFlag("e1", { id: "g1", reason: "confusing", at });
		first.recordComment("e1", { id: "c1", at });
		first.recordFlag("e2", { id: "g2", reason: "difficult", at });

		const again = await load(); // a new page load reads localStorage again
		expect(again.getMyFeedback("e1").flags.map((f) => f.reason)).toEqual(["confusing"]);
		expect(again.getMyFeedback("e1").comments).toHaveLength(1);
		expect(Object.keys(again.allMyFeedback())).toEqual(["e1", "e2"]);
	});

	it("survives a corrupted stored value", async () => {
		localStorage.setItem("CE-myFeedback", "{not json");
		const { getMyFeedback, recordFavorite } = await load();
		expect(getMyFeedback("e1").flags).toEqual([]);
		recordFavorite("e1", { id: "f1", at });
		expect(getMyFeedback("e1").favorite?.id).toBe("f1");
	});

	it("re-renders a component using the hook when the feedback changes", async () => {
		const { useMyFeedback, recordFavorite } = await load();
		const { result } = renderHook(() => useMyFeedback("e1"));
		expect(result.current.favorite).toBeUndefined();
		act(() => recordFavorite("e1", { id: "f1", at }));
		expect(result.current.favorite?.id).toBe("f1");
	});
});
