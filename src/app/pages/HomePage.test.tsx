/** The homepage's event count and "What's new" section. */
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { HomePage } from "./HomePage";
import { WhatsNew } from "../components/WhatsNew";
import { yearInWords } from "../components/GameOverview";
import { NEWS_POSTS } from "../content/whatsNew";

const renderHome = (answer: () => Promise<Response>) => {
	vi.stubGlobal("fetch", vi.fn(answer));
	const { container } = render(<MemoryRouter><HomePage /></MemoryRouter>);
	return container;
};

describe("event count", () => {
	it("shows how many events there are and the years they span", async () => {
		const page = renderHome(async () => new Response(JSON.stringify({ publishedEvents: 1312, firstYear: -4200000, lastYear: 2022 })));
		await screen.findByText(`${(1312).toLocaleString()} events`);
		expect(page).toHaveTextContent("events to put in order, from 4.2 million years ago to 2022.");
	});

	it("stays quiet when the API can't say (an older one answers 404)", async () => {
		const page = renderHome(async () => new Response("{}", { status: 404 }));
		await waitFor(() => expect(fetch).toHaveBeenCalled());
		expect(page).not.toHaveTextContent("to put in order,");
		expect(screen.getByRole("button", { name: "Show me how to play" })).toBeInTheDocument();
	});

	it("writes deep time in words", () => {
		expect(yearInWords(-13_800_000_000)).toBe("13.8 billion years ago");
		expect(yearInWords(-490)).toBe("490 BCE");
	});
});

describe("What's new", () => {
	it("shows the newest post, with its link", () => {
		renderHome(async () => new Response("{}", { status: 404 }));
		const newest = [...NEWS_POSTS].sort((a, b) => b.date.localeCompare(a.date))[0];
		expect(NEWS_POSTS[0]).toBe(newest);
		expect(screen.getByRole("heading", { name: newest.title })).toBeInTheDocument();
		if (newest.action) expect(screen.getByRole("link", { name: newest.action.label })).toHaveAttribute("href", newest.action.to);
		// The link gets Button's styles (they're lost if it isn't Button's direct child).
		if (newest.action) expect(screen.getByRole("link", { name: newest.action.label })).toHaveAttribute("data-slot", "button");
	});

	it("can be a teaser for a post on another site", () => {
		const more = { label: "Read the full post", to: "https://blog.example.com/a-post" };
		render(<MemoryRouter><WhatsNew post={{ date: "2027-01-01", title: "News", paragraphs: ["A teaser."], more }} /></MemoryRouter>);
		expect(screen.getByRole("link", { name: more.label })).toHaveAttribute("href", more.to);
		expect(screen.getByText("January 1, 2027")).toBeInTheDocument();
	});
});
