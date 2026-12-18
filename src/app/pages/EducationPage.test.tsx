/** The education page, reached from the footer. */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { Footer } from "../components/Footer";
import { EducationPage } from "./EducationPage";

describe("EducationPage", () => {
	it("opens from the footer and labels what isn't ready", async () => {
		const router = createMemoryRouter([{ path: "/", element: <Footer /> }, { path: "/education", element: <EducationPage /> }]);
		render(<RouterProvider router={router} />);
		fireEvent.click(screen.getByRole("link", { name: "Education" }));

		const card = (await screen.findByRole("heading", { name: "Share a link with your students" })).closest("li")!;
		expect(within(card).getByText("Coming soon")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
	});
});
