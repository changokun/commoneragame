/** The event form: tags, and showing every reason the API gives. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { EventForm } from "./EventForm";
import { EMPTY_VALUES } from "./eventFormValues";
import { ContributionError } from "../../services/contribute";

const format = {
	tags: { continents: ["Europe", "Asia"], places: ["Italy"], topics: ["Politics"] },
	limits: { perUpload: 50, pendingPerContributor: 200 },
};

function renderForm(onSubmit = vi.fn(async () => {})) {
	render(<EventForm initialValues={EMPTY_VALUES} format={format} submitLabel="Submit" onSubmit={onSubmit} />);
	return onSubmit;
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("EventForm", () => {
	it("adds existing tags with Enter (any case), refuses unknown ones, and removes them", () => {
		renderForm();
		type("Tags", "italy");
		fireEvent.keyDown(screen.getByLabelText("Tags"), { key: "Enter" });
		expect(screen.getByRole("button", { name: "Remove Italy" })).toBeInTheDocument();

		type("Tags", "Atlantis");
		fireEvent.keyDown(screen.getByLabelText("Tags"), { key: "Enter" });
		expect(screen.getByRole("status")).toHaveTextContent("There's no tag called “Atlantis”");

		fireEvent.click(screen.getByRole("button", { name: "Remove Italy" }));
		expect(screen.queryByRole("button", { name: "Remove Italy" })).not.toBeInTheDocument();
	});

	it("adds a tag picked from the suggestions straight away", () => {
		renderForm();
		type("Tags", "Politics");
		expect(screen.getByRole("button", { name: "Remove Politics" })).toBeInTheDocument();
		expect(screen.getByLabelText("Tags")).toHaveValue("");
	});

	it("sends the event in the API's format", async () => {
		const onSubmit = renderForm();
		type("Title", "Caesar is assassinated");
		type("Description", "Roman senators stab Julius Caesar at a meeting of the Senate.");
		type("Year", "44");
		fireEvent.change(screen.getByLabelText("Era"), { target: { value: "BCE" } });
		type("Tags", "Europe");
		type("Sources", "https://en.wikipedia.org/wiki/Julius_Caesar");
		fireEvent.click(screen.getByRole("button", { name: "Submit" }));
		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
		expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ year: -44, tags: ["Europe"], difficulty: 3, datePrecision: "year" }));
	});

	it("lists every reason the API gave for refusing", async () => {
		renderForm(vi.fn(async () => {
			throw new ContributionError("x", 400, ["title must be 3 to 200 characters.", "sources must list 1 to 10 URLs."]);
		}));
		fireEvent.submit(screen.getByRole("button", { name: "Submit" }).closest("form")!);
		expect(await screen.findByText("sources must list 1 to 10 URLs.")).toBeInTheDocument();
		expect(screen.getByText("title must be 3 to 200 characters.")).toBeInTheDocument();
	});
});
