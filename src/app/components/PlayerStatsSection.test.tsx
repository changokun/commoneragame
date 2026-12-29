/** Tests for "Your results" on the account page. fetch is a fake API. */
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { PlayerStatsSection } from "./PlayerStatsSection";

const show = (status: number, body: unknown) => {
	vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
	return render(<PlayerStatsSection />).container;
};
const stats = { played: 3, won: 2, winRate: 66.7, accuracy: 81.2, currentStreak: 0, longestStreak: 2 };

describe("PlayerStatsSection", () => {
	it("shows the results, rounded", async () => {
		show(200, stats);
		expect(await screen.findByText("2 (67%)")).toBeInTheDocument();
		expect(screen.getByText("81%")).toBeInTheDocument();
		expect(screen.getByText("Longest streak")).toBeInTheDocument();
	});

	it("invites a new player to finish a game", async () => {
		show(200, { played: 0, won: 0, winRate: null, accuracy: null, currentStreak: 0, longestStreak: 0 });
		expect(await screen.findByText(/Finish a game while you’re signed in/)).toBeInTheDocument();
		expect(screen.queryByText("Games played")).not.toBeInTheDocument();
	});

	it("says so when the results can't be loaded", async () => {
		show(500, {});
		expect(await screen.findByText(/couldn’t load your results/)).toBeInTheDocument();
	});

	it("isn't there at all with an API that doesn't have results yet", async () => {
		const page = show(404, {});
		await waitFor(() => expect(page).toBeEmptyDOMElement());
	});
});
