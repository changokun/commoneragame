/** Tests for the one-sentence summary of a player's events. */
import { describe, expect, it } from "vitest";
import { summarizeEvents } from "./statusText";

const some = (pending: number, published: number, rejected: number) => [
	...Array(pending).fill({ status: "pending" }),
	...Array(published).fill({ status: "published" }),
	...Array(rejected).fill({ status: "rejected" }),
];

describe("summarizeEvents", () => {
	it.each([
		[some(0, 0, 0), "You have not added any events yet."],
		[some(1, 0, 0), "You have 1 event under review."],
		[some(2, 23, 0), "You have 2 events under review and 23 events published."],
		[some(2, 23, 1), "You have 2 events under review, 23 events published, and 1 event not accepted."],
	])("%#: %s", (events, sentence) => {
		expect(summarizeEvents(events)).toBe(sentence);
	});
});
