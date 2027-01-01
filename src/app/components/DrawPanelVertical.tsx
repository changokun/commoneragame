/**
 * DrawPanelVertical - Vertical layout for draw button and incorrect cards on desktop
 * 
 * This component renders the draw button and incorrect card stack in a vertical
 * column layout. It is used on large screens (desktop) in the right-hand sidebar.
 * 
 * @param onDraw - Handler for draw button click
 * @param incorrectCards - Array of event objects for the incorrect card stack
 * @param drawStackEmpty - Whether there are no more events to draw
 * @param isGameOver - Whether the game has ended
 * @param onRedraw - Handler for redrawing an incorrect card
 * @param newlyIncorrectId - ID of the most recently added incorrect card (for glow effect)
 * @param allExpanded - Global expanded state for descriptions (undefined = use local state)
 * @param turnName - In a game shared by several players: whose turn it is
 * @param waitingFor - On several devices: whose turn it is, when it isn't this player's. Nothing can be drawn then.
 * @param onExpandChange - Callback when a card's expand state changes
 * @param ownLabel - Competitive games: what to call the missed cards, instead of this panel's own words
 * @param onEndTurn - Competitive games, when a card is placed and the turn goes on: the button ends the turn
 * @param others - Competitive games: everybody else's missed cards
 */

import { Button } from "./ui/button";
import { MissedCards } from "./play/MissedCards";
import { OthersMissed, type OthersMissedProps } from "./play/OthersMissed";
import { Event, GameState } from "../types";

interface DrawPanelVerticalProps {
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
	ownLabel?: string;
	onEndTurn?: () => void;
	others?: OthersMissedProps;
	waitingFor?: string;
	turnName?: string;
}

export function DrawPanelVertical({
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
	ownLabel,
	onEndTurn,
	others,
	turnName,
	waitingFor
}: DrawPanelVerticalProps) {
  // ==========================================================================
  // This component renders the draw button and incorrect cards in a vertical
  // column layout for desktop (right-hand sidebar)
  // ==========================================================================

  return (
    <div className="space-y-4 h-full draw-panel vertical-draw-panel">
      {/* ====================================================================== */}
      {/* Draw Button */}
      {/* ====================================================================== */}
      <div>
        {turnName && !isGameOver && <p className="mb-2 font-semibold">{turnName}, it’s your turn</p>}
        {onEndTurn ? <Button size="lg" variant="outline" className="w-full" onClick={onEndTurn}>End turn</Button> : <Button
					className={`whitespace-nowrap w-full cursor-pointer draw ${(! drawnCard && ! drawStackEmpty && ! isGameOver && ! waitingFor) ? guideClass : ''}`}
          size="lg"
          onClick={onDraw}
          disabled={ !! drawnCard || isGameOver || drawStackEmpty || Boolean(waitingFor)}
        >
          {waitingFor && !isGameOver ? `Waiting for ${waitingFor}` : drawStackEmpty ? "Draw pile empty" : "Draw New Event…"}
        </Button>}
      </div>

      {/* ====================================================================== */}
      {/* Incorrect Guesses Stack */}
      {/* ====================================================================== */}
      {incorrectCards.length > 0 && (
        <div>
					{ownLabel ? (
						<h3 className="text-sm font-semibold mb-2">{ownLabel}</h3>
					) : ! isGameOver && (waitingFor ? (
						<h3 className="text-sm font-semibold mb-2">Missed cards</h3>
					) : (
						<h3 className="text-sm font-semibold mb-2">
            {/* With the draw pile empty, the game is only won once every missed
                card is placed correctly (see getGameEndResult in game/gameEnd.ts). */}
            {drawStackEmpty
              ? (incorrectCards.length > 1 ? "Place these correctly to win:" : "Place this correctly to win:")
              : incorrectCards.length > 1 ? "…or try one of these again:" : "…or try this one again:"}
						</h3>
					))}
          <div className="space-y-2">
            <MissedCards
              cards={incorrectCards}
              onPick={isGameOver || waitingFor || onEndTurn ? undefined : onRedraw}
              newlyIncorrectId={newlyIncorrectId}
              allExpanded={allExpanded}
              onExpandChange={onExpandChange}
              gameState={gameState}
              guideClass={guideClass}
              isGameOver={isGameOver}
            />
          </div>
        </div>
      )}
      {others && <OthersMissed {...others} />}
    </div>
  );
}
