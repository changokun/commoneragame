import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { getApiUrl } from "../config";
import { chronologicalSortKey } from "../game/placement";
import { formatEventDateForDisplay, maskYear } from "../utils";
import type { EventPair } from "../content/miniGamePairs";
import type { Event } from "../types";

interface MiniGameProps {
	/** The pairs to choose from (content/miniGamePairs.ts) */
	pairs: EventPair[];
	/** Starts a real game, from the button shown after a pick */
	onPlay: () => void;
	/** True while that game is being created */
	isStarting: boolean;
}

/**
 * Milliseconds the cards take to move into the timeline. The message's fade-in
 * waits for this long (its delay-600 class), so change both together.
 */
const MOVE_MS = 600;

/** Milliseconds the result message stays on top of the cards. */
const MESSAGE_MS = 10_000;

/** A copy of the list in random order (Fisher-Yates shuffle). */
function shuffled<T>(items: T[]): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

/** Load a pair's events. Null when either is missing or not published. */
async function loadPair(pair: EventPair): Promise<Event[] | null> {
	const response = await fetch(`${getApiUrl()}/events?ids=${pair.join(",")}`);
	if (!response.ok) return null;
	const { events } = (await response.json()) as { events?: Event[] };
	const published = (events ?? []).filter((event) => event.status === "published");
	return published.length === 2 ? published : null;
}

interface MiniGameCardProps {
	event: Event;
	/** Called when the player picks this card. Without it, the card is revealed: full year, not clickable. */
	onPick?: () => void;
	/** Gold glow, for a right pick */
	isGlowing?: boolean;
}

/**
 * One event card, in the look of the game's cards but without their controls.
 * Separate from EventCard on purpose: that one serves the real game, and its
 * toggle, sources and feedback icons would only get in the way here.
 */
function MiniGameCard({ event, onPick, isGlowing = false }: MiniGameCardProps) {
	const year = formatEventDateForDisplay(event);
	const shownYear = onPick ? maskYear(year) : year;
	// h-full: two cards side by side get the same height. focus-within gives
	// keyboard players the same look as hovering.
	const pickable = "cursor-pointer transition hover:border-primary hover:shadow-2xl hover:-translate-y-1 focus-within:border-primary focus-within:shadow-2xl motion-reduce:transform-none";
	return (
		<Card className={`relative block h-full p-4 shadow-lg ${onPick ? pickable : ""} ${isGlowing ? "card-glow" : ""}`}>
			<h3 className="font-semibold">
				{/* aria-hidden with a spoken version beside it: without the colon,
				    the year would be read straight into the title. "year" is the
				    class the gold glow recolours. */}
				<span aria-hidden="true" className="year my-2 me-4 rounded-md bg-year-chip px-2 text-year-chip-foreground uppercase lg:px-3 lg:py-1">{shownYear}</span>
				<span className="sr-only">{shownYear}: </span>
				{onPick ? (
					// A real button, so keyboards can pick the card. Its ::after
					// covers the whole card, which makes all of it clickable.
					<button type="button" onClick={onPick} className="cursor-pointer text-left [font:inherit] after:absolute after:inset-0 after:rounded-xl">
						{event.title}
					</button>
				) : event.title}
			</h3>
			{/* Two cards side by side are too narrow for this on a phone */}
			<p className={`mt-2 text-sm ${onPick ? "hidden sm:block" : ""}`}>{event.description}</p>
		</Card>
	);
}

/**
 * MiniGame: the whole game in one click, for the homepage. Two event cards
 * sit side by side with their years half hidden ("19??"), and the player picks the one that
 * came first. The years then appear, the cards move into a small timeline,
 * older on top, and a message floats over them for a few seconds.
 *
 * If no pair can be loaded, it shows nothing: the homepage works without it.
 */
