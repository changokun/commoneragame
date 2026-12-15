import { useState, useEffect } from "react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { EVENT_CACHE_KEY_PREFIX } from "../constants";
import { formatEventDateForComparison, formatEventDateForDisplay } from "../utils";
import { EventCard } from "./EventCard";
import { Event, GameState } from "../types";
import { getApiUrl } from "../config";
import { findCorrectPosition, gapStatuses, GapStatus, missDistance, sortEventsByDate } from "../game/placement";
import { Ban } from "lucide-react";

// interface TimelineCardProps {
//   event: any;
//   index: number;
// 	isNew?: boolean;
// }

/**
 * One "Place here" gap button between timeline cards.
 *
 * `before` is the event AFTER the gap (the gap is before it) and `after` is
 * the event BEFORE the gap. `status` comes from gapStatuses(): a gap the
 * drawn card's earlier misses rule out is a disabled button, so it can't be
 * clicked and keyboard users skip it.
 */
function PlacementOption({ spliceStartIndex, before, after, drawnCard, onPlace, guideClass, status = "open" }: PlacementOptionProps) {
	const b = before ? formatEventDateForComparison(before) : null
	const a = after ? formatEventDateForComparison(after) : null
	
	const bDisplay = before ? formatEventDateForDisplay(before) : null
	const aDisplay = after ? formatEventDateForDisplay(after) : null
	
	// Build placement description - one line, maybe two
	let label = "Place card";
	if (a && b) {
		label = `Place between ${aDisplay} and ${bDisplay}`;
	} else if (b) {
		label = `Place before ${bDisplay}`;
	} else if (a) {
		label = `Place after ${aDisplay}`;
	}

	// A ruled-out gap, while a card is in hand: say why it can't be used.
	// The visible text is short; the accessible name adds where the gap is.
	if (drawnCard && status !== "open") {
		const reason = status === "tried" ? "Already tried here" : "Ruled out by an earlier try";
		const where = label.replace(/^Place /, "");
		return (
			<div className="snapper">
				<Button
					variant="outline"
					size="lg"
					disabled
					aria-label={`${reason}: ${where}`}
					className="w-full justify-start gap-2 transition-none disabled:opacity-100 bg-muted text-muted-foreground"
					data-splicestartindex={spliceStartIndex}
					data-gap-status={status}
				>
					<Ban aria-hidden="true" className="size-4" />
					{reason}
				</Button>
			</div>
		)
	}

	// Determine placement position for the handler
	// const placement = {
	// 	after: a ? after._id : null,
	// 	before: b ? before._id : null
	// };

	return (
		<div className="snapper">
			<Button
				variant={drawnCard ? "secondary" : "outline"}
				size="lg"
				className={`w-full justify-start transition-none ${drawnCard ? `opacity-100 cursor-pointer ${guideClass} bg-sky-500/50` : "opacity-20 pointer-events-none text-muted-foreground/50"}`}
				data-splicestartindex={spliceStartIndex}
				// earlierEventId / laterEventId: the events either side of this gap,
				// stored with a miss so later tries can skip ruled-out gaps.
				// gap: which gap this is, so a miss can be measured (missDistance)
				onClick={() => onPlace({ a, b, aDisplay, bDisplay, earlierEventId: after?._id, laterEventId: before?._id, gap: spliceStartIndex })}
				tabIndex={drawnCard ? 0 : -1}
			>
				{label}
			</Button>
		</div>
	)
}

interface TimelineProps {
  events: any[];
  gameId: string | null;
	drawnCard: any | null;
	handleCorrectMove?: any;
	handleIncorrectMove?: any;
	newlyPlacedId?: string | null;
	onPlace?: (placement: { after: string | null; before: string | null }) => void;
	allExpanded: boolean | null;
	onExpandChange: (expanded: boolean, id: string) => void;
	guideClass: string;
	gameState?: GameState;
}

interface PlacementOptionProps {
  spliceStartIndex: number;
  before?: any;
  after?: any;
	drawnCard: any;
  onPlace: (placement: { a: string; b: string; aDisplay: string; bDisplay: string; earlierEventId?: string; laterEventId?: string }) => void;
	guideClass: string;
	/** From gapStatuses(): open, or ruled out by the drawn card's earlier misses */
	status?: GapStatus;
}

function doNotDoAnything() {
	console.log('nuttin doin')
}

