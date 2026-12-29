/** The About page: who makes the game, and the way to add events. */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AboutPage } from "./AboutPage";

describe("AboutPage", () => {
	it("names the maker and invites visitors to add events", () => {
		render(<MemoryRouter><AboutPage /></MemoryRouter>);
		expect(screen.getByText(/made by Alex Brown/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Sign up and add an event" })).toHaveAttribute("href", "/my-events/new");
	});
});