export function MiniGame({ pairs, onPlay, isStarting }: MiniGameProps) {
	// useState with a function: shuffle once, on the first render only.
	const [queue] = useState(() => shuffled(pairs));
	// Counts up with every pair dealt. The pair on the table is
	// queue[turn % queue.length], so after the last pair comes the first again.
	const [turn, setTurn] = useState(0);
	// How many pairs in a row couldn't be loaded. Once it's all of them, give up.
	const [failures, setFailures] = useState(0);
	const nothingToPlay = failures >= queue.length;
	// The pair's events in the order shown. null = still loading.
	const [cards, setCards] = useState<Event[] | null>(null);
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [messageGone, setMessageGone] = useState(false);

	// useRef: a handle to the question, to move keyboard focus to it.
	const questionRef = useRef<HTMLHeadingElement>(null);
	// The element around the cards, and where each card was when the player
	// picked one, by event id. Refs, because changing them needs no re-render.
	const tableRef = useRef<HTMLDivElement>(null);
	const oldPlaces = useRef(new Map<string, DOMRect>());

	// useEffect: load the pair whenever the turn changes. A pair that can't be
	// loaded is skipped by going to the next turn. `active` drops an answer
	// that arrives after the component has gone or moved on.
	useEffect(() => {
		if (nothingToPlay) return;
		let active = true;
		loadPair(queue[turn % queue.length])
			.catch(() => null)
			.then((events) => {
				if (!active) return;
				if (events) {
					setCards(shuffled(events));
					setFailures(0);
				} else {
					setFailures((count) => count + 1);
					setTurn(turn + 1);
				}
			});
		return () => { active = false; };
	}, [queue, turn, nothingToPlay]);

	// useLayoutEffect: runs after React has put the cards in their new places
	// but before the browser paints, so the player never sees them jump. Each
	// card starts from its old place and width and moves to the new one (a
	// "FLIP" animation, using the browser's own element.animate). The height is
	// held at its final value, so the page below doesn't wobble as text rewraps.
	// Players who ask their system for less motion get no movement.
	useLayoutEffect(() => {
		if (!pickedId || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
		for (const slot of tableRef.current?.querySelectorAll<HTMLElement>("[data-event-id]") ?? []) {
			const from = oldPlaces.current.get(slot.dataset.eventId!);
			if (!from) continue;
			const to = slot.getBoundingClientRect();
			const height = `${to.height}px`;
			// ?. because the tests' fake browser (jsdom) has no animate()
			slot.animate?.(
				[
					{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, width: `${from.width}px`, height },
					{ transform: "none", width: `${to.width}px`, height },
				],
				{ duration: MOVE_MS, easing: "ease-in-out" },
			);
		}
	}, [pickedId]);

	// useEffect: once the message has had its time on screen, hide it. The
	// cleanup cancels the timer if the player moves on to another pair first.
	useEffect(() => {
		if (!pickedId) return;
		const timer = setTimeout(() => setMessageGone(true), MOVE_MS + MESSAGE_MS);
		return () => clearTimeout(timer);
	}, [pickedId]);

	if (nothingToPlay) return null;

	// Plain values worked out on each render, so they can't get out of step
	// with the state above.
	const inOrder = cards && [...cards].sort((a, b) => chronologicalSortKey(a) - chronologicalSortKey(b));
	const isRight = pickedId !== null && inOrder?.[0]._id === pickedId;

	/** The player's answer. Notes where the cards are first, for the animation. */
	const pick = (eventId: string) => {
		for (const slot of tableRef.current?.querySelectorAll<HTMLElement>("[data-event-id]") ?? []) {
			oldPlaces.current.set(slot.dataset.eventId!, slot.getBoundingClientRect());
		}
		setPickedId(eventId);
		// The clicked button is about to go away, and keyboard players would
		// lose their place with it. From the question, Tab leads to "Play now".
		questionRef.current?.focus({ preventScroll: true });
	};

	/** Put the next pair on the table (or the same one, if it's the only one). */
	const tryAgain = () => {
		setPickedId(null);
		setMessageGone(false);
		setCards(null);
		setTurn(turn + 1);
		questionRef.current?.focus({ preventScroll: true });
	};

	return (
		<section aria-labelledby="mini-game-question" className="max-w-[900px] w-full mx-auto space-y-4">
			{/* tabIndex -1: focusable from code (see pick), but not a Tab stop */}
			<h2 id="mini-game-question" ref={questionRef} tabIndex={-1} className="font-semibold outline-none">
				{pickedId ? "A Short Timeline" : "Which came first?"}
			</h2>

			<div ref={tableRef} className={`relative grid gap-4 text-left ${pickedId ? "grid-cols-1" : "grid-cols-2"}`}>
				{!cards && [0, 1].map((i) => <Card key={i} aria-hidden="true" className="h-36 animate-pulse" />)}

				{/* Before the pick: the random order. After: oldest first. The keys
				    are event ids, so React moves the same two elements rather than
				    making new ones, and the effect above can animate them. */}
				{((pickedId ? inOrder : cards) ?? []).map((event) => (
					<div key={event._id} data-event-id={event._id}>
						<MiniGameCard
							event={event}
							onPick={pickedId ? undefined : () => pick(event._id)}
							isGlowing={isRight && event._id === pickedId}
						/>
					</div>
				))}

				{/* The result, in its own layer over the middle of the stack. The
				    role="status" element is always there and only its content
				    changes, which is what makes screen readers announce it.
				    pointer-events-none: it never blocks what's underneath. */}
				<div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
					{pickedId && (
						// Two layers, so the two fades don't fight: the outer one fades
						// the message out, the inner one fades it in after the move.
						// Nudged up, so it covers the first description, not the second year.
						<div className={`-translate-y-5 transition-all duration-500 ${messageGone ? "invisible opacity-0" : ""}`}>
							<p className={`mx-4 rounded-xl px-6 py-4 text-center text-lg font-semibold shadow-[0_12px_40px_4px_rgb(0_0_0/0.45)] animate-in fade-in zoom-in-95 delay-600 duration-300 fill-mode-backwards ${isRight ? "bg-gold text-gold-foreground" : "bg-primary text-primary-foreground"}`}>
								{isRight ? "Right! You have what it takes to play this game!" : "Almost! You get the idea!"}
							</p>
						</div>
					)}
				</div>
			</div>

			{pickedId && (
				// Takes its space at once but fades in after the cards have moved,
				// so the page shifts only once.
				<div className="animate-in fade-in delay-600 duration-300 fill-mode-backwards">
					<div className="flex flex-wrap justify-center gap-2">
						<Button onClick={onPlay} disabled={isStarting}>
							{isStarting && <Loader2 aria-hidden="true" className="animate-spin" />}
							{isStarting ? "Starting..." : "Play now"}
						</Button>
						{!isRight && <Button variant="outline" onClick={tryAgain}>Try Again</Button>}
					</div>
				</div>
			)}
		</section>
	);
}
