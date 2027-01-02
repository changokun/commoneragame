import { useEffect, useRef } from "react";
import { OnlineDot } from "../OnlineDot";
import { Hearts, heartsLeft } from "../HealthBar";
import { mistakeModeOf } from "../../game/gameEnd";
import { isRace, outText, seatIndexOf, tabOrder } from "../../game/race";
import type { GameState } from "../../types";

interface PlayerTabsProps {
	game: GameState;
	/** The player on this device (who may only be watching) */
	playerId: string | undefined;
	/** Ids of the players who have the game open; null while we don't know */
	online: string[] | null;
	/** Competitive games: the seat whose cards are on the screen */
	shownSeat?: number;
	/** ... and called with the one to show instead */
	onShowSeat?: (seat: number) => void;
}

/**
 * PlayerTabs: the players in turn order, who is there, and whose turn it is. In a
 * competitive game they're buttons with everybody's score and hearts, which show
 * that player's cards: dark = their turn, underlined = on the screen now. Yours comes
 * first and is called "You".
 */
export function PlayerTabs({ game, playerId, online, shownSeat, onShowSeat }: PlayerTabsProps) {
	const isPlaying = game.state.state === "underway";
	const isOnline = (id: string | null) => online === null || (id !== null && online.includes(id));
	const seats = game.seats ?? [];
	const mine = seatIndexOf(game, playerId);
	const hasOwnCards = isRace(game);
	// A collaborative game keeps the plain turn order.
	const order = hasOwnCards ? tabOrder(seats.length, mine) : seats.map((_, index) => index);

	// useRef + useEffect: on a phone the row can be wider than the screen, so bring
	// the tab of the timeline on the page into view whenever that changes. "center"
	// keeps it clear of the emoji button, which covers the row's right edge.
	// (The ?. is for the tests: jsdom has no scrollIntoView.)
	const shownTab = useRef<HTMLLIElement>(null);
	useEffect(() => {
		shownTab.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
	}, [shownSeat]);

	return (
		// Tighter on a phone, so that three players with their hearts fit.
		<ol className="flex items-center gap-0.5 sm:gap-1.5">
			{order.map((index) => {
				const seat = seats[index];
				const isTurn = isPlaying && index === game.state.currentTurn;
				const dot = online !== null && <OnlineDot isOnline={isOnline(seat.player)} />;
				const pill = `flex items-center gap-1 sm:gap-1.5 whitespace-nowrap rounded-full px-2 sm:px-2.5 py-1 text-xs ${isTurn ? "bg-primary text-primary-foreground font-semibold" : "text-muted-foreground"}`;

				if (!hasOwnCards) {
					return (
						// A removed guest has no id any more, so the place in the order has to do.
						<li key={seat.player ?? index} aria-current={isTurn || undefined} className={pill}>
							{dot}
							{seat.name}{index === mine && " (you)"}
						</li>
					);
				}

				const out = outText(seat);
				const isShown = index === shownSeat;
				const name = index === mine ? "You" : seat.name;
				const score = seat.score ?? 0;
				const limit = game.settings.strikeLimit;
				const lost = seat.heartsLost ?? 0;
				// One sentence for screen readers, instead of loose words and a number.
				const label = [
					name, `${score} ${score === 1 ? "point" : "points"}`, `${heartsLeft(limit, lost)} of ${limit} ${limit === 1 ? "heart" : "hearts"} left`, out, isTurn && "whose turn it is",
					online !== null && (isOnline(seat.player) ? "online" : "offline"),
				].filter(Boolean).join(", ");
				return (
					<li key={index} ref={isShown ? shownTab : undefined} aria-current={isTurn || undefined} className="relative py-1">
						<button
							type="button"
							aria-pressed={isShown}
							aria-label={label}
							onClick={() => onShowSeat?.(index)}
							className={`${pill} cursor-pointer ${isTurn ? "" : "hover:bg-accent"} ${isShown && !isTurn ? "font-semibold text-foreground" : ""}`}
						>
							{dot}
							<span className={out && "line-through"}>{name}</span>
							<span className="tabular-nums">{score}</span>
							<Hearts limit={limit} lost={lost} mode={mistakeModeOf(game)} isSmall isOnDark={isTurn} />
						</button>
						{isShown && <span aria-hidden="true" className="absolute inset-x-2.5 -bottom-0.5 h-0.5 rounded-full bg-foreground" />}
					</li>
				);
			})}
		</ol>
	);
}
