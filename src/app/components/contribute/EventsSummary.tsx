import { useEffect, useState } from "react";
import { listMyEvents, type ContributedEvent } from "../../services/contribute";
import { summarizeEvents } from "./statusText";

/**
 * EventsSummary: one sentence about the events the signed-in player added,
 * for the account page.
 */
export function EventsSummary() {
	// null = still loading
	const [events, setEvents] = useState<ContributedEvent[] | null>(null);
	const [failed, setFailed] = useState(false);

	// useEffect with []: load once, when the page opens. `active` drops an
	// answer that arrives after the page has gone.
	useEffect(() => {
		let active = true;
		listMyEvents()
			.then((list) => active && setEvents(list))
			.catch(() => active && setFailed(true));
		return () => {
			active = false;
		};
	}, []);

	return (
		<p className="text-sm text-muted-foreground">
			{failed ? "We couldn’t load your events. Please try again later." : events ? summarizeEvents(events) : "Loading…"}
		</p>
	);
}
