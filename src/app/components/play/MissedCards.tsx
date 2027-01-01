import { EventCard } from "../EventCard";
import type { Event, GameState } from "../../types";

interface MissedCardsProps {
	/** The cards of one missed pile, each with its strikes */
	cards: Event[];
	/** Called with the card to try again; undefined = the cards can only be read */
	onPick?: (card: Event) => void;
	/** A button with this text on each card picks it, instead of a click anywhere on the card */
	pickLabel?: string;
	/** The card that was just missed, and glows */
	newlyIncorrectId: string | null;
	allExpanded?: boolean | null;
	onExpandChange?: (expanded: boolean, eventId: string) => void;
	gameState?: GameState;
	guideClass?: string;
	isGameOver: boolean | null;
	/** Extra classes for each card */
	cardClassName?: string;
}

/**
 * MissedCards: the cards of a missed pile, for both draw panels. It renders a
 * fragment (<>), which adds no element of its own: the panels lay the cards out,
 * in a column or in a row.
 */
export function MissedCards({ cards, onPick, pickLabel, newlyIncorrectId, cardClassName, ...cardProps }: MissedCardsProps) {
	return (
		<>
			{cards.map((card) => (
				<EventCard
					key={card._id}
					variant="incorrect"
					event={card}
					strikeCount={card.strikes?.length}
					onClick={onPick && (() => onPick(card))}
					clickLabel={pickLabel}
					isNewlyPlaced={newlyIncorrectId === card._id}
					className={cardClassName}
					{...cardProps}
				/>
			))}
		</>
	);
}
