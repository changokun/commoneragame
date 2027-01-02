import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { Gap } from "../services/live";
import type { Event } from "../types";

/** Another gap has to be this much closer (pixels), so the others' screens don't go back and forth when the pointer is halfway. */
const CLEARLY_CLOSER = 12;

/**
 * Which gap is nearest to the pointer?
 * @param middles - the vertical middle of each gap that can be used, by its index
 * @param y - the pointer's height on the screen
 * @param current - the gap it was nearest to until now, if any
 */
export function nearestGap(middles: Map<number, number>, y: number, current: number | null): number | null {
	const distance = (index: number) => Math.abs(middles.get(index)! - y);
	let nearest: number | null = null;
	for (const index of middles.keys()) {
		if (nearest === null || distance(index) < distance(nearest)) nearest = index;
	}
	const stays = nearest !== null && current !== null && middles.has(current) && distance(current) < distance(nearest) + CLEARLY_CLOSER;
	return stays ? current : nearest;
}

/**
 * React hook: tell the others which gap this player is looking at, while they
 * have a card to place.
 *
 * With a mouse, that's the gap nearest to the pointer, which needn't be on it.
 * Without one, it's the gap in the middle of the screen, because the timeline
 * snaps to the middle. The keyboard's focus counts too: call the returned
 * function for that.
 *
 * @param container - the timeline, which scrolls
 * @param isActive - does this player have a card to place, with others watching?
 * @param events - the timeline; its gaps are looked up again when it changes
 * @param onConsider - sends the gap to the others
 * @returns report a gap by its index
 */
export function useConsideredGap(
	container: RefObject<HTMLElement | null>, isActive: boolean, events: Event[], onConsider?: (gap: Gap) => void,
) {
	// The gap the others know about. A ref, because nothing on this screen shows it.
	const reported = useRef<number | null>(null);

	// useCallback: the same function until the timeline changes, so the effect
	// below doesn't start again with every render.
	const report = useCallback((index: number) => {
		if (index === reported.current) return;
		reported.current = index;
		onConsider?.({ earlierEventId: events[index - 1]?._id, laterEventId: events[index]?._id });
	}, [events, onConsider]);

	useEffect(() => {
		reported.current = null; // a new card, or other gaps
		const timeline = container.current;
		if (!isActive || !onConsider || !timeline) return;
		const gaps = [...timeline.querySelectorAll<HTMLElement>("button[data-splicestartindex]:not([disabled])")];
		const indexOf = (gap: Element) => Number((gap as HTMLElement).dataset.splicestartindex);

		// The pointer's height, or null when it isn't over the timeline.
		let pointer: number | null = null;
		const reportNearest = () => {
			if (pointer === null) return;
			const middles = new Map(gaps.map((gap) => {
				const { top, height } = gap.getBoundingClientRect();
				return [indexOf(gap), top + height / 2];
			}));
			const index = nearestGap(middles, pointer, reported.current);
			if (index !== null) report(index);
		};
		// On the window and not on the timeline: the card in hand floats over it, and
		// the pointer may well be on that card.
		const onPointerMove = (event: PointerEvent) => {
			if (event.pointerType === "touch") return; // a finger scrolls: see below
			const { left, right, top, bottom } = timeline.getBoundingClientRect();
			const isInside = event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
			pointer = isInside ? event.clientY : null;
			reportNearest();
		};
		window.addEventListener("pointermove", onPointerMove);
		// The wheel moves the gaps under a pointer that stays where it is.
		timeline.addEventListener("scroll", reportNearest);

		// IntersectionObserver calls back when an element enters or leaves an
		// area. The margins shrink that area to a band across the middle.
		const observer = typeof IntersectionObserver === "undefined" ? undefined : new IntersectionObserver((entries) => {
			const entered = entries.find((entry) => entry.isIntersecting);
			if (entered && pointer === null) report(indexOf(entered.target));
		}, { root: timeline, rootMargin: "-45% 0px -45% 0px" });
		gaps.forEach((gap) => observer?.observe(gap));

		return () => {
			window.removeEventListener("pointermove", onPointerMove);
			timeline.removeEventListener("scroll", reportNearest);
			observer?.disconnect();
		};
	}, [container, isActive, events, onConsider, report]);

	return report;
}
