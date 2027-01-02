import { MissedCards } from "./MissedCards";
import type { Loot } from "../../game/race";
import type { Event, GameState } from "../../types";

export interface OthersMissedProps {
	/** Everybody's missed cards but the current player's, by player */
	piles: Loot[];
	/** What to call a player: their name, or "You" */
	nameOf: (seat: number) => string;
	/** Is it this device's turn? Otherwise the cards are only there to read. */
	isMyTurn: boolean;
	/** Called with the card to steal; undefined = the cards can only be read */
	onPick?: (card: Event) => void;
	newlyIncorrectId: string | null;
	allExpanded?: boolean | null;
	onExpandChange?: (expanded: boolean, eventId: string) => void;
	gameState?: GameState;
	isGameOver: boolean | null;
	/** In a row that scrolls sideways (phones) instead of in a column */
	isRow?: boolean;
}

/**
 * OthersMissed: in a competitive game, everybody else's missed cards, below the
 * current player's own in both draw panels. That player can take any of them as
 * their card for this turn, by clicking it, as with their own.
 */
export function OthersMissed({ piles, nameOf, isMyTurn, onPick, newlyIncorrectId, isRow = false, ...cardProps }: OthersMissedProps) {
	if (piles.length === 0) return null;
	const label = isMyTurn && !cardProps.isGameOver ? "…or steal one of these mistakes:" : "Everybody else’s mistakes:";
	// What's different from a card of your own (on desktop, where there's room)
	const hint = onPick && "If you get it wrong, it becomes your mistake.";

	// display: contents makes a pile's box disappear, so that in the row its name
	// and cards sit next to those of the others.
	return (
		<section aria-label="Other players’ missed cards" className={isRow ? "horizontal-draw-panel flex items-center gap-4 overflow-x-auto whitespace-nowrap px-2 pb-2" : "space-y-2"}>
			<div className={isRow ? "max-w-52 shrink-0 whitespace-normal" : ""}>
				<h3 className="text-sm font-semibold">{label}</h3>
				{hint && <p className="text-xs text-muted-foreground">{hint}</p>}
			</div>
			{piles.map(({ seat, cards }) => (
				<section key={seat} aria-label={`Missed by ${nameOf(seat) === "You" ? "you" : nameOf(seat)}`} className={isRow ? "contents" : "space-y-2"}>
					<h4 className="text-xs text-muted-foreground">{nameOf(seat)}</h4>
					<MissedCards
						cards={cards}
						onPick={onPick}
						newlyIncorrectId={newlyIncorrectId}
						cardClassName={isRow ? "w-64" : undefined}
						{...cardProps}
					/>
				</section>
			))}
		</section>
	);
}
