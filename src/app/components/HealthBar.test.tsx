import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { HealthBar } from "./HealthBar";

/** data-alive of each slot, left to right, e.g. ["true", "true", "false"] */
const slots = () =>
	[...screen.getByTestId("health-bar").querySelectorAll("[data-alive]")].map((el) => el.getAttribute("data-alive"));

describe("HealthBar", () => {
	it("shows one slot per life, losing them from the right", () => {
		render(<HealthBar limit={3} lost={1} mode="permanent" />);
		expect(slots()).toEqual(["true", "true", "false"]);
	});

	it("tells screen readers the count and the permanent rule", () => {
		render(<HealthBar limit={3} lost={1} mode="permanent" />);
		expect(screen.getByRole("img")).toHaveAccessibleName("2 of 3 hearts left. Mistakes are permanent.");
	});

	it("tells screen readers how to win lives back in fixable mode", () => {
		render(<HealthBar limit={3} lost={2} mode="fixable" />);
		expect(screen.getByRole("img")).toHaveAccessibleName(
			"1 of 3 hearts left. Place a missed card correctly to win its hearts back.",
		);
	});

	it("never shows fewer than zero lives", () => {
		render(<HealthBar limit={1} lost={4} mode="fixable" />);
		expect(slots()).toEqual(["false"]);
		expect(screen.getByRole("img")).toHaveAccessibleName(
			"0 of 1 heart left. Place a missed card correctly to win its hearts back.",
		);
	});
});
