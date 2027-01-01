import { formatSeconds } from "../utils";
import type { SeatStats } from "../types";

interface PlayerStatsProps {
	/** Everybody who played, in turn order */
	names: string[];
	/** What each of them did, in the same order */
	stats: SeatStats[];
}

/**
 * PlayerStats: the end screen's table of what each player did. In turn order and
 * without a ranking, because the players won or lost together.
 */
export function PlayerStats({ names, stats }: PlayerStatsProps) {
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
						<th scope="col" className="py-2 pl-5 pr-2 text-left font-normal">Player</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">Placed</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">Missed</th>
						<th scope="col" className="px-2 py-2 text-right font-normal">Best streak</th>
						<th scope="col" className="py-2 pl-2 pr-5 text-right font-normal">Time per card</th>
					</tr>
				</thead>
				<tbody>
					{stats.map((player, index) => (
						// The index is a fine key here: the list never changes order.
						<tr key={index} className="border-t border-border">
							<th scope="row" className="max-w-32 break-words py-2.5 pl-5 pr-2 text-left font-medium">{names[index]}</th>
							<td className="px-2 text-right font-semibold tabular-nums">{player.placed}</td>
							<td className="px-2 text-right font-semibold tabular-nums">{player.missed}</td>
							<td className="px-2 text-right font-semibold tabular-nums">{player.bestStreak}</td>
							<td className="pl-2 pr-5 text-right font-semibold tabular-nums whitespace-nowrap">{formatSeconds(player.secondsPerCard)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
