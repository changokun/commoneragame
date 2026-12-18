/**
 * The "My events" pages against a small fake API: the list and its
 * filters, adding (with flagged issues shown afterwards), editing and
 * deleting.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };
const format = { tags: { continents: ["Europe"], places: [], topics: [] }, limits: { perUpload: 50, pendingPerContributor: 200 } };
const caesar = {
	id: "e1", status: "pending", title: "Caesar is assassinated", description: "Senators stab Caesar.",
	year: -44, month: 3, day: 15, datePrecision: "day", difficulty: 2, tags: ["Europe"],
	sources: ["https://example.org"], createdAt: "2026-12-15T10:00:00Z", updatedAt: "2026-12-15T10:00:00Z",
};
const published = { ...caesar, id: "e2", status: "published", title: "Printing reaches Venice", year: 1469 };

let calls: string[];
// What GET /auth/me says about the account (a test may block it).
let blockedOnServer: boolean;

beforeEach(() => {
	calls = [];
	blockedOnServer = false;
	localStorage.clear();
	localStorage.setItem("CE-JWT", "T");
	localStorage.setItem("CE-PlayerId", "p1");
	localStorage.setItem("CE-account", JSON.stringify(account));
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const method = init?.method ?? "GET";
		const path = new URL(url).pathname.replace(/^.*\/contribute/, "");
		calls.push(`${method} ${path}`);
		const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
		if (path.endsWith("/auth/me")) return json({ account: { ...account, contributorBlocked: blockedOnServer } });
		if (path === "/format") return json(format);
		if (method === "GET" && path === "/events") return json({ events: [caesar, published] });
		if (method === "GET" && path === "/events/e1") return json({ event: caesar });
		if (method === "POST") return json({ created: [{ index: 0, id: "e1", title: "x", issues: ["Possible duplicate of \"Caesar\"."] }], rejected: [] });
		if (method === "PATCH") return json({ event: { ...caesar, ...JSON.parse(String(init?.body)) }, issues: [] });
		if (method === "DELETE") return new Response(null, { status: 204 });
		return json({ message: "not found" }, 404);
	}));
});

/** A fresh copy of the pages (the services cache what they read). */
async function renderAt(url: string) {
	vi.resetModules();
	const { MyEventsPage } = await import("./MyEventsPage");
	const { AddEventPage } = await import("./AddEventPage");
	const { EditMyEventPage } = await import("./EditMyEventPage");
	render(
		<MemoryRouter initialEntries={[url]}>
			<Routes>
				<Route path="/my-events" element={<MyEventsPage />} />
				<Route path="/my-events/new" element={<AddEventPage />} />
				<Route path="/my-events/:id" element={<EditMyEventPage />} />
				<Route path="/sign-in" element={<p>Sign-in page</p>} />
			</Routes>
		</MemoryRouter>,
	);
}

describe("My events", () => {
	it("lists my events with their status in words, and filters them", async () => {
		await renderAt("/my-events");
		expect(await screen.findByText("Caesar is assassinated")).toBeInTheDocument();
		expect(screen.getByText("44 BCE")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "In the game (1)" }));
		expect(screen.queryByText("Caesar is assassinated")).not.toBeInTheDocument();
		expect(screen.getByText("Printing reaches Venice")).toBeInTheDocument();
	});

	it("notices a block an admin set after sign-in, and hides Add an event", async () => {
		blockedOnServer = true;
		await renderAt("/my-events");
		expect(await screen.findByText(/can no longer add or change events/)).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Add an event" })).not.toBeInTheDocument();
	});

	it("sends signed-out visitors to sign in", async () => {
		localStorage.removeItem("CE-account");
		await renderAt("/my-events");
		expect(screen.getByText("Sign-in page")).toBeInTheDocument();
	});

	it("adds an event and then shows what was flagged", async () => {
		await renderAt("/my-events/new");
		const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
		await screen.findByLabelText("Title");
		type("Title", "Caesar is assassinated");
		type("Description", "Roman senators stab Julius Caesar at a meeting of the Senate.");
		type("Year", "44");
		type("Tags", "Europe");
		type("Sources", "https://example.org");
		fireEvent.click(screen.getByRole("button", { name: "Submit for review" }));

		expect(await screen.findByText("Submitted for review.")).toBeInTheDocument();
		expect(screen.getByText("Possible duplicate of \"Caesar\".")).toBeInTheDocument();
		expect(calls).toContain("POST /events");
	});

	it("edits an event, keeping its month and day", async () => {
		await renderAt("/my-events/e1");
		expect(await screen.findByText(/An admin will look at it/)).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("Difficulty"), { target: { value: "4" } });
		fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
		expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
		const patch = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PATCH")!;
		expect(JSON.parse(String(patch[1]!.body))).toEqual(expect.objectContaining({ difficulty: 4, year: -44, month: 3, day: 15 }));
	});

	it("deletes a pending event after confirming", async () => {
		await renderAt("/my-events/e1");
		fireEvent.click(await screen.findByRole("button", { name: "Delete this event" }));
		fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
		// Back on the list (its filter buttons exist only there).
		expect(await screen.findByRole("button", { name: "All (2)" })).toBeInTheDocument();
		expect(calls).toContain("DELETE /events/e1");
	});
});
