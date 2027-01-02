import { useEffect, useRef } from "react";
import type { Gap } from "../services/live";

/** Leave the timeline where it is for this long after the watcher scrolled it. */
const OWN_SCROLL_MS = 5000;

// How the timeline moves for somebody who watches. Slow, because they're reading
// while another person scrolls. All in pixels and seconds.
/** The usual top speed: about one card a second. */
const CRUISE = 220;
/** When it's far behind, it may go faster: this part of the distance per second. */
const CATCH_UP = 0.3;
/** How quickly it gets up to speed, or turns around. */
const ACCELERATION = 400;
/** Slowing down: the speed is never more than this many times the distance left. */
const BRAKE = 2;

/**
 * The speed for the next frame of a slow scroll. It follows a target that keeps
 * moving: a new target bends the movement instead of starting it again.
 *
 * @param distance - pixels still to go; negative is up
 * @param speed - the speed now, negative is up
 * @param seconds - since the last frame
 */
export function nextSpeed(distance: number, speed: number, seconds: number): number {
	const left = Math.abs(distance);
	const wanted = Math.sign(distance) * Math.min(Math.max(CRUISE, left * CATCH_UP), left * BRAKE);
	// Slowing down on the way there is already gradual (BRAKE), so don't limit it:
	// that would shoot past the target.
	if (wanted * speed > 0 && Math.abs(wanted) < Math.abs(speed)) return wanted;
	const step = ACCELERATION * seconds;
	return speed + Math.min(step, Math.max(-step, wanted - speed));
}

/**
 * React hook: scroll to the gap the current player is looking at, slowly, so the
 * others can follow along. Somebody who scrolls by themselves is reading, and is
 * left alone for a while.
 *
 * It doesn't use the browser's own smooth scrolling. That has no speed setting,
 * starts again with every new gap, and is pulled around by the scroll-snapping.
 *
 * @param gap - the gap they're looking at; nothing = don't follow anybody
 * @returns `container`, for the element that scrolls, and the event handlers it needs
 */
export function useFollowGap(gap: Gap | null | undefined) {
	const container = useRef<HTMLDivElement>(null);
	// Refs and not state: they change while scrolling, and nothing on the screen
	// depends on them, so React needn't render again.
	const lastOwnScroll = useRef(0);
	const frame = useRef<number | null>(null); // the next frame we asked for; null = standing still

	const stop = () => {
		if (frame.current !== null) cancelAnimationFrame(frame.current);
		frame.current = null;
		// Snapping is on again. The gap is in the middle, where it snaps to anyway.
		if (container.current) container.current.style.scrollSnapType = "";
	};

	const start = () => {
		let position = container.current?.scrollTop ?? 0;
		let speed = 0;
		let before: number | null = null;
		const move = (now: number) => {
			const timeline = container.current;
			// Looked up for every frame, because the other player moves on meanwhile.
			const target = timeline?.querySelector("[data-considered]");
			if (!timeline || !target) return stop();
			timeline.style.scrollSnapType = "none";
			// Something else scrolled it (a card was added, for example): go on from there.
			if (Math.abs(timeline.scrollTop - position) > 2) position = timeline.scrollTop;

			const [view, goal] = [timeline.getBoundingClientRect(), target.getBoundingClientRect()];
			// `position` has the fractions that scrollTop may have rounded off.
			const distance = goal.top + goal.height / 2 - view.top - view.height / 2 + timeline.scrollTop - position;
			// At most 50ms: after a pause (another tab) it shouldn't jump.
			const seconds = before === null ? 0 : Math.min(0.05, (now - before) / 1000);
			before = now;
			speed = nextSpeed(distance, speed, seconds);
			const wanted = position + speed * seconds;
			position = Math.min(timeline.scrollHeight - timeline.clientHeight, Math.max(0, wanted));
			timeline.scrollTop = position;
			if (Math.abs(distance) < 1 || position !== wanted) return stop(); // there, or at an end
			frame.current = requestAnimationFrame(move);
		};
		frame.current = requestAnimationFrame(move);
	};

	// useEffect: they look at another gap. If the timeline is moving already, it
	// finds the new gap by itself.
	useEffect(() => {
		if (!gap) {
			lastOwnScroll.current = 0; // switching "Follow their moves" on again shouldn't wait
			return stop();
		}
		if (frame.current !== null || Date.now() - lastOwnScroll.current < OWN_SCROLL_MS) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			container.current?.querySelector("[data-considered]")?.scrollIntoView?.({ block: "center" });
		} else {
			start();
		}
	}, [gap === null, gap?.earlierEventId, gap?.laterEventId]);

	// The returned function runs when the timeline goes away.
	useEffect(() => stop, []);

	// A "scroll" event also comes from our own scrolling, so listen to what only a
	// person does.
	const noteOwnScroll = () => {
		lastOwnScroll.current = Date.now();
		stop();
	};
	return { container, ownScrollProps: { onWheel: noteOwnScroll, onTouchMove: noteOwnScroll, onPointerDown: noteOwnScroll } };
}
