/**
 * Tests for the API keys section: listing, making a key (its secret shown
 * once), and revoking after confirming. fetch is a small fake API.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiKeysSection } from "./ApiKeysSection";

const oldKey = { _id: "k1", name: "Old laptop", prefix: "ce_AbCd", createdAt: "2026-12-01T10:00:00Z", lastUsedAt: null };
const madeKey = { _id: "k2", name: "Claude", prefix: "ce_Zz99", createdAt: "2026-12-15T10:00:00Z", lastUsedAt: null };
const SECRET = "ce_Zz99" + "x".repeat(39);

/** Every request the section made, as "METHOD /path". */
let calls: string[];

beforeEach(() => {
	calls = [];
	localStorage.setItem("CE-JWT", "T");
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init?: RequestInit) => {
			const method = init?.method ?? "GET";
			const path = new URL(url).pathname;
			calls.push(`${method} ${path}`);
			if (method === "POST") return new Response(JSON.stringify({ key: SECRET, apiKey: madeKey }), { status: 201 });
			if (method === "DELETE") return new Response(null, { status: 204 });
			return new Response(JSON.stringify({ keys: [oldKey] }), { status: 200 });
		}),
	);
});

describe("ApiKeysSection", () => {
	it("lists the account's keys without their secrets", async () => {
		render(<ApiKeysSection />);
		expect(await screen.findByText("Old laptop")).toBeInTheDocument();
		expect(screen.getByText(/ce_AbCd…/)).toBeInTheDocument();
		expect(screen.getByText(/Never used/)).toBeInTheDocument();
	});

	it("shows a new key's secret once, until Done", async () => {
		render(<ApiKeysSection />);
		await screen.findByText("Old laptop");
		fireEvent.change(screen.getByLabelText(/New key’s name/), { target: { value: "Claude" } });
		fireEvent.click(screen.getByRole("button", { name: "Make a key" }));

		const secret = await screen.findByLabelText("New API key");
		expect(secret).toHaveValue(SECRET);
		expect(screen.getByText(/won’t be able to see it again/)).toBeInTheDocument();
		expect(screen.getAllByRole("listitem")).toHaveLength(2);

		fireEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(screen.queryByLabelText("New API key")).not.toBeInTheDocument();
	});

	it("makes a key without a name, under a default one", async () => {
		render(<ApiKeysSection />);
		await screen.findByText("Old laptop");
		const button = screen.getByRole("button", { name: "Make a key" });
		expect(button).toBeEnabled();
		fireEvent.click(button);

		expect(await screen.findByLabelText("New API key")).toHaveValue(SECRET);
		const post = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "POST")!;
		expect(JSON.parse(String(post[1]!.body))).toEqual({ name: "AI assistant" });
	});

	it("revokes a key only after confirming", async () => {
		render(<ApiKeysSection />);
		await screen.findByText("Old laptop");
		fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

		const dialog = await screen.findByRole("alertdialog");
		fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
		expect(calls).not.toContain("DELETE /auth/keys/k1");

		fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
		fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Revoke" }));
		await waitFor(() => expect(screen.queryByText("Old laptop")).not.toBeInTheDocument());
		expect(calls).toContain("DELETE /auth/keys/k1");
	});

	it("hides a new key's secret when that key is revoked", async () => {
		render(<ApiKeysSection />);
		await screen.findByText("Old laptop");
		fireEvent.change(screen.getByLabelText(/New key’s name/), { target: { value: "Claude" } });
		fireEvent.click(screen.getByRole("button", { name: "Make a key" }));
		await screen.findByLabelText("New API key");

		// The new key is listed first.
		fireEvent.click(screen.getAllByRole("button", { name: "Revoke" })[0]);
		fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Revoke" }));
		await waitFor(() => expect(screen.queryByLabelText("New API key")).not.toBeInTheDocument());
		expect(calls).toContain("DELETE /auth/keys/k2");
	});
});
