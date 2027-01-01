import { OnlineDot } from "../OnlineDot";
import type { GameState } from "../../types";

interface PlayerTabsProps {
	game: GameState;
	/** The player on this device (who may only be watching) */
	playerId: string | undefined;
	/** Ids of the players who have the game open; null while we don't know */
	online: string[] | null;
}

/** PlayerTabs: the players in turn order, who is there, and whose turn it is. */
export function PlayerTabs({ game, playerId, online }: PlayerTabsProps) {
	const isPlaying = game.state.state === "underway";
	const isOnline = (id: string | null) => online === null || (id !== null && online.includes(id));

	return (
		<ol className="flex items-center gap-1.5">
			{game.seats?.map((seat, index) => {
				const isTurn = isPlaying && index === game.state.currentTurn;
				return (
					<li
						// A removed guest has no id any more, so the place in the order has to do.
						key={seat.player ?? index}
						aria-current={isTurn || undefined}
						className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 ${isTurn ? "bg-primary text-primary-foreground font-semibold" : "text-muted-foreground"}`}
					>
						{online !== null && <OnlineDot isOnline={isOnline(seat.player)} />}
						{seat.name}{seat.player === playerId && " (you)"}
					</li>
				);
			})}
		</ol>
	);
}
