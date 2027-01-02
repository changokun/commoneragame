import { fireEvent, renderHook } from "@testing-library/react";
import type { Event } from "../types";
import { nearestGap, POINTER_REST_MS, useConsideredGap } from "./useConsideredGap";

const gaps = new Map([[0, 100], [1, 300], [3, 700]]); // gap 2 is ruled out

it("finds the gap nearest to the pointer, without touching it", () => {
	expect(nearestGap(gaps, 20, null)).toBe(0);
	expect(nearestGap(gaps, 260, 0)).toBe(1);
	expect(nearestGap(gaps, 900, 1)).toBe(3);
	expect(nearestGap(new Map(), 50, null)).toBeNull();
});

it("doesn't go back and forth when the pointer is halfway", () => {
	expect(nearestGap(gaps, 203, 0)).toBe(0);
	expect(nearestGap(gaps, 197, 1)).toBe(1);
	expect(nearestGap(gaps, 220, 0)).toBe(1);
	// The gap it was on isn't there any more
	expect(nearestGap(gaps, 203, 2)).toBe(1);
});

describe("with a mouse", () => {
	afterEach(() => {
		vi.useRealTimers();
		document.body.innerHTML = "";
	});

	/** A timeline of 400 by 800 pixels with gaps at heights 100, 400 and 700. jsdom has no layout, so the boxes are made up. */
	function setUp() {
		vi.useFakeTimers();
		const timeline = document.createElement("div");
		const box = (top: number, height: number) => () => ({ left: 0, right: 400, top, bottom: top + height, height }) as DOMRect;
		timeline.getBoundingClientRect = box(0, 800);
		[100, 400, 700].forEach((middle, index) => {
			const gap = document.createElement("button");
			gap.dataset.splicestartindex = String(index);
			gap.getBoundingClientRect = box(middle - 20, 40);
			timeline.append(gap);
		});
		document.body.append(timeline);
		const onConsider = vi.fn();
		const container = { current: timeline };
		const events = [{ _id: "a" }, { _id: "b" }] as Event[];
		renderHook(() => useConsideredGap(container, true, events, onConsider));
		return { onConsider, timeline, move: (clientX: number, clientY: number) => fireEvent(window, new MouseEvent("pointermove", { clientX, clientY })) };
	}

	it("tells the others about a gap once the pointer rests", () => {
		const { onConsider, move } = setUp();
		move(50, 690);
		vi.advanceTimersByTime(POINTER_REST_MS - 1);
		expect(onConsider).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(onConsider).toHaveBeenCalledExactlyOnceWith({ earlierEventId: "b", laterEventId: undefined });
	});

	it("stays at the last gap when the pointer crosses the timeline to a button elsewhere", () => {
		const { onConsider, timeline, move } = setUp();
		move(50, 690);
		vi.advanceTimersByTime(POINTER_REST_MS);
		for (let y = 690; y > -50; y -= 40) {
			move(50, y);
			fireEvent.scroll(timeline); // a trackpad that's still scrolling
			vi.advanceTimersByTime(50);
		}
		vi.advanceTimersByTime(5000);
		expect(onConsider).toHaveBeenCalledTimes(1);
	});
});
