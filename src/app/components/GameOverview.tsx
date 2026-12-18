import { useEffect, useState } from "react";
import { getApiUrl } from "../config";
import { formatYearForDisplay } from "../utils";

/** GET /overview: facts about the whole game. Years are negative for BCE. */
interface Overview {
	publishedEvents: number;
	firstYear: number | null;
	lastYear: number | null;
}

/** A year as a phrase. Millions and up in words: "4.2 million years ago", not "4,200,000 years ago". */
export function yearInWords(year: number): string {
	if (year > -1_000_000) return formatYearForDisplay(year);
	const amount = new Intl.NumberFormat("en", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 }).format(-year);
	return `${amount} years ago`;
}

/**
 * One line on the homepage: how many events the game has, and the years they
 * span. It's a nice extra, so when the API can't answer, the line stays empty.
 */
export function GameOverview() {
	// null = not loaded (yet).
	const [overview, setOverview] = useState<Overview | null>(null);

	// useEffect: ask the API once, when the page opens. `active` drops an
	// answer that arrives after the player has moved on.
	useEffect(() => {
		let active = true;
		fetch(`${getApiUrl()}/overview`)
			.then((response) => (response.ok ? response.json() : null))
			.then((data: Overview | null) => active && setOverview(data))
			.catch(() => {});
		return () => { active = false; };
	}, []);

	const { publishedEvents = 0, firstYear = null, lastYear = null } = overview ?? {};
	return (
		// min-h-6 holds the line's place, so the buttons don't jump when it loads.
		<p className="min-h-6 text-muted-foreground">
			{publishedEvents > 0 && (
				<>
					<strong className="font-semibold text-foreground">{publishedEvents.toLocaleString()} events</strong> to put in order
					{firstYear !== null && lastYear !== null && `, from ${yearInWords(firstYear)} to ${yearInWords(lastYear)}`}.
				</>
			)}
		</p>
	);
}
