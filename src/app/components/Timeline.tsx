import { useState, useEffect, useRef } from "react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { readEventCache, cacheEvents } from "../services/storage";
import { formatEventDateForComparison, formatEventDateForDisplay } from "../utils";
import { EventCard } from "./EventCard";
import { Event, GameState } from "../types";
import { describeGap } from "../game/announcements";
import { getApiUrl } from "../config";
import { findCorrectPosition, gapStatuses, GapStatus, missDistance, sortEventsByDate } from "../game/placement";
import type { Gap } from "../services/live";
import { useKeptScroll, type ScrollMemory } from "../hooks/useKeptScroll";
import { Ban, Eye } from "lucide-react";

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
 *
 * `watching` is for a game on several devices, while somebody else has the
 * card: no gap can be clicked, and the one they're looking at says so.
 */
function PlacementOption({ spliceStartIndex, before, after, drawnCard, onPlace, guideClass, status = "open", watching, onConsider }: PlacementOptionProps) {
	const b = before ? formatEventDateForComparison(before) : null
	const a = after ? formatEventDateForComparison(after) : null
	
	const bDisplay = before ? formatEventDateForDisplay(before) : null
	const aDisplay = after ? formatEventDateForDisplay(after) : null
	
	// Build placement description - one line, maybe two
	const where = describeGap(after, before);
	const label = where ? `Place ${where}` : "Place card";

	// A ruled-out gap, while a card is in hand: say why it can't be used.
	// The visible text is short; the accessible name adds where the gap is.
	if (drawnCard && status !== "open") {
		const reason = status === "tried" ? "Already tried here" : "Ruled out by an earlier try";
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

	if (watching) {
		const isLooking = watching.gap !== null
			&& watching.gap.earlierEventId === after?._id && watching.gap.laterEventId === before?._id;
		return (
			<div className="snapper" data-considered={isLooking || undefined}>
				{/* Not a button: there's nothing to press. The Ink border keeps it apart
				    from Guide Blue, which means "the game is helping you". */}
				<div className={`flex h-10 items-center gap-2 rounded-md border px-6 text-sm font-medium ${isLooking ? "border-primary bg-secondary" : "opacity-20"}`}>
					{isLooking && <Eye aria-hidden="true" className="size-4 shrink-0" />}
					<span className="truncate">{isLooking ? `${watching.name} is looking here: ${where}` : label}</span>
				</div>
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
				// Several devices: the others see which gap the mouse or the
				// keyboard is on. (On a phone it's the one in the middle; see useCentredGap.)
				onMouseEnter={() => onConsider?.({ earlierEventId: after?._id, laterEventId: before?._id })}
				onFocus={() => onConsider?.({ earlierEventId: after?._id, laterEventId: before?._id })}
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
	/** Several devices, somebody else's turn: who it is, and the gap they're looking at */
	watching?: Watching;
	/** Several devices, this player's turn: called with the gap they're looking at */
	onConsider?: (gap: Gap) => void;
	/** Only the cards: somebody else's timeline, where nothing is being placed */
	hideGaps?: boolean;
	/** Where the page keeps the scroll position of each timeline, and which one this is */
	scrollMemory?: ScrollMemory;
	scrollKey?: string | number;
}

/** The player somebody is watching. */
export interface Watching {
	name: string;
	gap: Gap | null;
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
	watching?: Watching;
	onConsider?: (gap: Gap) => void;
}

/** Leave the timeline where it is for this long after the watcher scrolled it. */
const OWN_SCROLL_MS = 5000;

/**
 * Scroll to the gap the current player is looking at, so the others follow along.
 * Somebody who scrolls by themselves is reading, and is left alone for a while.
 */
function useFollowGap(watching: Watching | undefined) {
	const container = useRef<HTMLDivElement>(null);
	// A ref and not state: it changes while scrolling, and nothing on the screen
	// depends on it, so React needn't render again.
	const lastOwnScroll = useRef(0);
	const gap = watching?.gap;

	useEffect(() => {
		if (!gap || Date.now() - lastOwnScroll.current < OWN_SCROLL_MS) return;
		const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		container.current?.querySelector("[data-considered]")
			?.scrollIntoView?.({ block: "center", behavior: isStill ? "auto" : "smooth" });
	}, [gap?.earlierEventId, gap?.laterEventId]);

	// A "scroll" event also comes from scrollIntoView() above, so listen to what
	// only a person does.
	const noteOwnScroll = () => { lastOwnScroll.current = Date.now(); };
	return { container, ownScrollProps: { onWheel: noteOwnScroll, onTouchMove: noteOwnScroll } };
}

/**
 * Report the gap in the middle of the screen while this player has a card. The
 * timeline snaps to the middle, so without a mouse that's the one they look at.
 *
 * @param isActive - does this player have a card to place, with others watching?
 * @param events - the timeline; its gaps are observed again when it changes
 */
function useCentredGap(
	container: React.RefObject<HTMLDivElement | null>, isActive: boolean, events: Event[], onConsider?: (gap: Gap) => void,
) {
	useEffect(() => {
		// IntersectionObserver calls back when an element enters or leaves an
		// area. The margins shrink that area to a band across the middle.
		if (!isActive || !onConsider || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver((entries) => {
			const entered = entries.find((entry) => entry.isIntersecting);
			if (!entered) return;
			const index = Number((entered.target as HTMLElement).dataset.splicestartindex);
			onConsider({ earlierEventId: events[index - 1]?._id, laterEventId: events[index]?._id });
		}, { root: container.current, rootMargin: "-45% 0px -45% 0px" });
		container.current?.querySelectorAll("button[data-splicestartindex]:not([disabled])").forEach((gap) => observer.observe(gap));
		return () => observer.disconnect();
	}, [isActive, events, onConsider]);
}

/** A timeline's events in order, if the cache has all of them. Otherwise null: they have to be fetched. */
function cachedTimeline(eventIds: any[], gameId: string | null): any[] | null {
	if (!gameId) return null;
	const cache: Record<string, any> = readEventCache(gameId);
	const events = eventIds.map((id) => cache[String(id)]);
	return events.every(Boolean) ? sortEventsByDate(events) : null;
}

function doNotDoAnything() {
	console.log('nuttin doin')
}

export function Timeline({ events: eventIds, gameId, drawnCard, handleCorrectMove, handleIncorrectMove, newlyPlacedId, allExpanded, onExpandChange, guideClass = 'guide-5', gameState, watching, onConsider, hideGaps = false, scrollMemory, scrollKey = 0 }: TimelineProps) {
	// Functions as the first value: React calls them only for the first render.
	// With the cards in the cache they're there at once, so switching to another
	// player's timeline doesn't flash the grey placeholders first.
  const [events, setEvents] = useState<any[]>(() => cachedTimeline(eventIds, gameId) ?? []);
  const [isLoading, setIsLoading] = useState(() => cachedTimeline(eventIds, gameId) === null);
	const { container, ownScrollProps } = useFollowGap(watching);
	const keepScroll = useKeptScroll(container, scrollMemory, scrollKey, !isLoading && events.length > 0, !hideGaps);
	useCentredGap(container, Boolean(drawnCard) && !watching, events, onConsider);

  useEffect(() => {
    // Don't load if gameId is not available
    if (!gameId) {
      setEvents([]);
      setIsLoading(false);
      return;
    }

    const loadEvents = async () => {
      setIsLoading(true);
      
      // The per-game event cache shared with PlayPage (services/storage.ts).
      // readEventCache never throws: a missing or unreadable cache is {}.
      const cachedData: Record<string, any> = readEventCache(gameId);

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
            // Add the newly fetched events to the cache (and get the merged cache back)
            const newCache: Record<string, any> = cacheEvents(gameId, data.events);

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
	// The cache has the events of every timeline in the game.
	const statuses = gapStatuses(events, drawnCard, drawnCard?.strikes?.length && gameId ? readEventCache(gameId) : undefined);

	// so that we can have keys on things, and fewer <>s.
	let items = []

	
	// add one more timeline card container with no content, to help with scroll positions.
	if (!hideGaps) items.push(
		<div 
			key={999991} 
			className="timeline-card-container min-h-screen"
		>
 
		</div>
	)

	if(guideClass.indexOf('5') !== -1 && !hideGaps) {
		items.push(
			<div
				key={98989898}
				className="intro"
			>
				This is your timeline. Older events are at the top, more recent events are at the bottom. Grow your timeline by drawing events and placing them correctly between the events that are already in your timeline. It starts with two random events.
			</div>
		)
	}

	
	if (!hideGaps) items.push(
		<PlacementOption key={`po-1`} spliceStartIndex={0} before={events[0]} drawnCard={drawnCard} onPlace={drawnCard && correctPosition === 0 ? handleCorrectMove : onPlace} guideClass={guideClass} status={statuses[0]} watching={watching} onConsider={onConsider} />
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
		
		if (!hideGaps) items.push(
			<PlacementOption key={`po${index}`} spliceStartIndex={index + 1} before={events[index + 1]} after={events[index]} drawnCard={drawnCard} onPlace={drawnCard && correctPosition === index + 1 ? handleCorrectMove : onPlace} guideClass={guideClass} status={statuses[index + 1]} watching={watching} onConsider={onConsider} />
		)
	})
	
	// add one more timeline card container with no content, to help with scroll positions.
	if (!hideGaps) items.push(
		<div 
			key={999919} 
			className="timeline-card-container min-h-screen"
		>
			
		</div>
	)

	return (
		// the height on this seems to be unimportant, but we may want it if we add a fixed footer.
		// h-[calc(100vh-53px)]
		<div ref={container} className={`timeline space-y-4 overflow-y-auto px-4 ${hideGaps ? "py-4" : ""}`} onScroll={keepScroll} {...ownScrollProps}>
			{items}
		</div>
	)

}
