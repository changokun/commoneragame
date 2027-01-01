import { Button } from "../ui/button";
import type { Event } from "../../types";

interface CardStripProps {
	/** The card in hand */
	card: Event;
	/** Go back to the timeline it has to be placed in */
	onBack: () => void;
	/** Whose card it is, on a shared device */
	owner?: string;
}

/**
 * CardStrip: the card in hand, made small at the bottom edge, while its player
 * looks at somebody else's cards in a competitive game.
 */
export function CardStrip({ card, onBack, owner }: CardStripProps) {
	return (
		<div className="absolute inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-border bg-background px-4 py-3">
			<p className="min-w-0 flex-1 truncate text-sm">
				<span className="text-muted-foreground">{owner ? `${owner}’s` : "Your"} card: </span>
				<span className="font-semibold">{card.title}</span>
			</p>
			<Button size="sm" onClick={onBack}>Place it</Button>
		</div>
	);
}
