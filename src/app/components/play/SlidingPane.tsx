import { useLayoutEffect, useRef, type MutableRefObject, type ReactNode } from "react";

/** How long one timeline takes to make way for another. */
const SLIDE_MS = 250;

/** A picture of the timeline that just left the page. */
interface Leaving {
	copy: HTMLElement;
	place: number;
	/** How far it was scrolled: a copy starts at its top */
	scrollTop: number;
	/** How far its CSS animations were (the glow of a new card), so the copy carries on */
	times: (CSSNumberish | null)[];
}

/** Shared by the panes that take each other's place: the one that leaves puts its picture here. */
export type LeavingRef = MutableRefObject<Leaving | null>;

const scrollerOf = (pane: HTMLElement) => pane.querySelector<HTMLElement>(".timeline:not(.event-card)");
// Transitions (a button's colour) are left out: the copy doesn't have those.
const animationsOf = (pane: HTMLElement) => pane.getAnimations({ subtree: true }).filter((animation) => "animationName" in animation);
/** jsdom can't animate, and some people don't want it to move. */
const canSlide = (pane: HTMLElement) => typeof pane.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Take the picture, while the timeline is still on the page. */
function takePicture(pane: HTMLElement, place: number): Leaving {
	const copy = pane.cloneNode(true) as HTMLElement;
	copy.setAttribute("inert", ""); // nothing in it can be clicked or focused
	copy.setAttribute("aria-hidden", "true");
	copy.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
	return {
		copy, place, scrollTop: scrollerOf(pane)?.scrollTop ?? 0,
		times: animationsOf(pane).map((animation) => animation.currentTime),
	};
}

/** Put the picture over the new timeline, and move both sideways. */
function slide(pane: HTMLElement, { copy, place: from, scrollTop, times }: Leaving, to: number) {
	const stage = pane.parentElement!;
	stage.querySelectorAll(":scope > [inert]").forEach((older) => older.remove()); // switched again meanwhile
	copy.style.cssText = "position: absolute; inset: 0;";
	stage.append(copy);

	const scroller = scrollerOf(copy);
	if (scroller) {
		scroller.style.scrollSnapType = "none";
		scroller.scrollTop = scrollTop;
	}
	animationsOf(copy).forEach((animation, index) => { animation.currentTime = times[index] ?? null; });

	// A tab further to the right comes in from the right.
	const side = to > from ? 1 : -1;
	const timing = { duration: SLIDE_MS, easing: "ease-in-out" };
	pane.animate([{ transform: `translateX(${side * 100}%)` }, { transform: "none" }], timing);
	const leaves = copy.animate([{ transform: "none" }, { transform: `translateX(${side * -100}%)` }], { ...timing, fill: "forwards" });
	leaves.onfinish = () => copy.remove();
}

interface SlidingPaneProps {
	/** Its place among the tabs, which decides the side it comes from. Give the pane a `key` that changes with it */
	place: number;
	leaving: LeavingRef;
	className: string;
	children: ReactNode;
}

/**
 * SlidingPane: what's in it slides in sideways when it takes another pane's place.
 *
 * React removes the old pane as soon as the new one is there, so what slides out
 * is a copy of its HTML. The alternative, keeping the old timeline alive for a
 * moment, would leave two of them listening to the mouse and the other players.
 */
export function SlidingPane({ place, leaving, className, children }: SlidingPaneProps) {
	const ref = useRef<HTMLDivElement>(null);

	// useLayoutEffect: runs before the browser paints, so the new timeline is never
	// seen in its final place first. The effects of what's inside run before this
	// one, so it's already scrolled to where it was left (useKeptScroll).
	// The returned function runs when this pane goes away, just before React takes
	// its HTML off the page: the last moment to copy it.
	useLayoutEffect(() => {
		const pane = ref.current!;
		const old = leaving.current;
		leaving.current = null;
		if (old && old.place !== place && canSlide(pane)) slide(pane, old, place);
		return () => {
			if (canSlide(pane)) leaving.current = takePicture(pane, place);
		};
	}, [place, leaving]);

	return <div ref={ref} className={className}>{children}</div>;
}
