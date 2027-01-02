import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Where somebody was in a timeline: the card nearest to the middle, and how far
 * below the middle its top edge was. Not a number of pixels from the top,
 * because a timeline can look different next time: with or without the gaps
 * between the cards, or with new cards above this one.
 */
export interface KeptScroll {
	eventId: string;
	offset: number;
}

/** The kept positions, by timeline. The page holds it, because a Timeline is thrown away when another one takes its place. */
export type ScrollMemory = Map<string | number, KeptScroll>;

const middleOf = (element: Element) => {
	const { top, height } = element.getBoundingClientRect();
	return top + height / 2;
};

/** The card nearest to the middle of the timeline, or null without cards. */
function readScroll(timeline: HTMLElement): KeptScroll | null {
	const middle = middleOf(timeline);
	let nearest: HTMLElement | null = null;
	let distance = Infinity;
	for (const card of timeline.querySelectorAll<HTMLElement>("[data-event-id]")) {
		const fromMiddle = Math.abs(middleOf(card) - middle);
		if (fromMiddle < distance) [nearest, distance] = [card, fromMiddle];
	}
	return nearest && { eventId: nearest.dataset.eventId!, offset: nearest.getBoundingClientRect().top - middle };
}

/**
 * React hook: a timeline that comes back on the screen is where it was left.
 *
 * @param container - the element that scrolls
 * @param memory - the kept positions, from a ref in the page
 * @param timelineKey - which timeline this is
 * @param isShown - are the cards there (not still loading)?
 * @param hasGaps - are there gaps between the cards? They move everything, so a
 *   change puts the card in the middle back in the middle
 * @returns what to call when the container scrolls
 */
export function useKeptScroll(
	container: RefObject<HTMLElement | null>, memory: ScrollMemory | undefined, timelineKey: string | number, isShown: boolean, hasGaps: boolean,
) {
	// A ref and not state: nothing on the screen depends on it.
	const restoredTo = useRef<number | null>(null);

	// useLayoutEffect and not useEffect: it runs after React changed the page but
	// before the browser paints it, so nobody sees the timeline at its top first.
	useLayoutEffect(() => {
		const timeline = container.current;
		const kept = memory?.get(timelineKey);
		if (!isShown || !timeline || !kept) return;
		const card = [...timeline.querySelectorAll<HTMLElement>("[data-event-id]")].find((other) => other.dataset.eventId === kept.eventId);
		if (!card) return; // kept in an earlier game
		timeline.scrollTop += card.getBoundingClientRect().top - middleOf(timeline) - kept.offset;
		// Read it back: the browser stops at the ends of the timeline.
		restoredTo.current = timeline.scrollTop;
	}, [memory, timelineKey, isShown, hasGaps]);

	return () => {
		const timeline = container.current;
		if (!timeline || !memory) return;
		// Our own change above also causes a "scroll" event. Keeping that position
		// would lose the real one when the browser had to stop at an end.
		if (restoredTo.current !== null && Math.abs(timeline.scrollTop - restoredTo.current) < 2) return;
		restoredTo.current = null;
		const position = readScroll(timeline);
		if (position) memory.set(timelineKey, position);
	};
}
