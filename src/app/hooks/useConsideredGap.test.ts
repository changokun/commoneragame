import { nearestGap } from "./useConsideredGap";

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
