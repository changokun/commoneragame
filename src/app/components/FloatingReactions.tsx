import { useEffect, useRef, useState } from "react";
import { REACTIONS, type Reaction } from "../game/reactions";
import type { LiveReaction } from "../services/live";

interface FloatingReactionsProps {
	/**
	 * Calls the listener for every emoji that arrives, until the function it
	 * returns is called (useLiveGame's onReaction).
	 */
	subscribe: (listener: (reaction: LiveReaction) => void) => () => void;
	/** The name of the player with this id, for screen readers */
	nameOf: (playerId: string) => string;
}

/** One emoji on its way up, or down. */
interface Floating {
	key: number;
	emoji: string;
	falls?: boolean;
	/** Where it starts along the bottom edge, in percent */
	left: number;
}

/**
 * FloatingReactions: the emoji the other players send you. Each comes up from
 * somewhere along the bottom edge, floats up a little and fades away. The down
 * arrow does the same in reverse. Clicks
 * go through to the timeline underneath.
 *
 * They're kept in this small component's own state, not in PlayPage, so that
 * twenty of them don't draw the whole timeline twenty times.
 */
export function FloatingReactions({ subscribe, nameOf }: FloatingReactionsProps) {
	const [floating, setFloating] = useState<Floating[]>([]);
	const [last, setLast] = useState<{ reaction: Reaction; player: string } | null>(null);
	// A ref: a counter that survives renders, without causing any.
	const nextKey = useRef(0);

	// useEffect: listen while this is on the screen. subscribe() returns the
	// function that stops it, which is just what an effect should return.
	useEffect(() => subscribe(({ reaction: id, player }) => {
		const reaction = REACTIONS.find((known) => known.id === id);
		// A newer version of the site may send one we don't have. And in a tab
		// nobody looks at they'd pile up, and all come up at once later.
		if (!reaction || document.hidden) return;
		const key = nextKey.current++;
		setFloating((current) => [...current, { key, emoji: reaction.emoji, falls: reaction.falls, left: 5 + Math.random() * 90 }]);
		setLast({ reaction, player });
	}), [subscribe]);

	return (
		<>
			<div aria-hidden="true" className="reactions">
				{floating.map(({ key, emoji, falls, left }) => (
					<span
						key={key}
						className={falls ? "reaction reaction-falls" : "reaction"}
						style={{ left: `${left}%` }}
						// The animation is over, so it's invisible: take it away.
						onAnimationEnd={() => setFloating((current) => current.filter((other) => other.key !== key))}
					>
						{emoji}
					</span>
				))}
			</div>
			{/* The same text again isn't a change, so twenty times 👍 is read out once. */}
			<p role="status" className="sr-only">{last && `${nameOf(last.player)}: ${last.reaction.label}`}</p>
		</>
	);
}
