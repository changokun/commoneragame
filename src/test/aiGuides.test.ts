/**
 * The guides for AI assistants (ai-guides/, served by vite/aiGuides.ts):
 * placeholders are all filled in, and the guide covers every field and
 * route the API's contributor routes have (game-phase-api
 * routes/contribute.js, services/contributionService.js FIELDS).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_PAGES } from "../app/seo";
import { AI_GUIDES, renderGuide } from "../../vite/aiGuides";

const read = (name: string) => fs.readFileSync(path.resolve(__dirname, "../../ai-guides", name), "utf8");

describe("AI guides", () => {
	it("fill in the API's address everywhere, without a doubled slash", () => {
		for (const name of Object.keys(AI_GUIDES)) {
			const text = renderGuide(read(name), "https://api.test/common-era/");
			expect(text).not.toMatch(/\{\{/);
			expect(text).not.toContain("common-era//");
		}
		expect(renderGuide(read("contribute.md"), "https://api.test/common-era")).toContain("https://api.test/common-era/contribute/me");
	});

	it("describe every submission field and every contributor route", () => {
		const guide = read("contribute.md");
		for (const field of ["title", "description", "year", "month", "day", "datePrecision", "difficulty", "tags", "sources"]) {
			expect(guide).toContain(`| \`${field}\` |`);
		}
		for (const route of ["/contribute/me", "/contribute/format", "/contribute/summary", "/contribute/events", "/contribute/events/{id}"]) {
			expect(guide).toContain(route);
		}
	});

	it("are linked: llms.txt points to the contributor guide", () => {
		expect(read("llms.txt")).toContain("(/contribute.md)");
	});

	it("llms.txt links only to pages that exist", () => {
		const known = [...PUBLIC_PAGES.map((page) => page.path), "/contribute.md"];
		for (const [, link] of read("llms.txt").matchAll(/\]\(([^)]+)\)/g)) expect(known).toContain(link);
	});
});
