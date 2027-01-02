/**
 * Competitive games ("races"): every player has their own timeline, missed
 * cards and hearts, kept on their seat. The longest timeline wins.
 *
 * The API owns the rules (game-phase-api `services/raceService.js`): it deals,
 * counts, passes the turn and decides the ending. This is only about SHOWING
 * such a game, plus the player limit, which the New Game page works out before
 * there is a game. Plain functions, no React.
 */

import type { Event, GameState } from "../types";

/** One player's seat, as it is in a competitive game that has started. */
export type Seat = NonNullable<GameState["seats"]>[number];

/** What it's all about: how many cards are in a player's timeline, the two they started with included. */
export const lengthOf = (seat: Seat | undefined): number => seat?.timeline?.length ?? 0;

/** Does every player build a timeline of their own? */
export const isRace = (game: GameState): boolean => game.gameMode === "competitive" && Boolean(game.seats?.length);

/** Where a player sits: the index in `seats`, or -1 for somebody who only watches. */
export const seatIndexOf = (game: GameState, playerId: string | undefined): number =>
	(playerId ? game.seats?.findIndex((seat) => seat.player === playerId) ?? -1 : -1);

/**
 * The game as one player sees their part of it: that player's timeline, missed
 * cards and lost hearts, in the places where a game with one shared timeline
 * has them. So the timeline, the hearts and the draw panel needn't know which
 * kind of game it is.
 *
 * Any other kind of game comes back unchanged.
 */
export function gameOfSeat(game: GameState, seatIndex: number): GameState {
	const seat = game.seats?.[seatIndex];
	if (!isRace(game) || !seat) return game;
	return {
		...game,
		state: {
			...game.state,
			timelineCollaborative: seat.timeline ?? [],
			incorrectCardStack: seat.missed ?? [],
			mistakeCount: seat.heartsLost ?? 0,
		},
	};
}

/** One player's missed cards, which the others can steal. */
export interface Loot {
	/** Whose they are: an index in `seats` */
	seat: number;
	cards: Event[];
}

/**
 * Everybody's missed cards but one player's: what that player can steal, also
 * from players who are out. In turn order, starting after them.
 */
export const lootFor = (game: GameState, thief: number): Loot[] =>
	tabOrder(game.seats?.length ?? 0, thief)
		.map((seat) => ({ seat, cards: (game.seats![seat].missed ?? []) as Event[] }))
		.filter(({ seat, cards }) => seat !== thief && cards.length > 0);

/** Whose missed card the current player is trying to steal, if they are. */
export const victimName = (game: GameState, card: Event | null): string | undefined =>
	(card?.fromSeat !== undefined && card.fromSeat !== game.state.currentTurn ? game.seats?.[card.fromSeat]?.name : undefined);

/** What is on the screen: whose timeline. */
export interface SeatView {
	seat: number;
}

/**
 * Whose timeline the current player is looking at, for somebody who follows them.
 * @param mine - the follower's own seat, or -1
 * @param shown - the seat whose timeline it is
 */
export function describeLooking(game: GameState, mine: number, shown: number): string {
	const nameOf = (seat: number) => game.seats?.[seat]?.name ?? "Somebody";
	const turn = game.state.currentTurn;
	const whose = shown === turn ? "their own" : shown === mine ? "your" : `${nameOf(shown)}’s`;
	return `${nameOf(turn)} is looking at ${whose} timeline.`;
}

/**
 * The players for the tabs: yours first, then the others in turn order, starting
 * with who comes after you. Somebody watching sees the turn order.
 * @returns indexes in `seats`
 */
export function tabOrder(seatCount: number, mine: number): number[] {
	// % (remainder) wraps around: after the last seat comes seat 0.
	return Array.from({ length: seatCount }, (_, step) => (Math.max(0, mine) + step) % seatCount);
}

/** The most players in a competitive game: everybody waits for everybody else. */
export const MAX_RACERS = 6;

/**
 * How many can play, so that the draw pile can't run out. One player uses at
 * most a full timeline's cards and one per heart, where the last card or the last
 * heart ends their game. (A tie is played on for as long as there are events.)
 * @param events - how many events the game could use (one per year)
 */
export function maxRacers(events: number, { targetScore, strikeLimit }: { targetScore: number; strikeLimit: number }): number {
	return Math.min(MAX_RACERS, Math.floor(events / (targetScore + strikeLimit - 1)));
}

/** "Maximum 4 players with these settings", and what to do about it. */
export function describeMaxRacers(max: number): string {
	const more = "Add more topics or remove filters to increase available events, which will increase maximum players.";
	if (max < 2) return `There aren’t enough events for two players with these settings. ${more}`;
	return `Maximum ${max} players with these settings.${max < MAX_RACERS ? ` ${more}` : ""}`;
}

/** What the line above the tabs says about the end of the game. */
export interface RaceGoal {
	text: string;
	/** Is the end near? Then the line stands out. */
	isNear: boolean;
}

/**
 * What everybody is playing for, and whether the game is about to end: somebody
 * has the target and the others still get their turn, or it was a tie and this is
 * an extra round.
 * @returns undefined once the game is over, and for other kinds of games
 */
