/**
 * The admin events list: ticking events and changing their status together,
 * the "Submitted by" column and its filter. adminFetch is replaced by a fake
 * (vi.mock), so no admin token or API is needed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const events = [
	{ _id: "a", title: "Event A", status: "pending", date: "1900-01-01T00:00:00Z", difficulty: 3, feedbacks: [], submitter: { _id: "p1", username: "Ada", contributorBlocked: false } },
	{ _id: "b", title: "Event B", status: "pending", date: "1901-01-01T00:00:00Z", difficulty: 3, feedbacks: [], submitter: null },
	{ _id: "c", title: "Event C", status: "published", date: "1902-01-01T00:00:00Z", difficulty: 3, feedbacks: [], submitter: { _id: "p2", username: "Grace", contributorBlocked: true } },
];

const requests: { url: string; body?: unknown }[] = [];

vi.mock("../../../services/adminAuth", async (importOriginal) => {
	const real = await importOriginal<typeof import("../../../services/adminAuth")>();
	const adminFetch = vi.fn(async (url: string, init?: RequestInit) => {
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		requests.push({ url, body });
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

beforeEach(() => {
	requests.length = 0;
});

async function renderPage() {
	render(<MemoryRouter><EventsPage /></MemoryRouter>);
	await screen.findByText("Event A");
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
});
