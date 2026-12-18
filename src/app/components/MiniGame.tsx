import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { EventCard } from "./EventCard";
import { getApiUrl } from "../config";
import { chronologicalSortKey } from "../game/placement";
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

/**
 * MiniGame: the whole game in one click, for the homepage. Two event cards
 * sit side by side with their years hidden, and the player picks the one that
 * came first. The years then appear and the cards move into a small timeline,
 * older on top, as in a real game.
 *
 * If no pair can be loaded, it shows nothing: the homepage works without it.
 */
export function MiniGame({ pairs, onPlay, isStarting }: MiniGameProps) {
	// useState with a function: shuffle once, on the first render only.
	const [queue] = useState(() => shuffled(pairs));
	// Which pair of the queue is on the table.
	const [turn, setTurn] = useState(0);
	// The pair's events in the order shown. null = still loading.
	const [cards, setCards] = useState<Event[] | null>(null);
	const [pickedId, setPickedId] = useState<string | null>(null);

	// useRef: handles to two elements, to move keyboard focus to them.
	const questionRef = useRef<HTMLHeadingElement>(null);
	const messageRef = useRef<HTMLParagraphElement>(null);
	// The element around the cards, and where each card was when the player
	// picked one, by event id. Refs, because changing them needs no re-render.
	const tableRef = useRef<HTMLDivElement>(null);
	const oldPlaces = useRef(new Map<string, DOMRect>());

	// useEffect: load the pair whenever the turn changes. A pair that can't be
	// loaded is skipped by going to the next turn. `active` drops an answer
	// that arrives after the component has gone or moved on.
	useEffect(() => {
		const pair = queue[turn];
		if (!pair) return;
		let active = true;
		loadPair(pair)
			.catch(() => null)
			.then((events) => {
				if (!active) return;
				if (events) setCards(shuffled(events));
				else setTurn(turn + 1);
			});
		return () => { active = false; };
	}, [queue, turn]);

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

	// useEffect: after a pick, move focus to the message. The button that was
	// clicked no longer exists, so keyboard players would lose their place, and
	// this also makes screen readers read the result. preventScroll keeps the
	// page still while the cards move.
	useEffect(() => {
		if (pickedId) messageRef.current?.focus({ preventScroll: true });
	}, [pickedId]);

	if (turn >= queue.length) return null;

	// Plain values worked out on each render, so they can't get out of step
	// with the state above.
	const inOrder = cards && [...cards].sort((a, b) => chronologicalSortKey(a) - chronologicalSortKey(b));
	const isRight = pickedId !== null && inOrder?.[0]._id === pickedId;
	const hasAnother = turn + 1 < queue.length;

	/** The player's answer. Notes where the cards are first, for the animation. */
	const pick = (eventId: string) => {
		for (const slot of tableRef.current?.querySelectorAll<HTMLElement>("[data-event-id]") ?? []) {
			oldPlaces.current.set(slot.dataset.eventId!, slot.getBoundingClientRect());
		}
		setPickedId(eventId);
	};

	/** Put the next pair on the table. */
	const tryAnother = () => {
		setPickedId(null);
		setCards(null);
		setTurn(turn + 1);
		questionRef.current?.focus({ preventScroll: true });
	};

	return (
		<section aria-labelledby="mini-game-question" className="max-w-2xl w-full mx-auto space-y-4">
			{/* tabIndex -1: focusable from code (tryAnother), but not a Tab stop */}
			<h2 id="mini-game-question" ref={questionRef} tabIndex={-1} className="font-semibold outline-none">
				Which came first?
			</h2>

			<div ref={tableRef} className={`grid text-left ${pickedId ? "grid-cols-1" : "grid-cols-2 gap-4"}`}>
				{!cards && [0, 1].map((i) => <Card key={i} aria-hidden="true" className="h-36 animate-pulse" />)}

				{/* Before the pick: the random order. After: oldest first. The keys
				    are event ids, so React moves the same two elements rather than
				    making new ones, and the effect above can animate them. */}
				{((pickedId ? inOrder : cards) ?? []).map((event) => (
					<div key={event._id} data-event-id={event._id}>
						<EventCard
							variant={pickedId ? "timeline" : "choice"}
							event={event}
							onClick={pickedId ? undefined : () => pick(event._id)}
							isNewlyPlaced={isRight && event._id === pickedId}
							guideClass="guide-0"
							isGameOver={false}
						/>
					</div>
				))}
			</div>

			{pickedId && (
				// Takes its space at once but fades in after the cards have moved,
				// so the page shifts only once.
				<div className="space-y-4 animate-in fade-in delay-600 duration-300 fill-mode-backwards">
					<p ref={messageRef} tabIndex={-1} className="text-lg font-semibold outline-none">
						{isRight ? "Right! You have what it takes to play this game!" : "Almost! You get the idea!"}
					</p>
					<div className="flex flex-wrap justify-center gap-2">
						<Button onClick={onPlay} disabled={isStarting}>
							{isStarting && <Loader2 aria-hidden="true" className="animate-spin" />}
							{isStarting ? "Starting..." : "Play now"}
						</Button>
						{!isRight && hasAnother && <Button variant="outline" onClick={tryAnother}>Try another</Button>}
					</div>
				</div>
			)}
		</section>
	);
}
