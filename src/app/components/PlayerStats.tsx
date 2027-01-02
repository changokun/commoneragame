import { formatSeconds } from "../utils";
import { lengthOf, outText, type Seat } from "../game/race";
import type { SeatStats } from "../types";

interface PlayerStatsProps {
	/** Everybody who played, in turn order */
	names: string[];
	/** What each of them did, in the same order */
	stats: SeatStats[];
	/** Competitive games: everybody's place, which makes the table a ranking */
	race?: { seats: Seat[]; mine: number };
}

/**
 * PlayerStats: the end screen's table of what each player did. In turn order and
 * without a ranking, because the players won or lost together. A competitive
 * game's table does start with the winner, and has everybody's place.
 */
export function PlayerStats({ names, stats, race }: PlayerStatsProps) {
	// Indexes in the lists. sort() keeps equal players in turn order.
	const placeOf = (index: number) => race?.seats[index]?.place ?? 0;
	const order = stats.map((_, index) => index).sort((a, b) => placeOf(a) - placeOf(b));
	return (
		// shrink-0: in the end screen's column it would be squeezed, and cut off, to
		// make room. The column scrolls instead.
		<div className="w-full shrink-0 overflow-x-auto rounded-xl border border-border bg-background/70 backdrop-blur-sm">
			{/* A real <table> with scope: screen readers say the player and the
			    column with each number. */}
			<table className="w-full text-sm">
				<caption className="sr-only">What each player did</caption>
				<thead>
					<tr className="text-xs text-muted-foreground">
						{race && <th scope="col" className="py-2 pl-5 text-left font-normal"><span className="sr-only">Place</span></th>}
						<th scope="col" className="py-2 pl-5 pr-2 text-left font-normal">Player</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">{race ? "Timeline" : "Placed"}</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">Missed</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">{race ? "Stolen" : "Best streak"}</th>
						<th scope="col" className="py-2 pl-2 pr-5 text-right font-normal">Time per card</th>
					</tr>
				</thead>
				<tbody>
					{order.map((index) => {
						const player = stats[index];
						const out = outText(race?.seats[index]);
						return (
						// The index is a fine key here: the list never changes order.
						<tr key={index} className={`border-t border-border ${race && index === race.mine ? "bg-muted/60" : ""}`}>
							{race && <td className="py-2.5 pl-5 text-left tabular-nums text-muted-foreground">{placeOf(index)}</td>}
							<th scope="row" className="max-w-32 break-words py-2.5 pl-5 pr-2 text-left font-medium">
								{race && index === race.mine ? "You" : names[index]}
								{out && <span className="block text-xs font-normal text-muted-foreground">{out}</span>}
							</th>
							<td className="px-2 text-right font-semibold tabular-nums">{race ? lengthOf(race.seats[index]) : player.placed}</td>
							<td className="px-2 text-right font-semibold tabular-nums">{player.missed}</td>
							<td className="px-2 text-right font-semibold tabular-nums">{race ? player.stolen ?? 0 : player.bestStreak}</td>
							<td className="pl-2 pr-5 text-right font-semibold tabular-nums whitespace-nowrap">{formatSeconds(player.secondsPerCard)}</td>
						</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}
