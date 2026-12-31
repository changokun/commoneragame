/**
 * The rolling edit: from the events list through the edit pages and back.
 * adminFetch is replaced by a small fake API (vi.mock), so no login is needed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";

const api = vi.hoisted(() => ({
	events: [] as { _id: string; title: string; status: string; date: string; difficulty: number; feedbacks: object[]; submitter: null; sources?: string[] }[],
	patches: [] as { id: string; body: Record<string, unknown> }[],
	refuseDelete: null as string | null, // the API's reason for not deleting
	fail: null as string | null, // a field whose saves fail
}));

/** Stands in for the API's DELETE. */
const deleteDuplicateEvent = vi.hoisted(() => vi.fn());

vi.mock("../../../services/adminAuth", async (importOriginal) => ({
	...(await importOriginal<typeof import("../../../services/adminAuth")>()),
	deleteDuplicateEvent,
	adminFetch: vi.fn(async (url: string, init?: RequestInit) => {
		if (url.startsWith("/admin/events/")) return new Response(JSON.stringify({ events: api.events }));
		if (url === "/tags/all") return new Response("[]");
		const id = url.split("/")[2];
		const event = api.events.find((e) => e._id === id)!;
		if (init?.method === "PATCH") {
			const body = JSON.parse(String(init.body));
			api.patches.push({ id, body });
			if (api.fail && api.fail in body) return new Response("no", { status: 500 });
			Object.assign(event, body);
			return new Response(JSON.stringify(event));
		}
		return new Response(JSON.stringify({ event, feedbacks: event.feedbacks, submitter: null }));
	}),
}));

import { EditEventPage } from "./EditEventPage";
import { EventsPage } from "./EventsPage";
import { rollingSummary } from "./rollingEdit";

const event = (_id: string, status: string) => ({
	_id, status, title: `Event ${_id}`, date: "1900-01-01T00:00:00Z", difficulty: 3, feedbacks: [] as object[], submitter: null,
});

function open(path: string) {
	const router = createMemoryRouter(
		[{ path: "/admin/events", element: <EventsPage /> }, { path: "/admin/events/edit/:id", element: <EditEventPage /> }],
		{ initialEntries: [path] },
	);
	render(<RouterProvider router={router} />);
	return router;
}
/** The buttons are above and below the form; use the top one. */
const click = (name: string) => fireEvent.click(screen.getAllByRole("button", { name })[0]);
const showing = (title: string) => screen.findByDisplayValue(title);

/** Filter to pending events (A, B and D) and start. */
async function startRolling() {
	const router = open("/admin/events");
	fireEvent.click(await screen.findByLabelText("Pending"));
	click("Rolling edit (3 events)");
	await showing("Event A");
	return router;
}

