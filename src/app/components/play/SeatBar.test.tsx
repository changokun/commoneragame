import { render, screen } from "@testing-library/react";
import { SeatBar } from "./SeatBar";
import type { Seat } from "../../game/race";

const sam = { name: "Sam" } as Seat;

it("guides you back to your own timeline on your turn", () => {
	render(<SeatBar seat={sam} isMine={false} onBack={() => {}} guideClass="guide-5" />);
	expect(screen.getByRole("button", { name: "Back to mine" })).toHaveClass("back-to-mine", "guide-5");
});

it("doesn't while you wait", () => {
	render(<SeatBar seat={sam} isMine={false} onBack={() => {}} />);
	expect(screen.getByRole("button", { name: "Back to mine" })).not.toHaveClass("back-to-mine");
});
