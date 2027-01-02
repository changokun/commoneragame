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
 * Sentence for a correct placement in a competitive game, where it's a point for
 * one player.
 *
 * @param score - that player's points now
 */
export function describePoint(event: Event, score: number, targetScore: number): string {
	return `Correct. ${event.title}, ${formatEventDateForDisplay(event)}. Score: ${score} of ${targetScore}.`;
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
 * @param whose - whose pile it went to: "their" in another player's move in a competitive game
 */
export function describeIncorrectMove(event: Event, livesLost: number, limit: number, whose = "your"): string {
	const latest = event.strikes?.[event.strikes.length - 1]?.rangeKnownBad;
	const hint = latest ? ` ${latest}.` : "";
	const left = Math.max(0, limit - livesLost);
	return `Not there. ${event.title} moved to ${whose} missed cards.${hint} ${left} of ${limit} ${limit === 1 ? "heart" : "hearts"} left.`;
}

/**
 * Sentence for passing the turn in a game shared by several players, added to
 * the result of the move before it.
 *
 * @param name - the player whose turn it is now
 * @param isLast - competitive games: is this the last round?
 */
export function describeTurn(name: string, isLast = false): string {
	return ` ${name}, it’s your ${isLast ? "last " : ""}turn.`;
}

/**
 * The same on several devices, where the listener is one of the players.
 *
 * @param name - the player whose turn it is now
 * @param isMe - is that the listener?
 * @param isLast - competitive games: is this the last round?
 */
export function describeTurnElsewhere(name: string, isMe: boolean, isLast = false): string {
	const turn = isLast ? "last turn" : "turn";
	return isMe ? ` It’s your ${turn}.` : ` Now it’s ${name}’s ${turn}.`;
}

/**
 * Somebody takes another player's missed card, to try it on their own timeline.
 * @param victim - whose card it was
 */
export function describeTheirSteal(name: string, event: Event, victim: string): string {
	return `${name} tries to steal ${event.title} from ${victim}.`;
}

/** Somebody else, on another device, drew a card. */
export function describeTheirDraw(name: string, event: Event): string {
	return `${name} drew ${event.title}.`;
}

/**
 * Somebody else, on another device, placed a card.
 * @param name - who it was
 * @param result - describeCorrectMove() or describeIncorrectMove()
 */
export function describeTheirMove(name: string, result: string): string {
	return `${name} placed a card. ${result}`;
}

/**
 * Where a gap in the timeline is: "between 793 CE and 2012", "before 793 CE".
 * @param earlier - the event above the gap, if any
 * @param later - the event below it, if any
 */
export function describeGap(earlier?: Event | null, later?: Event | null): string {
	if (earlier && later) return `between ${formatEventDateForDisplay(earlier)} and ${formatEventDateForDisplay(later)}`;
	if (later) return `before ${formatEventDateForDisplay(later)}`;
	return earlier ? `after ${formatEventDateForDisplay(earlier)}` : "";
}