beforeEach(() => {
	localStorage.clear();
	sessionStorage.clear();
	api.events = [event("A", "pending"), event("B", "pending"), event("C", "published"), event("D", "pending")];
	api.patches = [];
	api.fail = null;
	api.refuseDelete = null;
	deleteDuplicateEvent.mockReset().mockImplementation(async (id: string) => {
		if (api.refuseDelete) throw new Error(api.refuseDelete);
		api.events = api.events.filter((e) => e._id !== id);
	});
	vi.stubGlobal("scrollTo", vi.fn());
	vi.stubGlobal("alert", vi.fn());
	vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("rolling edit", () => {
	it("goes through the filtered events and ends with a summary on the list", async () => {
		await startRolling();
		expect(screen.getByText("Rolling edit: 1 of 3.")).toBeInTheDocument();
		click("Publish");
		await showing("Event B");
		click("Reject");
		await showing("Event D"); // C is published, so it isn't in the list
		click("Skip");
		expect(await screen.findByText("Rolling edit done: 1 published, 1 rejected, 1 skipped.")).toBeInTheDocument();
		expect(screen.getByLabelText("Pending")).toBeChecked();
		expect(api.patches).toEqual([{ id: "A", body: { status: "published" } }, { id: "B", body: { status: "rejected" } }]);
	});

	it("goes back with Previous, where the status can be changed again", async () => {
		await startRolling();
		expect(screen.getAllByRole("button", { name: "Previous" })[0]).toBeDisabled();
		click("Reject");
		await showing("Event B");
		click("Previous");
		await showing("Event A");
		expect(screen.getAllByRole("button", { name: "Rejected" })[0]).toBeDisabled();
		click("Publish");
		await showing("Event B");
		click("Stop and go back to Events");
		expect(await screen.findByText("Rolling edit stopped after 1 of 3: 1 published.")).toBeInTheDocument();
	});

	it("has shortcut keys, which do nothing in a field, with Cmd, or when held down", async () => {
		await startRolling();
		fireEvent.keyDown(screen.getByDisplayValue("Event A"), { key: "p" });
		fireEvent.keyDown(document.body, { key: "r", metaKey: true });
		fireEvent.keyDown(document.body, { key: "p", repeat: true });
		expect(api.patches).toEqual([]);
		fireEvent.keyDown(document.body, { key: "p" });
		fireEvent.keyDown(document.body, { key: "p" }); // a double press counts once
		await showing("Event B");
		fireEvent.keyDown(document.body, { key: "r" });
		await showing("Event D");
		expect(api.patches.map((p) => p.body.status)).toEqual(["published", "rejected"]);
	});

	it("saves a field edited just before, and stays if that fails", async () => {
		await startRolling();
		api.fail = "title";
		const title = screen.getByDisplayValue("Event A");
		fireEvent.change(title, { target: { value: "Better title" } });
		fireEvent.blur(title);
		click("Skip");
		await waitFor(() => expect(alert).toHaveBeenCalled());
		expect(screen.getByDisplayValue("Better title")).toBeInTheDocument();

		api.fail = null;
		fireEvent.blur(title);
		click("Publish");
		await showing("Event B");
		expect(api.events[0]).toMatchObject({ title: "Better title", status: "published" });
	});

	it("stays on the event when the status can't be saved", async () => {
		await startRolling();
		api.fail = "status";
		click("Publish");
		await waitFor(() => expect(alert).toHaveBeenCalled());
		expect(screen.getByDisplayValue("Event A")).toBeInTheDocument();
		await waitFor(() => expect(screen.getAllByRole("button", { name: "Publish" })[0]).toBeEnabled());
	});

	it("leaves the ordinary edit page as it was", async () => {
		open("/admin/events/edit/A");
		await showing("Event A");
		expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
		fireEvent.keyDown(document.body, { key: "p" });
		expect(api.patches).toEqual([]);
		click("Publish");
		expect((await screen.findAllByRole("button", { name: "Published" }))[0]).toBeDisabled();
		expect(screen.getByDisplayValue("Event A")).toBeInTheDocument();
	});

	it("words the summary", () => {
		expect(rollingSummary({ ids: ["A"], results: { A: "pending" } })).toBe("Rolling edit done: 1 set to pending.");
		expect(rollingSummary({ ids: ["A", "B"], results: {} })).toBe("Rolling edit stopped after 0 of 2.");
	});
});

describe("duplicates", () => {
	const twin = "6ac3bc1f2027bc4d52d5ad04";
	const flag = (fields = {}) => ({
		_id: "f1", type: "flag", reason: "duplicate", isResolved: false, createdAt: "2026-12-01T00:00:00Z", player: { username: "Ada" },
		text: `Possible duplicate of "Twin" (1900, id ${twin}).`, ...fields,
	});

	it("can be deleted after a confirmation, with a link to the other event", async () => {
		api.events[0].feedbacks = [flag()];
		open("/admin/events/edit/A");
		await showing("Event A");
		expect(screen.getByRole("link", { name: "open it in a new tab" })).toHaveAttribute("href", `/admin/events/edit/${twin}`);
		click("Delete this event…");
		expect(deleteDuplicateEvent).not.toHaveBeenCalled();
		fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
		expect(await screen.findByText("“Event A” was deleted.")).toBeInTheDocument();
		expect(deleteDuplicateEvent).toHaveBeenCalledWith("A");
	});

	it("shows why the API refused, and stays", async () => {
		api.events[0].feedbacks = [flag()];
		api.refuseDelete = "2 games have already used this event.";
		open("/admin/events/edit/A");
		await showing("Event A");
		click("Delete this event…");
		fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(api.refuseDelete);
		expect(screen.getByDisplayValue("Event A")).toBeInTheDocument();
	});

	it.each([
		["other flags", flag({ reason: "inaccurate" })],
		["resolved flags", flag({ isResolved: true })],
	])("has no delete button for %s", async (_label, feedback) => {
		api.events[0].feedbacks = [feedback];
		open("/admin/events/edit/A");
		await showing("Event A");
		expect(screen.queryByRole("button", { name: "Delete this event…" })).toBeNull();
	});

	it("goes on in a rolling edit, and Previous passes over it", async () => {
		api.events[1].feedbacks = [flag()];
		await startRolling();
		click("Skip");
		await showing("Event B");
		click("Delete this event…");
		const confirm = await screen.findByRole("button", { name: "Delete event" });
		fireEvent.keyDown(confirm, { key: "p" }); // the shortcut keys are off in the dialog
		fireEvent.click(confirm);
		await showing("Event D");
		expect(api.patches).toEqual([]);
		click("Previous");
		await showing("Event A");
	});
});

describe("sources", () => {
	const saved = () => api.patches.map((patch) => patch.body.sources);
	const field = (n: number) => screen.getByRole("textbox", { name: `Source ${n}` });

	beforeEach(async () => {
		api.events[0].sources = ["https://a.example/1", "A book"];
		open("/admin/events/edit/A");
		await showing("Event A");
	});

	it("saves a changed source, and nothing if it's the same", async () => {
		fireEvent.blur(field(1));
		fireEvent.change(field(1), { target: { value: " https://b.example/2 " } });
		fireEvent.blur(field(1));
		expect(await screen.findByText("Saved")).toBeInTheDocument();
		expect(saved()).toEqual([["https://b.example/2", "A book"]]);
	});

	it("removes one", async () => {
		fireEvent.click(screen.getByRole("button", { name: "Remove source 1" }));
		await waitFor(() => expect(saved()).toEqual([["A book"]]));
		expect(field(1)).toHaveValue("A book");
	});

	it("adds one, leaving out rows still empty", async () => {
		click("Add a source");
		click("Add a source");
		expect(field(4)).toHaveFocus();
		fireEvent.change(field(4), { target: { value: "https://c.example" } });
		fireEvent.blur(field(4));
		await waitFor(() => expect(saved()).toEqual([["https://a.example/1", "A book", "https://c.example"]]));
	});
});

describe("the date field", () => {
	const field = () => screen.getByRole("textbox", { name: "Date" });
	const type = (text: string) => {
		fireEvent.change(field(), { target: { value: text } });
		fireEvent.blur(field());
	};

	it("saves the whole date in one request, with a coarser precision if needed", async () => {
		Object.assign(api.events[0], { date: "1900-05-06T00:00:00.000Z", datePrecision: "day" });
		open("/admin/events/edit/A");
		await showing("Event A");
		expect(field()).toHaveValue("1900-05-06");
		fireEvent.blur(field());
		expect(api.patches).toEqual([]); // nothing changed
		type("-44");
		await waitFor(() => expect(api.patches).toEqual([{ id: "A", body: { date: null, dateBCE: -44, datePrecision: "year" } }]));
		expect(field()).toHaveValue("-44");
	});

	it("doesn't save another format, and keeps the event open until it's corrected", async () => {
		await startRolling();
		type("6/8/1945");
		expect(screen.getByRole("alert")).toHaveTextContent("Use YYYY, YYYY-MM or YYYY-MM-DD");
		expect(field()).toBeInvalid();
		click("Publish");
		expect(api.patches).toEqual([]);
		expect(field()).toHaveFocus();
		type("1945-08-06");
		click("Publish");
		await showing("Event B");
		expect(api.events[0]).toMatchObject({ date: "1945-08-06T00:00:00.000Z", dateBCE: null, status: "published" });
	});
});
