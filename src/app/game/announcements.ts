// ============================================================================
// SCREEN-READER ANNOUNCEMENTS
// ============================================================================
// The game shows the result of a move with colour and animation only (a gold
// or red glow). A screen-reader user sees neither, so PlayPage also puts a
// short sentence into an aria-live region (a part of the page that screen
// readers read out whenever its text changes).
//
// These functions only build the sentences. They are plain functions with no
// React, like the rest of src/app/game/, so they can be tested directly.
// ============================================================================

import type { Event } from "../types";
import { formatEventDateForDisplay } from "../utils";

/**
 * Sentence for a newly drawn card (a fresh draw or a redraw of a missed card).
 * A redrawn card repeats what the player already learned about it, e.g.
 * "Must be after 559 BCE", because that text is otherwise only on the card.
 *
 * @param event - the card now in the player's hand
 * @param ruledOut - gaps its earlier misses rule out (gapStatuses), now disabled
 */
export function describeDraw(event: Event, ruledOut = 0): string {
	const hints = (event.strikes ?? [])
		.map((strike) => strike.rangeKnownBad)
		.filter((hint): hint is string => Boolean(hint));
	const hintText = hints.length ? ` ${hints.join(". ")}.` : "";
	const ruledOutText = ruledOut ? ` ${ruledOut} ${ruledOut === 1 ? "place is" : "places are"} ruled out by earlier tries.` : "";
	return `Drew ${event.title}.${hintText}${ruledOutText} Choose where it goes in the timeline.`;
}

/**
 * Sentence for a correct placement.
 *
 * @param event - the card that was placed
 * @param timelineLength - number of events on the timeline after placing it
 * @param targetScore - the timeline length that wins the game
 */
export function describeCorrectMove(event: Event, timelineLength: number, targetScore: number): string {
	return `Correct. ${event.title}, ${formatEventDateForDisplay(event)}. Timeline: ${timelineLength} of ${targetScore} events.`;
}

/**
 * Sentence for an incorrect placement. The year stays hidden (the card can be
 * tried again), so it repeats the new hint instead.
 *
 * Lives are "hearts", matching the hearts bar in the header.
 *
 * @param event - the card that was misplaced, with the new strike already added
 * @param livesLost - lives lost so far, including this mistake (countMistakes)
 * @param limit - lives the game started with (settings.strikeLimit)
 */
export function describeIncorrectMove(event: Event, livesLost: number, limit: number): string {
	const latest = event.strikes?.[event.strikes.length - 1]?.rangeKnownBad;
	const hint = latest ? ` ${latest}.` : "";
	const left = Math.max(0, limit - livesLost);
	return `Not there. ${event.title} moved to your missed cards.${hint} ${left} of ${limit} ${limit === 1 ? "heart" : "hearts"} left.`;
}

/**
 * Sentence for passing the turn in a game shared by several players, added to
 * the result of the move before it.
 *
 * @param name - the player whose turn it is now
 */
export function describeTurn(name: string): string {
	return ` ${name}, it’s your turn.`;
}
