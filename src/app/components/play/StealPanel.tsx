import { Button } from "../ui/button";
import { MissedCards } from "./MissedCards";
import type { Loot } from "../../game/race";
import type { Event, GameState } from "../../types";

interface StealListProps {
	/** The cards that can be stolen, by player */
	loot: Loot[];
	onSteal: (card: Event) => void;
	allExpanded: boolean | null;
	onExpandChange: (expanded: boolean, eventId: string) => void;
	game: GameState;
}

/** The other players' missed cards, each with a "Steal" button, and what stealing costs. */
export function StealList({ loot, onSteal, allExpanded, onExpandChange, game }: StealListProps) {
	return (
		<div className="space-y-4">
			<div>
				<h3 className="font-semibold">Steal a missed card?</h3>
				<p className="text-sm text-muted-foreground">You get one try. Place it right and it’s your point. Place it wrong and you lose a heart, and the card is yours.</p>
			</div>
			{loot.map(({ seat, name, cards }) => (
				<section key={seat} className="space-y-2" aria-label={`Missed by ${name}`}>
					<h4 className="text-sm font-semibold">Missed by {name}</h4>
					<MissedCards
						cards={cards}
						onPick={onSteal}
						pickLabel="Steal"
						newlyIncorrectId={null}
						allExpanded={allExpanded}
						onExpandChange={onExpandChange}
						gameState={game}
						isGameOver={false}
					/>
				</section>
			))}
		</div>
	);
}

interface StealPanelProps extends StealListProps {
	onEndTurn: () => void;
}

/**
 * StealPanel: in the draw panel's place on a wide screen, once the player has
 * placed a card in a competitive game and may steal one. Phones have StealBar.
 */
export function StealPanel({ onEndTurn, ...list }: StealPanelProps) {
	return (
		<div className="space-y-4">
			<Button size="lg" variant="outline" className="w-full" onClick={onEndTurn}>End turn</Button>
			<StealList {...list} />
		</div>
	);
}

interface StealBarProps {
	/** Is the list of cards on the screen, instead of the timeline? */
	isOpen: boolean;
	onToggle: () => void;
	onEndTurn: () => void;
}

/** StealBar: the same choice on a phone, as two buttons at the bottom edge. */
export function StealBar({ isOpen, onToggle, onEndTurn }: StealBarProps) {
	return (
		<div className="absolute inset-x-0 bottom-0 z-30 flex gap-3 border-t border-border bg-background px-4 py-3 *:flex-1 lg:hidden">
			<Button onClick={onToggle}>{isOpen ? "Back to my timeline" : "Steal a card"}</Button>
			<Button variant="outline" onClick={onEndTurn}>End turn</Button>
		</div>
	);
}
