/** The homepage mini-game: "Which came first?" */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MiniGame } from "./MiniGame";
import { maskYear } from "../utils";
import type { EventPair } from "../content/miniGamePairs";

const event = (_id: string, title: string, year: object, status = "published") => ({
	_id, title, status, description: `About ${title}`, sources: ["A book"], ...year,
});
const EVENTS = [
	event("moon", "Moon Landing", { date: "1969-07-20T00:00:00.000Z" }),
	// The year inside a BCE event's `date` is meaningless and must be ignored.
	event("caesar", "Caesar Is Killed", { date: "2000-03-15T00:00:00.000Z", dateBCE: -44 }),
	event("euro", "Euro Is Introduced", { date: "1999-01-01T00:00:00.000Z" }),
	event("wall", "Berlin Wall Falls", { date: "1989-11-09T00:00:00.000Z" }),
	event("draft", "Unpublished Event", { date: "1900-01-01T00:00:00.000Z" }, "pending"),
];

const onPlay = vi.fn();
const start = (pairs: EventPair[]) => render(<MiniGame pairs={pairs} onPlay={onPlay} isStarting={false} />);
const titles = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const pick = async (title: string) => fireEvent.click(await screen.findByRole("button", { name: title }));

beforeEach(() => {
	onPlay.mockClear();
	vi.stubGlobal("fetch", vi.fn(async (url: string) => {
		const ids = new URL(url).searchParams.get("ids")!.split(",");
		return new Response(JSON.stringify({ events: EVENTS.filter((e) => ids.includes(e._id)) }));
	}));
});

describe("MiniGame", () => {
	it("hides the years, and anything that could give them away, until a pick", async () => {
		const { container } = start([["moon", "caesar"]]);
		await screen.findByRole("button", { name: "Moon Landing" });
		expect(container).not.toHaveTextContent(/1969|44 BCE|A book/);
		expect(container).toHaveTextContent("19??");
		expect(container).toHaveTextContent("?? BCE");
		// The two cards are the only buttons.
		expect(screen.getAllByRole("button")).toHaveLength(2);
	});

	it("says Right for the earlier event, and stacks the cards oldest first", async () => {
		const { container } = start([["moon", "caesar"]]);
		await pick("Caesar Is Killed");
		expect(screen.getByRole("status")).toHaveTextContent("Right! You have what it takes to play this game!");
		expect(titles()[0]).toContain("44 BCE: Caesar Is Killed");
		expect(titles()[1]).toContain("1969: Moon Landing");
		expect(container.querySelectorAll(".card-glow")).toHaveLength(1);
		fireEvent.click(screen.getByRole("button", { name: "Play now" }));
		expect(onPlay).toHaveBeenCalledOnce();
	});

	it("takes the message away after 10 seconds, and leaves the buttons", async () => {
		start([["moon", "caesar"]]);
		await screen.findByRole("button", { name: "Moon Landing" });
		vi.useFakeTimers();
		try {
			fireEvent.click(screen.getByRole("button", { name: "Moon Landing" }));
			const layer = screen.getByRole("status").firstElementChild;
			act(() => { vi.advanceTimersByTime(10_000); });
			expect(layer).not.toHaveClass("invisible"); // still within its 10 seconds after the cards land
			act(() => { vi.advanceTimersByTime(1_000); });
			expect(layer).toHaveClass("invisible");
			expect(screen.getByRole("button", { name: "Play now" })).toBeInTheDocument();
		} finally {
			vi.useRealTimers();
		}
	});

	it("says Almost for the later one, without a glow", async () => {
		const { container } = start([["moon", "caesar"]]);
		await pick("Moon Landing");
		expect(screen.getByText("Almost! You get the idea!")).toBeInTheDocument();
		expect(titles()[0]).toContain("Caesar");
		expect(container.querySelector(".card-glow, .card-glow-incorrect")).toBeNull();
	});

	it("deals the next pair on Try Again, and starts over after the last one", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0.99); // keeps every list in its own order
		start([["moon", "caesar"], ["euro", "wall"]]);
		const tryAgain = () => fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
		await pick("Moon Landing");
		tryAgain();
		await pick("Euro Is Introduced");
		tryAgain();
		await pick("Caesar Is Killed"); // the first pair again
		expect(screen.getByText(/^Right!/)).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull();
		vi.restoreAllMocks();
	});

	it("deals the same pair again when it's the only one, and changes the headline with each step", async () => {
		start([["moon", "caesar"]]);
		expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Which came first?");
		await pick("Moon Landing");
		expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("A Short Timeline");
		fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
		expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Which came first?");
		await pick("Caesar Is Killed");
		expect(screen.getByText(/^Right!/)).toBeInTheDocument();
	});

	it("shows the two cards in random order", async () => {
		const orders = new Set<string>();
		for (const random of [0, 0.99]) {
			vi.spyOn(Math, "random").mockReturnValue(random);
			const { unmount } = start([["moon", "caesar"]]);
			await screen.findByRole("button", { name: "Moon Landing" });
			orders.add(titles().join());
			unmount();
			vi.restoreAllMocks();
		}
		expect(orders.size).toBe(2);
	});

	it("skips a pair with an unpublished event", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0.99);
		start([["moon", "draft"], ["euro", "wall"]]);
		expect(await screen.findByRole("button", { name: "Berlin Wall Falls" })).toBeInTheDocument();
		vi.restoreAllMocks();
	});

	it("shows nothing when no pair can be loaded", async () => {
		const { container } = start([["moon", "draft"]]);
		await waitFor(() => expect(container).toBeEmptyDOMElement());
	});
});

describe("maskYear", () => {
	it.each([["1986", "19??"], ["490 BCE", "4?? BCE"], ["44 BCE", "?? BCE"], ["5 CE", "? CE"]])("%s -> %s", (year, masked) => {
		expect(maskYear(year)).toBe(masked);
	});
});
