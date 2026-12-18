/**
 * The admin preset pages against a small fake API: the list and its order,
 * adding, editing, the reasons for a refusal, and deleting.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { PresetsPage } from "./PresetsPage";
import { EditPresetPage } from "./EditPresetPage";

const europe = { _id: "p1", name: "European History", beginningFrom: "4000 BCE", upThrough: "", difficultyMin: 2, difficultyMax: 3, filterTags: ["t1"], tagNames: ["Europe"], isDefault: true, hidden: false };
const early = { _id: "p2", name: "Pre-History", beginningFrom: "", upThrough: "4000 BCE", difficultyMin: 1, difficultyMax: 1, filterTags: [], tagNames: [], isDefault: false, hidden: true };
const tags = [{ _id: "t1", name: "Europe" }, { _id: "t2", name: "War" }];

/** Every change sent, as [method, path, body]. */
let changes: [string, string, unknown][];
let refuse: string[] | null;

beforeEach(() => {
	changes = [];
	refuse = null;
	localStorage.setItem("CE-Admin-Token", "T");
	window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
	vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
		const method = init?.method ?? "GET";
		const path = new URL(url).pathname;
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
		if (path.endsWith("/stack")) return json({ count: body.filterTags.length ? 142 : 4 });
		if (path.endsWith("/tags/all")) return json(tags);
		if (method === "GET") return json({ presets: [europe, early] });
		changes.push([method, path.replace(/^.*\/admin/, "/admin"), body]);
		if (refuse) return json({ message: refuse[0], errors: refuse }, 400);
		if (method === "DELETE") return new Response(null, { status: 204 });
		if (path.endsWith("/order")) return json({ presets: body.ids.map((id: string) => [europe, early].find((p) => p._id === id)) });
		return json({ preset: { ...europe, ...body } });
	}));
});

function renderAt(url: string) {
	render(
		<MemoryRouter initialEntries={[url]}>
			<Routes>
				<Route path="/admin/presets" element={<PresetsPage />} />
				<Route path="/admin/presets/new" element={<EditPresetPage />} />
				<Route path="/admin/presets/edit/:id" element={<EditPresetPage />} />
			</Routes>
		</MemoryRouter>,
	);
}

describe("preset list", () => {
	it("shows each preset's range, topics and number of events", async () => {
		renderAt("/admin/presets");
		expect(await screen.findByText("4000 BCE to today · Elementary to Secondary · Europe")).toBeInTheDocument();
		expect(screen.getByText("The beginning of time to 4000 BCE · Easy · All topics")).toBeInTheDocument();
		expect(screen.getByText("Default")).toBeInTheDocument();
		expect(screen.getByText("Hidden")).toBeInTheDocument();
		expect(await screen.findByText("142 events")).toBeInTheDocument();
		expect(await screen.findByText(/Too few events to play/)).toBeInTheDocument();
	});

	it("saves a new order", async () => {
		renderAt("/admin/presets");
		fireEvent.click(await screen.findByRole("button", { name: "Move Pre-History up" }));
		expect(await screen.findByText("Pre-History is now number 1 of 2.")).toBeInTheDocument();
		expect(changes).toEqual([["POST", "/admin/presets/order", { ids: ["p2", "p1"] }]]);
		expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Pre-History");
	});
});

describe("preset editor", () => {
	it("adds a preset and goes back to the list", async () => {
		renderAt("/admin/presets/new");
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Deep time" } });
		// The decimal point stays; anything else that isn't a digit goes.
		fireEvent.change(screen.getByLabelText("Beginning from"), { target: { value: "x4.5" } });
		await waitFor(() => expect(document.querySelectorAll("#preset-topic-options option")).toHaveLength(2));
		fireEvent.change(screen.getByLabelText("Topics and places"), { target: { value: "War" } });
		expect(screen.getByRole("button", { name: "Remove War" })).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Add preset" }));

		expect(await screen.findByRole("heading", { name: "Presets" })).toBeInTheDocument();
		expect(changes).toEqual([["POST", "/admin/presets", {
			name: "Deep time", beginningFrom: "4.5 BCE", upThrough: "", difficultyMin: 2, difficultyMax: 3, filterTags: ["t2"], mistakeMode: null, isDefault: false, hidden: false,
		}]]);
	});

	it("fills in a stored preset, and protects the default", async () => {
		renderAt("/admin/presets/edit/p1");
		expect(await screen.findByDisplayValue("European History")).toBeInTheDocument();
		expect(screen.getByLabelText("Beginning from")).toHaveValue("4000");
		expect(screen.getByLabelText("Up through")).toHaveValue("");
		expect(screen.getByRole("switch", { name: "Default" })).toBeDisabled();
		expect(screen.getByRole("switch", { name: "Hidden" })).toBeDisabled();
		expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
	});

	it("counts and saves with the preset's own difficulty", async () => {
		renderAt("/admin/presets/edit/p2");
		expect(await screen.findByRole("combobox", { name: "Lowest difficulty" })).toHaveTextContent("Easy");
		expect(await screen.findByText("4 events")).toBeInTheDocument();
		const counted = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith("/stack"))!;
		expect(JSON.parse(String(counted[1]!.body))).toMatchObject({ difficultyMin: 1, difficultyMax: 1 });
		fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
		await screen.findByRole("heading", { name: "Presets" });
		expect(changes[0][2]).toMatchObject({ difficultyMin: 1, difficultyMax: 1 });
	});

	it("lists every reason a change is refused, and keeps the form", async () => {
		refuse = ["There is already a preset called “X”.", "The start date must be before the end date."];
		renderAt("/admin/presets/edit/p2");
		fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
		for (const reason of refuse) expect(await screen.findByText(reason)).toBeInTheDocument();
		expect(screen.getByDisplayValue("Pre-History")).toBeInTheDocument();
	});

	it("deletes only after confirming", async () => {
		renderAt("/admin/presets/edit/p2");
		fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
		expect(changes).toEqual([]);
		const dialog = await screen.findByRole("alertdialog");
		fireEvent.click([...dialog.querySelectorAll("button")].find((b) => b.textContent === "Delete")!);
		expect(await screen.findByRole("heading", { name: "Presets" })).toBeInTheDocument();
		expect(changes).toEqual([["DELETE", "/admin/presets/p2", undefined]]);
	});
});
