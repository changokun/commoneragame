import { useEffect, useRef } from "react";
import { Hourglass } from "lucide-react";
import { MistakeGuide } from "./MistakeGuide";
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
	/** ... and the explanation of this player's first lost heart, which points at their tab; null = hidden */
	mistakeGuide?: string | null;
	onDismissMistakeGuide?: () => void;
}

/**
 * The strip a competitive game's tabs stand in. Grey, so that the open tab and what's
 * under it are one white shape. The line at the bottom is an inset shadow and not a
 * border, because the tab has to cover it. The padding lines the tabs up with the
 * timeline, which is in the middle of a wide screen.
 */
export const TAB_STRIP = "h-[41px] flex-shrink-0 flex items-center gap-3 overflow-x-auto bg-muted shadow-[inset_0_-1px_0_var(--border)] px-[max(0.5rem,calc((100%-1200px)/2+1rem))] text-xs";

/**
 * PlayerTabs: the players in turn order, who is there, and whose turn it is. In a
 * competitive game they're buttons with everybody's score and hearts, which show
 * that player's cards. The open one looks like the tab of a folder: it's joined to
 * the timeline under it. Yours comes first. An hourglass is for whose turn it is.
 */
export function PlayerTabs({ game, playerId, online, shownSeat, onShowSeat, mistakeGuide = null, onDismissMistakeGuide = () => {} }: PlayerTabsProps) {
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
		<ol className={`flex gap-0.5 sm:gap-1.5 ${hasOwnCards ? "self-stretch items-end" : "items-center"}`}>
			{order.map((index) => {
				const seat = seats[index];
				const isTurn = isPlaying && index === game.state.currentTurn;
				const dot = online !== null && <OnlineDot isOnline={isOnline(seat.player)} />;
				const row = "flex items-center gap-1 sm:gap-1.5 whitespace-nowrap px-2 sm:px-2.5 text-xs";
				// Everybody else waits for them
				const turnIcon = isTurn && <Hourglass aria-hidden="true" className="hourglass size-3 shrink-0 text-guide" />;

				if (!hasOwnCards) {
					return (
						// A removed guest has no id any more, so the place in the order has to do.
						<li key={seat.player ?? index} aria-current={isTurn || undefined} className={`${row} text-muted-foreground`}>
							{dot}
							{seat.name}
							{turnIcon}
							{isTurn && <span className="sr-only">(whose turn it is)</span>}
						</li>
					);
				}

				const out = outText(seat);
				const isShown = index === shownSeat;
				const score = seat.score ?? 0;
				const target = game.settings.targetScore;
				const limit = game.settings.strikeLimit;
				const lost = seat.heartsLost ?? 0;
				// One sentence for screen readers, instead of loose words and a number.
				const label = [
					// "you" is only said here: the page shows everybody by name
					seat.name, index === mine && "you", `${score} of ${target} points`, `${heartsLeft(limit, lost)} of ${limit} ${limit === 1 ? "heart" : "hearts"} left`, out, isTurn && "whose turn it is",
					online !== null && (isOnline(seat.player) ? "online" : "offline"),
				].filter(Boolean).join(", ");
				const tab = (
					<li key={index} ref={isShown ? shownTab : undefined} aria-current={isTurn || undefined} className="h-[36px]">
						<button
							type="button"
							aria-pressed={isShown}
							aria-label={label}
							onClick={() => onShowSeat?.(index)}
							// The open tab has no line under it, and covers the strip's. A
							// closed one has invisible borders, so nothing moves.
							className={`${row} h-full cursor-pointer rounded-t-lg border border-b-0 border-t-2 ${isShown ? "border-border border-t-foreground bg-background font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
						>
							{dot}
							<span className={out && "line-through"}>{seat.name}</span>
							{turnIcon}
							<span className="tabular-nums">{score}{/* On a phone only in the open tab: there's no room in all of them */}<span className={`font-normal text-muted-foreground ${isShown ? "" : "hidden sm:inline"}`}>/{target}</span></span>
							<Hearts limit={limit} lost={lost} mode={mistakeModeOf(game)} isSmall />
						</button>
					</li>
				);
				return index === mine ? <MistakeGuide key={index} text={mistakeGuide} onDismiss={onDismissMistakeGuide}>{tab}</MistakeGuide> : tab;
			})}
		</ol>
	);
}
