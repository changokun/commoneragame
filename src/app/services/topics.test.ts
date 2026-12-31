/** Which topics the New Game page offers, against a small fake API. */
import { beforeEach, expect, it, vi } from "vitest";
import { loadTopicGroups } from "./topics";

const children: Record<string, { _id: string; name: string }[]> = {
	geo: [{ _id: "atlantis", name: "Atlantis" }],
	topic: [{ _id: "culture", name: "Culture" }, { _id: "baseball", name: "Baseball" }, { _id: "war", name: "War" }],
};
/** The API's answer to /stack for each topic: a count, or "error" for a 500. */
let counts: Record<string, number | "error">;
let stackBodies: Record<string, unknown>[];

beforeEach(() => {
	counts = { atlantis: 0, culture: 12, baseball: 0, war: 1 };
	stackBodies = [];
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const path = new URL(url).pathname;
		if (path.endsWith("/stack")) {
			const body = JSON.parse(String(init?.body));
			stackBodies.push(body);
			const count = counts[body.filterTags[0]];
			return count === "error" ? new Response("{}", { status: 500 }) : new Response(JSON.stringify({ count }));
		}
		const parent = path.match(/\/tags\/(\w+)\/children$/)?.[1];
		return new Response(JSON.stringify(parent ? children[parent] : [{ _id: "geo", name: "Geographic" }, { _id: "topic", name: "Topic" }]));
	}));
});

it("leaves out topics without events, and headings without topics", async () => {
	const groups = await loadTopicGroups();
	expect(groups.map((g) => [g.name, g.children.map((c) => c.name)])).toEqual([["Topic", ["Culture", "War"]]]);
});

it("counts events of any date and difficulty", async () => {
	await loadTopicGroups();
	expect(stackBodies).toHaveLength(4);
	for (const body of stackBodies) {
		expect(body).toMatchObject({ from: "13.8 billion years ago", to: `${new Date().getFullYear()} CE`, difficultyMin: 1, difficultyMax: 5 });
	}
});

it("keeps a topic when its events can't be counted", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	counts.baseball = "error";
	const groups = await loadTopicGroups();
	expect(groups[0].children.map((c) => c.name)).toEqual(["Culture", "Baseball", "War"]);
});
