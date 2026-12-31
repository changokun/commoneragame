/** The admin navigation: its links, the current page, and the new-tab link. */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminNav } from "./AdminNav";

describe("AdminNav", () => {
	it("links to every admin page and marks only the current one", () => {
		render(<MemoryRouter initialEntries={["/admin/events"]}><AdminNav /></MemoryRouter>);
		for (const [name, path] of [["Admin", "/admin"], ["Tags", "/admin/tags"], ["Events", "/admin/events"], ["Presets", "/admin/presets"], ["Usage stats", "/admin/stats"]]) {
			expect(screen.getByRole("link", { name })).toHaveAttribute("href", path);
		}
		expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Events");
	});

	it("marks the section while editing something in it", () => {
		render(<MemoryRouter initialEntries={["/admin/events/edit/e1"]}><AdminNav /></MemoryRouter>);
		expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Events");
	});

	it("opens the main page in a new tab", () => {
		render(<MemoryRouter><AdminNav /></MemoryRouter>);
		const link = screen.getByRole("link", { name: "Main page (opens in a new tab)" });
		expect(link).toHaveAttribute("href", "/");
		expect(link).toHaveAttribute("target", "_blank");
	});
});
