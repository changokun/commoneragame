/**
 * DrawPanelHorizontal - Horizontal layout for draw button and incorrect cards on mobile
 * 
 * This component renders the draw button and incorrect card stack in a single
 * horizontally scrollable row. It is used on small screens (mobile) where the
 * right-hand column is moved below the header.
 * 
 * @param onDraw - Handler for draw button click
 * @param incorrectCards - Array of event objects for the incorrect card stack
 * @param drawStackEmpty - Whether there are no more events to draw
 * @param isGameOver - Whether the game has ended
 * @param onRedraw - Handler for redrawing an incorrect card
 * @param newlyIncorrectId - ID of the most recently added incorrect card (for glow effect)
 * @param allExpanded - Global expanded state for descriptions (undefined = use local state)
 * @param waitingFor - On several devices: whose turn it is, when it isn't this player's. Nothing can be drawn then.
 * @param onExpandChange - Callback when a card's expand state changes
 */

import { Button } from "./ui/button";
import { EventCard } from "./EventCard";
import { Event, GameState } from "../types";

interface DrawPanelHorizontalProps {
  onDraw: () => void;
  incorrectCards: Event[];
  drawStackEmpty: boolean;
  isGameOver: boolean | null;
  onRedraw: (card: Event) => void;
  newlyIncorrectId: string | null;
  allExpanded?: boolean | null;
  onExpandChange?: (expanded: boolean, eventId: string) => void;
	guideClass?: string;
	drawnCard?: Event | null;
	gameState?: GameState;
	waitingFor?: string;
}

export function DrawPanelHorizontal({
  onDraw,
  incorrectCards,
  drawStackEmpty,
  isGameOver,
  onRedraw,
  newlyIncorrectId,
  allExpanded,
  onExpandChange,
	guideClass = 'guide-0',
	drawnCard,
	gameState,
	waitingFor
}: DrawPanelHorizontalProps) {
  // ==========================================================================
  // This component renders the draw button and incorrect cards in a single
  // horizontally scrollable row for mobile layout
  // ==========================================================================

  return (
    <div className="draw-panel horizontal-draw-panel p-2 overflow-x-auto whitespace-nowrap flex gap-4">
      {/* ====================================================================== */}
      {/* Draw Button - fixed at start of row */}
      {/* ====================================================================== */}
      {/* <div className="inline-block pr-4 h-full"> */}
        <Button
          className={`whitespace-nowrap h-full draw cursor-pointer ${(! drawnCard && ! drawStackEmpty && ! isGameOver && ! waitingFor) ? guideClass : ''}`}
          size="sm"
          onClick={onDraw}
          disabled={ !! drawnCard || isGameOver || drawStackEmpty || Boolean(waitingFor)}
        >
          {waitingFor && !isGameOver ? `Waiting for ${waitingFor}` : drawStackEmpty ? "Draw pile empty" : "Draw New Event…"}
        </Button>
      {/* </div> */}

      {/* ====================================================================== */}
      {/* Incorrect Cards - inline, scrollable, fixed width */}
      {/* ====================================================================== */}
      {/* Mobile has no room for the desktop heading, so the same rule goes
          here as a short label in front of the missed cards. */}
      {drawStackEmpty && !isGameOver && incorrectCards.length > 0 && (
        <span className="self-center text-sm font-semibold whitespace-nowrap">Place these to win:</span>
      )}
      {incorrectCards.map((card) => (
				<EventCard
					key={card._id}
					variant="incorrect"
					event={card}
					strikeCount={card.strikes?.length}
					onClick={isGameOver || waitingFor ? undefined : () => onRedraw(card)}
					isNewlyPlaced={newlyIncorrectId === card._id}
					allExpanded={allExpanded}
					onExpandChange={onExpandChange}
					className="w-64"
					gameState={gameState}
					guideClass={guideClass}
					isGameOver={isGameOver}
				/>
      ))}
    </div>
  );
}