export function describeGoal(game: GameState): RaceGoal | undefined {
	if (!isRace(game) || game.state.state !== "underway") return undefined;
	const seats = game.seats ?? [];
	const { targetScore } = game.settings;
	const hasTarget = (seat: Seat | undefined) => Boolean(seat) && !seat!.out && lengthOf(seat) >= targetScore;
	const leaders = seats.filter(hasTarget);
	if (game.state.isTied && leaders.length) {
		return { text: "The game is tied, so we play one more round. The game will only end if the timelines aren’t the same length at the end of a round, or we run out of available events.", isNear: true };
	}
	// The current player having it means that they have just placed the card, and
	// the turn (or the end) is still on its way from the API.
	if (leaders.length && !hasTarget(seats[game.state.currentTurn])) {
		const names = leaders.map((seat) => seat.name);
		return { text: `${listNames(names)} ${names.length > 1 ? "have" : "has"} a timeline of ${targetScore} events. The game ends after this round, unless it’s a tie.`, isNear: true };
	}
	return { text: `Playing until a timeline is ${targetScore} events long`, isNear: false };
}

/** Names as a sentence: "Ada and Sam", "Ada, Sam, and Jo". */
const listNames = (names: string[]) => new Intl.ListFormat("en").format(names);

/** How a competitive game ended, for the player at this screen. */
export interface RaceResult {
	title: string;
	description: string;
	/** Is it this player's win (shared or not)? */
	isMine: boolean;
}

/** "1 event", "10 events" */
const countOf = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * The end screen's headline and sentence. It's about what people built, never
 * about who was left over: a completed timeline, or careful play when the others
 * ran out of hearts. Somebody who didn't win also hears how long theirs is.
 * @param mine - this player's seat, or -1
 */
export function raceResult(game: GameState, mine: number): RaceResult {
	const seats = game.seats ?? [];
	const winners = game.state.winners ?? [];
	const isMine = winners.includes(mine);
	const others = listNames(winners.filter((index) => index !== mine).map((index) => seats[index]?.name ?? "Somebody"));
	const isShared = winners.length > 1;
	const winner = seats[winners[0]];
	const length = lengthOf(winner);
	const isComplete = length >= game.settings.targetScore;
	const ordered = `${countOf(length, "event")} in the right order`;
	// The events ran out while the longest timelines were equally long
	const ranOut = "We ran out of events during a tie";

	let description: string;
	if (isShared) {
		const who = isMine ? `You and ${others}` : others;
		description = isComplete
			? `${who} each completed a timeline, with ${ordered}! ${ranOut}, so ${isMine ? "you" : "they"} share the win.`
			: `${who} share the win, with ${ordered} each.`;
	} else if (isComplete) {
		const isTie = seats.some((seat) => seat.place === 2 && lengthOf(seat) === length && !seat.out);
		description = `${isMine ? "You completed your" : `${others} completed their`} timeline, with ${ordered}!${isTie ? ` ${ranOut}, and ${isMine ? "you" : others} made the fewest mistakes.` : ""}`;
	} else if (game.endReason === "lastStanding" && seats.some((seat) => seat.out === "hearts")) {
		const spare = `${countOf(game.settings.strikeLimit - (winner?.heartsLost ?? 0), "heart")} to spare`;
		description = `${isMine ? "Your" : `${others}’s`} careful placing won the game: ${ordered}, with ${spare}.`;
	} else {
		// Everybody else left, or the cards ran out
		description = isMine ? `Your timeline has ${ordered}, and the win is yours.` : `${others} won the game, with ${ordered}.`;
	}
	if (!isMine && mine >= 0) description += ` Yours has ${countOf(lengthOf(seats[mine]), "event")}.`;

	return {
		title: isMine ? (isShared ? "Shared win" : "You win!") : isShared ? "Shared win" : `${others} wins`,
		description,
		isMine,
	};
}

/** Why a player doesn't play any more, or undefined while they do. */
export const outText = (seat: Seat | undefined): string | undefined =>
	(seat?.out === "hearts" ? "out of hearts" : seat?.out === "left" ? "left the game" : undefined);

interface ShownViewInput {
	game: GameState;
	/** This player's seat, or -1 */
	mine: number;
	/** What they chose to look at, if anything */
	chosen: SeatView | null;
	/** The card somebody just placed: stay there for a moment, to see how it went */
	lingering: SeatView | null;
	/** What the current player has on their own screen, if it isn't their timeline */
	followed: SeatView | null;
}

/**
 * Whose cards to show. A choice always wins. Otherwise it's your own timeline
 * when it's your turn (or the game is over), and the current player's screen
 * while you wait.
 */
export function shownView({ game, mine, chosen, lingering, followed }: ShownViewInput): SeatView {
	const timelineOf = (seat: number): SeatView => ({ seat });
	if (chosen) return chosen;
	if (game.state.state === "complete") return timelineOf(mine >= 0 ? mine : game.state.winners?.[0] ?? 0);
	if (lingering) return lingering;
	const turn = game.state.currentTurn;
	if (turn === mine) return timelineOf(mine);
	return followed ?? timelineOf(turn);
}
