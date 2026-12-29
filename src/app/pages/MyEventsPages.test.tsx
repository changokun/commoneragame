/**
 * The "My events" pages against a small fake API: the list and its
 * filters, adding (with flagged issues shown afterwards), and the read-only page of
 * one event.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
		return json({ message: "not found" }, 404);
	}));
});

/** A fresh copy of the pages (the services cache what they read). */
async function renderAt(url: string) {
	vi.resetModules();
	const { MyEventsPage } = await import("./MyEventsPage");
	const { AddEventPage } = await import("./AddEventPage");
	const { MyEventPage } = await import("./MyEventPage");
	render(
		<MemoryRouter initialEntries={[url]}>
			<Routes>
				<Route path="/my-events" element={<MyEventsPage />} />
				<Route path="/my-events/new" element={<AddEventPage />} />
				<Route path="/my-events/:id" element={<MyEventPage />} />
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
		expect(await screen.findByText(/can no longer add events/)).toBeInTheDocument();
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

	it("shows everything about an event, with nothing to change it", async () => {
		await renderAt("/my-events/e1");
		expect(await screen.findByRole("heading", { name: "Caesar is assassinated" })).toBeInTheDocument();
		for (const text of ["Waiting for review", "Senators stab Caesar.", "March 15, 44 BCE", "To the day", "Elementary", "Europe"]) {
			expect(screen.getByText(text)).toBeInTheDocument();
		}
		expect(screen.getByRole("link", { name: "https://example.org" })).toHaveAttribute("href", "https://example.org");
		for (const role of ["button", "textbox", "combobox", "spinbutton"]) {
			expect(screen.queryByRole(role)).not.toBeInTheDocument();
		}
		expect(screen.queryByText("Submitted for review.")).not.toBeInTheDocument();
	});

	it("says so when the event isn't theirs", async () => {
		await renderAt("/my-events/other");
		expect(await screen.findByText(/isn’t among the ones you added/)).toBeInTheDocument();
	});
});
