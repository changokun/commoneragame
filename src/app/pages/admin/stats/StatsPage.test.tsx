/**
 * The contributed-events section of the stats page. The charts draw nothing in
 * jsdom (it has no layout), so these read the "Show data" table instead.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { StatsPage } from "./StatsPage";
import type { UsageStats } from "./statsData";

const empty: UsageStats = {
	range: { from: "2026-12-17", to: "2026-12-18" },
	settings: { pauseMinutes: 5, abandonHours: 24 },
	totals: { started: 0, finished: 0, won: 0, abandoned: 0, inProgress: 0, withMoves: 0, medianActiveMinutes: null, medianMoves: null, medianDeckPlacedPercent: null },
	perDay: [], heatmap: [], durations: [], mistakesPerGame: [], heartsRanOutAt: [],
	bySettings: [], dropOff: [], tags: [], presets: [], cards: [],
};

function renderWith(contributions: UsageStats["contributions"]) {
	localStorage.setItem("CE-Admin-Token", "T");
	vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...empty, contributions }))));
	render(<MemoryRouter><StatsPage /></MemoryRouter>);
}

describe("events submitted per day", () => {
	it("shows each day by status, and how many wait for review", async () => {
		renderWith({
			perDay: [
				{ date: "2026-12-17", published: 0, pending: 0, rejected: 0 },
				{ date: "2026-12-18", published: 4, pending: 2, rejected: 1 },
			],
			waitingForReview: 9,
		});
		expect(await screen.findByText(/9 waiting for review in all/)).toBeInTheDocument();
		const header = screen.getByText("Waiting", { selector: "th" });
		const rows = within(header.closest("table")!).getAllByRole("row", { hidden: true });
		expect([...rows[2].children].map((c) => c.textContent)).toEqual(["Dec 18", "4", "2", "1"]);
	});

	it("says so when nothing was submitted", async () => {
		renderWith({ perDay: [{ date: "2026-12-18", published: 0, pending: 0, rejected: 0 }], waitingForReview: 0 });
		expect(await screen.findByText("No events submitted in this range.")).toBeInTheDocument();
	});

	it("leaves the section out with an older API", async () => {
		renderWith(undefined);
		expect(await screen.findByText("Games per day")).toBeInTheDocument();
		expect(screen.queryByText("Events submitted per day")).not.toBeInTheDocument();
	});
});
