import { describe, expect, it } from "vitest";
import { buildTagRows, filterTagRows, groupTagRows, NO_PARENT, sortTagRows, tagMatcher, type TagRow } from "./tagTree";

const tags = [
	{ _id: "geo", name: "Geographic", parent: null },
	{ _id: "topic", name: "Topic", parent: null },
	{ _id: "eu", name: "Europe", parent: "geo" },
	{ _id: "we", name: "Western Europe", parent: "eu" },
	{ _id: "fr", name: "France", parent: "we", aliases: ["Gaul"] },
	{ _id: "sci", name: "Science", parent: "topic" },
];
const rows = buildTagRows(tags);
const names = (list: TagRow[]) => list.map((row) => row.tag.name);
const all = { under: null, directOnly: false, search: "" };

describe("buildTagRows", () => {
	it("finds each tag's ancestors, children and descendants", () => {
		const europe = rows.find((row) => row.tag._id === "eu")!;
		expect(europe.ancestors.map((tag) => tag.name)).toEqual(["Geographic"]);
		expect(europe.childCount).toBe(1);
		expect(europe.descendantCount).toBe(2);
		expect(rows.find((row) => row.tag._id === "fr")!.ancestors.map((tag) => tag._id)).toEqual(["geo", "eu", "we"]);
	});

	it("survives tags that are each other's parent", () => {
		const loop = buildTagRows([{ _id: "a", name: "A", parent: "b" }, { _id: "b", name: "B", parent: "a" }]);
		expect(loop.map((row) => row.ancestors.length)).toEqual([1, 1]);
	});
});

describe("filterTagRows", () => {
	it("shows everything under a tag, or only its direct children", () => {
		expect(names(filterTagRows(rows, { ...all, under: "eu" }))).toEqual(["Western Europe", "France"]);
		expect(names(filterTagRows(rows, { ...all, under: "eu", directOnly: true }))).toEqual(["Western Europe"]);
	});

	it("finds tags without a parent", () => {
		expect(names(filterTagRows(rows, { ...all, under: NO_PARENT }))).toEqual(["Geographic", "Topic"]);
	});

	it("searches names and aliases, ignoring case and accents", () => {
		expect(names(filterTagRows(rows, { ...all, search: "gáUL " }))).toEqual(["France"]);
	});
});

describe("tagMatcher", () => {
	const matches = (chosen: string[], eventTags: string[]) => tagMatcher(rows, chosen)(eventTags);

	it("covers the tags under a chosen one", () => {
		expect(matches(["eu"], ["fr"])).toBe(true);
		expect(matches(["fr"], ["eu"])).toBe(false);
		expect(matches(["geo"], ["fr"])).toBe(true);
	});

	it("takes either of two places, but both a place and a topic", () => {
		expect(matches(["fr", "we"], ["we"])).toBe(true);
		expect(matches(["eu", "sci"], ["fr"])).toBe(false);
		expect(matches(["eu", "sci"], ["fr", "sci"])).toBe(true);
	});

	it("matches everything when nothing is chosen", () => {
		expect(matches([], [])).toBe(true);
	});
});

describe("sorting and grouping", () => {
	it("sorts by a count, with ties A to Z", () => {
		expect(names(sortTagRows(rows, "under", true))).toEqual(["Geographic", "Europe", "Topic", "Western Europe", "France", "Science"]);
	});

	it("groups by type and by parent", () => {
		const labels = (grouping: "type" | "parent") => groupTagRows(rows, grouping).map((group) => `${group.label}: ${group.rows.length}`);
		expect(labels("type")).toEqual(["No parent: 2", "Geographic: 3", "Topic: 1"]);
		expect(labels("parent")).toEqual(["No parent: 2", "Geographic: 1", "Geographic › Europe: 1", "Geographic › Europe › Western Europe: 1", "Topic: 1"]);
	});
});
