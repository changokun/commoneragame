/** The footer shows which commit the site was built from. */
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Footer } from "./Footer";

it("shows the commit's date and short hash as the version", () => {
	render(<MemoryRouter><Footer /></MemoryRouter>);
	expect(screen.getByText(/^v\d{4}\.\d{2}\.\d{2} · [0-9a-f]{7,}\+?$/)).toBeInTheDocument();
});
