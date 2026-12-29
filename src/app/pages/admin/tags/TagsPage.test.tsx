/** Adding a tag from the admin tags list, against a small fake API. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router";
import { TagsPage } from "./TagsPage";

/** The bodies of the POST /tags calls. */
let created: unknown[];
/** When set, the API refuses the new tag with this reason. */
let refuse: string | null;

beforeEach(() => {
	created = [];
	refuse = null;
	localStorage.setItem("CE-Admin-Token", "T");
	vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
		const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
		if (init?.method !== "POST") return json([{ _id: "t1", name: "Europe" }]);
		created.push(JSON.parse(String(init.body)));
		return refuse ? json({ message: refuse }, 409) : json({ _id: "t2", name: "Science" }, 201);
	}));
});

/** Stands in for the edit page, to show which tag was opened. */
function EditStub() {
	return <p>Editing {useParams().id}</p>;
}

async function openForm() {
	render(
		<MemoryRouter initialEntries={["/admin/tags"]}>
			<Routes>
				<Route path="/admin/tags" element={<TagsPage />} />
				<Route path="/admin/tags/edit/:id" element={<EditStub />} />
			</Routes>
		</MemoryRouter>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Add tag" }));
}

describe("adding a tag", () => {
	it("creates it and opens its edit page", async () => {
		await openForm();
		expect(screen.getByRole("button", { name: "Add tag" })).toBeDisabled(); // no name yet
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Science " } });
		fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
		expect(await screen.findByText("Editing t2")).toBeInTheDocument();
		expect(created).toEqual([{ name: "Science" }]);
	});

	it("shows the API's reason and keeps the name when refused", async () => {
		refuse = 'The tag "Europe" already exists';
		await openForm();
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "europe" } });
		fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
		expect(await screen.findByText(refuse)).toBeInTheDocument();
		expect(screen.getByLabelText("Name")).toHaveValue("europe");
		expect(screen.getByRole("button", { name: "Add tag" })).toBeEnabled();
	});

	it("closes on Cancel", async () => {
		await openForm();
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
		expect(created).toEqual([]);
	});
});
