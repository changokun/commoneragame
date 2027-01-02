import type { ReactNode } from "react";
import { EventCard } from "../EventCard";
import { Timeline, type Watching } from "../Timeline";
import { isMultiDevice } from "../../game/turns";
import { isRace } from "../../game/race";
import type { ScrollMemory } from "../../hooks/useKeptScroll";
import type { Gap } from "../../services/live";
import type { Event, GameState } from "../../types";

interface TimelineAreaProps {
	game: GameState;
	/** The timeline to show: the ids of its events */
	eventIds: string[];
	/** The card in hand, if any. It floats over the timeline */
	drawnCard: Event | null;
	isGameOver: boolean;
	onCorrectMove: (placement: any) => void;
	onIncorrectMove: (placement: any) => void;
	/** The card that was just placed right, and glows */
	newlyPlacedId: string | null;
	allExpanded: boolean | null;
	onExpandChange: (expanded: boolean, id: string) => void;
	guideClass: string;
	/** Several devices, somebody else's turn: who it is, and the gap they're looking at */
	watching?: Watching;
	/** Several devices, this player's turn: called with the gap they're looking at */
	onConsider?: (gap: Gap) => void;
	/** The name on the drawn card, when it says who has to place it */
	waitingFor?: string;
	/** Where that player is looking, in words */
	lookingAt: string;
	/** What's above the timeline: whose it is (SeatBar, competitive games), and the switch to follow the current player */
	bar?: ReactNode;
	/** ... a grey table under somebody else's cards */
	isOthers?: boolean;
	/** ... no places for a card, because nobody is placing one here */
	hideGaps?: boolean;
	/** Where the page keeps each timeline's scroll position, and which one this is */
	scrollMemory: ScrollMemory;
	scrollKey: number;
	/** ... something else than the timeline: a pile of missed cards */
	children?: ReactNode;
}

/**
 * TimelineArea: one timeline, and the card in hand over it. Which timeline is up
 * to the page (`eventIds`), so that a game can have more than one.
 */
export function TimelineArea({
	game, eventIds, drawnCard, isGameOver, onCorrectMove, onIncorrectMove, newlyPlacedId,
	allExpanded, onExpandChange, guideClass, watching, onConsider, waitingFor, lookingAt, bar, isOthers = false, hideGaps = false, scrollMemory, scrollKey, children,
}: TimelineAreaProps) {
	const hasPlayersBar = isMultiDevice(game) || isRace(game);
	// What the card's earlier misses said about its date
	const badRangeTexts = (drawnCard?.strikes ?? []).flatMap((strike) => strike.rangeKnownBad ?? []);

	return (
		<section
			aria-labelledby="timeline-heading"
			// The bar with the players takes another 41px
			className={`flex flex-col ${hasPlayersBar ? "h-[calc(100vh-89px-49px-41px)] lg:h-[calc(100vh-53px-41px)]" : "h-[calc(100vh-89px-49px)] lg:h-[calc(100vh-53px)]"} lg:max-w-[800px] lg:flex-1 lg:order-1 relative z-20 overflow-y-auto`}
		>
			<h2 id="timeline-heading" className="sr-only">Timeline</h2>
			{bar}
			{/* relative: the drawn card's position starts here, under the bar */}
			<div className={`relative flex min-h-0 flex-1 flex-col ${isOthers ? "bg-muted" : ""}`}>
				{children ?? <Timeline
					events={eventIds}
					gameId={game._id}
					// Giving up with a card in hand: it can't be placed any more
					drawnCard={isGameOver ? null : drawnCard}
					handleCorrectMove={onCorrectMove}
					handleIncorrectMove={onIncorrectMove}
					newlyPlacedId={newlyPlacedId}
					allExpanded={allExpanded}
					onExpandChange={onExpandChange}
					guideClass={guideClass}
					gameState={game}
					watching={watching}
					onConsider={onConsider}
					hideGaps={hideGaps}
					scrollMemory={scrollMemory}
					scrollKey={scrollKey}
				/>}

				{/* Drawn Card - absolutely positioned over right middle of timeline */}
				{drawnCard && (
					<EventCard
						variant="drawn"
						event={drawnCard}
						badRangeTexts={badRangeTexts}
						allExpanded={allExpanded}
						onExpandChange={onExpandChange}
						isNewlyPlaced={false}
						// guide-0: no "Where does this event go?" after the game
						// ... nor while somebody else has to answer it
						guideClass={isGameOver || watching ? 'guide-0' : guideClass}
						gameState={game}
						isGameOver={isGameOver}
						waitingFor={waitingFor}
						lookingAt={lookingAt}
					/>
				)}
			</div>
		</section>
	);
}
