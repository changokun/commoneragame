/**
 * The admin events list: ticking events and changing their status together,
 * the "Submitted by" column and its filter. adminFetch is replaced by a fake
 * (vi.mock), so no admin token or API is needed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const events = [
	{ _id: "a", title: "Event A", status: "pending", date: "1900-01-01T00:00:00Z", difficulty: 3, feedbacks: [], tags: ["fr"], submitter: { _id: "p1", username: "Ada", contributorBlocked: false } },
	{ _id: "b", title: "Event B", status: "pending", date: "1901-01-01T00:00:00Z", difficulty: 3, feedbacks: [], submitter: null },
	{ _id: "c", title: "Event C", status: "published", date: "1902-01-01T00:00:00Z", difficulty: 3, feedbacks: [], submitter: { _id: "p2", username: "Grace", contributorBlocked: true } },
];

const tags = [
	{ _id: "geo", name: "Geographic", parent: null },
	{ _id: "eu", name: "Europe", parent: "geo" },
	{ _id: "fr", name: "France", parent: "eu" },
];

const requests: { url: string; body?: unknown }[] = [];

vi.mock("../../../services/adminAuth", async (importOriginal) => {
	const real = await importOriginal<typeof import("../../../services/adminAuth")>();
	const adminFetch = vi.fn(async (url: string, init?: RequestInit) => {
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		requests.push({ url, body });
		if (url === "/tags/all") return new Response(JSON.stringify(tags), { status: 200 });
		if (url.startsWith("/admin/events/status")) {
			return new Response(JSON.stringify({ updated: body.ids.length }), { status: 200 });
		}
		return new Response(JSON.stringify({ events }), { status: 200 });
	});
	// setEventsStatus calls the module's own adminFetch, so re-create it on the fake.
	return {
		...real,
		adminFetch,
		setEventsStatus: async (ids: string[], status: string) => {
			const res = await adminFetch("/admin/events/status", { method: "POST", body: JSON.stringify({ ids, status }) });
			return (await res.json()).updated;
		},
	};
});

import { EventsPage } from "./EventsPage";
import { DEFAULT_EVENTS_VIEW, saveEventsView } from "./eventsView";

beforeEach(() => {
	requests.length = 0;
	localStorage.clear(); // the page remembers its filters there
});

async function renderPage(firstTitle = "Event A") {
	const page = render(<MemoryRouter><EventsPage /></MemoryRouter>);
	await screen.findByText(firstTitle);
	return page;
}

describe("admin EventsPage", () => {
	it("shows who submitted each event, and filters to player submissions", async () => {
		await renderPage();
		const rowOf = (title: string) => screen.getByText(title).closest("tr")!;
		expect(within(rowOf("Event A")).getByText("Ada")).toBeInTheDocument();
		expect(within(rowOf("Event C")).getByText("(blocked)")).toBeInTheDocument();

		fireEvent.click(screen.getByLabelText("Only events submitted by players"));
		expect(screen.queryByText("Event B")).not.toBeInTheDocument();
		expect(screen.getByText("Event A")).toBeInTheDocument();
	});

	it("publishes the ticked events together and says how many changed", async () => {
		await renderPage();
		fireEvent.click(screen.getByLabelText("Select Event A"));
		fireEvent.click(screen.getByLabelText("Select Event B"));
		expect(screen.getByText("2 selected")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "Publish" }));
		expect(await screen.findByText("2 events set to published.")).toBeInTheDocument();
		expect(requests.at(-1)).toEqual({ url: "/admin/events/status", body: { ids: ["a", "b"], status: "published" } });
		// The list shows the new status, and the selection is cleared.
		expect(within(screen.getByText("Event B").closest("tr")!).getByText("Published")).toBeInTheDocument();
		expect(screen.queryByText("2 selected")).not.toBeInTheDocument();
	});

	it("ticks a whole page with the header box", async () => {
		await renderPage();
		fireEvent.click(screen.getByLabelText("Select all events on this page"));
		expect(screen.getByText("3 selected")).toBeInTheDocument();
		fireEvent.click(screen.getByLabelText("Select all events on this page"));
		expect(screen.queryByText("3 selected")).not.toBeInTheDocument();
	});

	it("filters by a tag and the ones under it, and remembers it", async () => {
		const { unmount } = await renderPage();
		fireEvent.change(screen.getByLabelText("Tags:"), { target: { value: "Europe" } }); // as picking it from the list does
		expect(screen.getByText("1 of 3 match the filters")).toBeInTheDocument();
		unmount();

		await renderPage();
		expect(screen.getByText("1 of 3 match the filters")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Remove Europe" }));
		expect(screen.getByText("3 total")).toBeInTheDocument();
	});

	it("says when there's no such tag", async () => {
		await renderPage();
		fireEvent.change(screen.getByLabelText("Tags:"), { target: { value: "Atlantis" } });
		fireEvent.keyDown(screen.getByLabelText("Tags:"), { key: "Enter" });
		expect(screen.getByText(/no tag called “Atlantis”/)).toBeInTheDocument();
	});

	it("remembers the filters and sorting for the next visit", async () => {
		const { unmount } = await renderPage();
		fireEvent.change(screen.getByLabelText("Search:"), { target: { value: "event" } });
		fireEvent.click(screen.getByLabelText("Pending"));
		fireEvent.click(screen.getByText("Date"));
		fireEvent.click(screen.getByText("Date")); // newest first
		unmount();

		await renderPage();
		expect(screen.getByLabelText("Search:")).toHaveValue("event");
		expect(screen.getByLabelText("Pending")).toBeChecked();
		expect(screen.getByText("2 of 3 match the filters")).toBeInTheDocument();
		expect(screen.getAllByText(/^Event [ABC]$/).map((cell) => cell.textContent)).toEqual(["Event B", "Event A"]);
	});

	it("goes to the last page when the remembered one no longer exists", async () => {
		saveEventsView({ ...DEFAULT_EVENTS_VIEW, currentPage: 7 });
		await renderPage();
		expect(screen.getAllByText("Page 1 of 1").length).toBeGreaterThan(0);
	});

	it("starts with no filters when what's stored is unreadable", async () => {
		localStorage.setItem("CE-adminEventsView", JSON.stringify({ searchQuery: 5 }));
		await renderPage();
		expect(screen.getByText("3 total")).toBeInTheDocument();
	});
});
