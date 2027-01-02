/**
 * Game-end rules: has the game been won or lost?
 *
 * WHY THIS IS A PLAIN MODULE AND NOT PART OF <PlayPage>:
 * PlayPage owns the React state (useState) and the API calls. The DECISION
 * of whether the game is over is pure logic: give it the facts, get an
 * answer back. Keeping it here means tests can check every rule (surrender,
 * strikes, target score, empty deck) by calling one function, with no
 * rendering, no network and no hooks.
 *
 * This file was moved out of PlayPage.tsx; mistake modes were added later.
 */

import { Event, GameState, MistakeMode, DEFAULT_MISTAKE_MODE } from "../types";
import { isTeamGame } from "./turns";

/**
 * Count every strike currently in play.
 *
 * Strikes are stored on the cards: each card in the incorrect stack carries
 * the strikes it earned, and so does a card that was redrawn from that stack
 * and is now in the player's hand.
 *
 * @param incorrectCardStack - Cards that were placed wrongly (state.incorrectCardStack)
 * @param drawnCard - The card in the player's hand, if any
 * @returns The total number of strikes
 */
export function countStrikes(incorrectCardStack: any[], drawnCard: Event | null): number {
	// Add up the strikes on every card in the incorrect stack
	let total = incorrectCardStack.reduce((count: number, card: any) => {
		return count + (card.strikes ? card.strikes.length : 0);
	}, 0);
	// Plus any strikes on the card currently drawn
	if (drawnCard && drawnCard.strikes) {
		total += drawnCard.strikes.length;
	}
	return total;
}

/** The game's mistake mode, falling back to the default for older games. */
export function mistakeModeOf(gameState: GameState): MistakeMode {
	return gameState.settings.mistakeMode ?? DEFAULT_MISTAKE_MODE;
}

/**
 * Count the mistakes that currently cost the player a life.
 *
 * - permanent: every wrong placement ever made (state.mistakeCount, kept by
 *   the API). A card's own strikes can't be used for this: they leave with
 *   the card when it is finally placed correctly.
 * - fixable: only the strikes on cards still in play (countStrikes), so
 *   placing a missed card correctly wins its lives back.
 *
 * @param gameState - The game state after the latest move
 * @param drawnCard - The card in the player's hand, if any
 * @returns Lives lost so far
 */
export function countMistakes(gameState: GameState, drawnCard: Event | null): number {
	// In a competitive game the API counts each player's lost hearts, and
	// gameOfSeat() (race.ts) puts them here. The strikes on a card don't say it.
	if (gameState.gameMode === "competitive") return gameState.state.mistakeCount ?? 0;
	const inPlay = countStrikes(gameState.state.incorrectCardStack, drawnCard);
	if (mistakeModeOf(gameState) === "fixable") return inPlay;
	// Older game records have no mistakeCount; the strikes in play are the
	// best available lower bound.
	return Math.max(gameState.state.mistakeCount ?? 0, inPlay);
}

/**
 * The outcome when a game ends.
 * `victor` is the winning player's id, or '' for a loss.
 * `description` is the sentence shown on the end screen.
 */
export interface GameEndResult {
	state: "complete";
	victor: string;
	description: string;
	/** Why the game ended; sent to the API for the usage stats. */
	endReason: GameEndReason;
}

/**
 * Why a game ended. Mirrors the API's Game.endReason enum.
 * target and allPlaced are wins; outOfHearts and surrender are losses.
 * lastStanding is only for competitive games (race.ts describes their endings).
 */
export type GameEndReason = "target" | "allPlaced" | "outOfHearts" | "surrender" | "lastStanding";

/**
 * Everything the game-end rules need to know.
 * Passing one object (instead of five positional arguments) keeps call
 * sites readable and makes it hard to mix up the order.
 */
export interface GameEndInput {
	/** The game state after the latest move */
	gameState: GameState;
	/** The card in the player's hand after the latest move, if any */
	drawnCard: Event | null;
	/** Lives lost, usually from countMistakes() */
	strikeCount: number;
	/** True once the player has confirmed they give up */
	playerSurrendered: boolean;
	/** The player at this device, used for the victor id and end-screen text */
	player: { _id: string; username: string };
}

const EVERY_EVENT_PLACED = "Every event is in its place, missed cards included!";

/**
 * The end screen's sentence for a game with several players. Players on other
 * devices hear from the API that the game is over, and why, so this starts from
 * the reason.
 */
export function describeTeamEnd(reason: Exclude<GameEndReason, "lastStanding">, game: GameState): string {
	switch (reason) {
		case "surrender": return "The team gave up!";
		case "outOfHearts": return "The team made too many mistakes";
		case "target": return `Together you arranged ${game.settings.targetScore} events in your timeline!`;
		case "allPlaced": return EVERY_EVENT_PLACED;
	}
}

/**
 * Decide whether the game has just ended, and how.
 *
 * Only collaborative games are handled so far. The rules are checked in
 * this order, and the first one that applies wins:
 *   1. The player surrendered: loss.
 *   2. Strikes reached the strike limit: loss.
 *   3. The timeline reached the target score: win.
 *   4. No card in hand, nothing left to draw AND the missed pile is empty:
 *      a win. While missed cards remain, play goes on: the player has to
 *      place them correctly (or run out of lives) to finish.
 *
 * @param input - See GameEndInput
 * @returns The result if the game is over, or null if play continues
 */
export function getGameEndResult(input: GameEndInput): GameEndResult | null {
	const { gameState, drawnCard, strikeCount, playerSurrendered, player } = input;

	if (gameState.gameMode !== "collaborative") {
		console.warn("not yet developed for competetive play.");
		return null;
	}

	// A team wins and loses together, so no one gets the blame.
	const isTeam = isTeamGame(gameState);
	const who = player.username;

	if (playerSurrendered) {
		return { state: "complete", victor: "", description: isTeam ? describeTeamEnd("surrender", gameState) : `${who} gave up!`, endReason: "surrender" };
	}

	if (strikeCount >= gameState.settings.strikeLimit) {
		return { state: "complete", victor: "", description: isTeam ? describeTeamEnd("outOfHearts", gameState) : `${who} made too many mistakes`, endReason: "outOfHearts" };
	}

	if (gameState.state.timelineCollaborative.length >= gameState.settings.targetScore) {
		return {
			state: "complete",
			victor: player._id,
			description: isTeam
				? describeTeamEnd("target", gameState)
				: `${player.username} successfully arranged ${gameState.settings.targetScore} events in their timeline!`,
			endReason: "target",
		};
	}

	// "can't use non-reactive constant" drawStackEmpty from PlayPage here,
	// so the same check is repeated with the values passed in.
	const drawPileEmpty = !gameState.remainingEventCount || gameState.remainingEventCount <= 0;
	if (!drawnCard && drawPileEmpty && gameState.state.incorrectCardStack.length === 0) {
		return { state: "complete", victor: player._id, description: EVERY_EVENT_PLACED, endReason: "allPlaced" };
	}

	return null;
}