export function Timeline({ events: eventIds, gameId, drawnCard, handleCorrectMove, handleIncorrectMove, newlyPlacedId, allExpanded, onExpandChange, guideClass = 'guide-5', gameState }: TimelineProps) {
  const [events, setEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Don't load if gameId is not available
    if (!gameId) {
      setEvents([]);
      setIsLoading(false);
      return;
    }

    const loadEvents = async () => {
      setIsLoading(true);
      
      // Build cache key using the shared constant from ../constants
      const cacheKey = `${EVENT_CACHE_KEY_PREFIX}${gameId}`;
      const cachedData: Record<string, any> = JSON.parse(
        localStorage.getItem(cacheKey) || "{}"
      );

      // Separate cached and missing event IDs
      const cachedEvents: any[] = [];
      const missingIds: string[] = [];

      for (const id of eventIds) {
        const eventId = typeof id === "string" ? id : String(id);
        if (cachedData[eventId]) {
          cachedEvents.push(cachedData[eventId]);
        } else {
          missingIds.push(eventId);
        }
      }

      // If there are missing IDs, fetch them in one batch
      if (missingIds.length > 0) {
        try {
					// i think this was disabled in the api... because not sure if used.
          const apiUrl = getApiUrl();
          const idsParam = missingIds.join(",");
          const response = await fetch(`${apiUrl}/events?ids=${idsParam}`);
          const data = await response.json();

          if (response.ok && Array.isArray(data.events)) {
            // Update cache with newly fetched events
            const newCache: Record<string, any> = { ...cachedData };
            for (const event of data.events) {
              if (event._id) {
                newCache[event._id] = event;
              }
            }
            localStorage.setItem(cacheKey, JSON.stringify(newCache));

            // Merge fetched events with cached ones and sort by date
            const fetchedMap = new Map(data.events.map((e: any) => [e._id, e]));
            let allEvents = eventIds.map((id) => {
              const eventId = typeof id === "string" ? id : String(id);
              return newCache[eventId] || fetchedMap.get(eventId);
            }).filter(Boolean);
            
            // Sort by date when we have newly fetched events
            allEvents = sortEventsByDate(allEvents);
            setEvents(allEvents);
          }
        } catch (err) {
          console.error("Failed to fetch events:", err);
          // Fall back to whatever we have cached
          setEvents(eventIds.map((id) => {
            const eventId = typeof id === "string" ? id : String(id);
            return cachedData[eventId];
          }).filter(Boolean));
        }
      } else {
        // All events are cached
        const allEvents = eventIds.map((id) => {
          const eventId = typeof id === "string" ? id : String(id);
          return cachedData[eventId];
        }).filter(Boolean);
        setEvents(sortEventsByDate(allEvents));
      }

      setIsLoading(false);
    };

    loadEvents();
  }, [eventIds, gameId]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {eventIds.length > 0 ? (
          eventIds.map((_, index) => (
            <Card key={index} className="p-4 animate-pulse">
              <div className="h-20 bg-muted rounded" />
            </Card>
          ))
        ) : (
          <Card className="p-4 border-2 border-dashed border-muted-foreground/50">
            <p className="text-center text-muted-foreground">No events in timeline yet</p>
          </Card>
        )}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <Card className="p-4 border-2 border-dashed border-muted-foreground/50">
        <p className="text-center text-muted-foreground">No events in timeline yet</p>
      </Card>
    );
  }

	// Which "Place here" gap is the right one for the drawn card?
	// The rule lives in ../game/placement.ts as a plain function, so it can be
	// tested without rendering this component. null when no card is drawn.
	const correctPosition: number | null = drawnCard ? findCorrectPosition(events, drawnCard) : null;
	if (drawnCard) {
		console.log('correctPosition', correctPosition, 'drawnCard:', drawnCard.dateBCE, drawnCard.date);
	}

	// A wrong gap: add how far off it was (usage stats) before passing the
	// placement up to PlayPage. `gap` is the PlacementOption's spliceStartIndex,
	// numbered like correctPosition.
	const onPlace = drawnCard
		? (placement: { gap: number }) => handleIncorrectMove({ ...placement, ...missDistance(events, drawnCard, placement.gap) })
		: doNotDoAnything;

	// Which gaps the drawn card's earlier misses rule out (plain function in
	// ../game/placement.ts). One entry per gap, numbered like correctPosition.
	const statuses = gapStatuses(events, drawnCard);

	// so that we can have keys on things, and fewer <>s.
	let items = []

	
	// add one more timeline card container with no content, to help with scroll positions.
	items.push(
		<div 
			key={999991} 
			className="timeline-card-container min-h-screen"
		>
 
		</div>
	)

	if(guideClass.indexOf('5') !== -1) {
		items.push(
			<div
				key={98989898}
				className="intro"
			>
				This is your timeline. Older events are at the top, more recent events are at the bottom. Grow your timeline by drawing events and placing them correctly between the events that are already in your timeline. It starts with two random events.
			</div>
		)
	}

	
	items.push(
		<PlacementOption key={`po-1`} spliceStartIndex={0} before={events[0]} drawnCard={drawnCard} onPlace={drawnCard && correctPosition === 0 ? handleCorrectMove : onPlace} guideClass={guideClass} status={statuses[0]} />
	)

	events.forEach((event, index) => {
		// const isNew = event._id === newlyPlacedId;
		items.push(
			// <div
			// 	key={index}
			// 	className="timeline-card-container relative"
			// >
			<EventCard
				key={index}
				variant="timeline"
				event={event}
				isNewlyPlaced={newlyPlacedId === event._id}
				allExpanded={allExpanded}
				onExpandChange={onExpandChange}
				gameState={gameState}
			/>
			// </div>
		)
		
		items.push(
			<PlacementOption key={`po${index}`} spliceStartIndex={index + 1} before={events[index + 1]} after={events[index]} drawnCard={drawnCard} onPlace={drawnCard && correctPosition === index + 1 ? handleCorrectMove : onPlace} guideClass={guideClass} status={statuses[index + 1]} />
		)
	})
	
	// add one more timeline card container with no content, to help with scroll positions.
	items.push(
		<div 
			key={999919} 
			className="timeline-card-container min-h-screen"
		>
			
		</div>
	)

	return (
		// the height on this seems to be unimportant, but we may want it if we add a fixed footer.
		// h-[calc(100vh-53px)]
		<div className="timeline space-y-4 overflow-y-auto px-4">
			{items}
		</div>
	)

}
