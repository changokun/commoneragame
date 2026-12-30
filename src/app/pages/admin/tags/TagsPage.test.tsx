/** The admin tags list against a small fake API: narrowing, sorting, and adding a tag. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useParams } from "react-router";
import { TagsPage } from "./TagsPage";

const tags = [
	{ _id: "geo", name: "Geographic", parent: null },
	{ _id: "topic", name: "Topic", parent: null },
	{ _id: "t1", name: "Europe", parent: "geo" },
	{ _id: "we", name: "Western Europe", parent: "t1" },
	{ _id: "fr", name: "France", parent: "we" },
	{ _id: "sci", name: "Science", parent: "topic" },
];

/** The bodies of the POST /tags calls. */
let created: unknown[];
/** When set, the API refuses the new tag with this reason. */
let refuse: string | null;

beforeEach(() => {
	created = [];
	refuse = null;
	localStorage.setItem("CE-Admin-Token", "T");
	window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom has none
	vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
		const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
		if (init?.method !== "POST") return json(tags);
		created.push(JSON.parse(String(init.body)));
		return refuse ? json({ message: refuse }, 409) : json({ _id: "t2", name: "Science" }, 201);
	}));
});

/** Stands in for the edit page, to show which tag was opened. */
function EditStub() {
	return <><p>Editing {useParams().id}</p><p>From {useLocation().state?.tagsSearch}</p></>;
}

function renderList(url = "/admin/tags") {
	render(
		<MemoryRouter initialEntries={[url]}>
			<Routes>
				<Route path="/admin/tags" element={<TagsPage />} />
				<Route path="/admin/tags/edit/:id" element={<EditStub />} />
			</Routes>
		</MemoryRouter>,
	);
}

/** The names in the list, top to bottom, without the links in the admin navigation. */
const names = () => screen.getAllByRole("link").filter((link) => !link.closest("nav")).map((link) => link.textContent);

async function openForm() {
	renderList();
	fireEvent.click(await screen.findByRole("button", { name: "Add tag" }));
}

describe("the list", () => {
	it("narrows to the tags under one tag, then to its direct children", async () => {
		renderList();
		fireEvent.click(await screen.findByRole("button", { name: "Show the 2 tags under Europe" }));
		await waitFor(() => expect(names()).toEqual(["France", "Western Europe"]));
		expect(screen.getByRole("status")).toHaveTextContent("2 tags under Europe");
		fireEvent.click(screen.getByRole("checkbox", { name: "Direct children only" }));
		await waitFor(() => expect(names()).toEqual(["Western Europe"]));
	});

	it("shows only topics", async () => {
		renderList();
		fireEvent.click(await screen.findByRole("button", { name: "Topic (1)" }));
		await waitFor(() => expect(names()).toEqual(["Science"]));
	});

	it("sorts by a count, highest first, then the other way", async () => {
		renderList();
		fireEvent.click(await screen.findByRole("button", { name: "All under it" }));
		await waitFor(() => expect(names()[0]).toBe("Geographic"));
		fireEvent.click(screen.getByRole("button", { name: "All under it" }));
		await waitFor(() => expect(names()[0]).toBe("France"));
	});

	it("reads its view from the address and hands it to the edit page", async () => {
		renderList("/admin/tags?q=fra&group=parent");
		expect(await screen.findByRole("rowheader", { name: /Geographic › Europe › Western Europe/ })).toBeInTheDocument();
		expect(names()).toEqual(["France"]);
		fireEvent.click(screen.getByRole("link", { name: "France" }));
		expect(await screen.findByText("From ?q=fra&group=parent")).toBeInTheDocument();
	});
});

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
