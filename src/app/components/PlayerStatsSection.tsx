import { useEffect, useState } from "react";
import { Card } from "./ui/card";
import { AccountError } from "../services/account";
import { getMyStats, type PlayerStats } from "../services/myGames";

/** "67%", or a dash when there's nothing to measure yet. */
const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

/**
 * PlayerStatsSection: the signed-in player's own results, on the account page.
 * Only the player sees them.
 */
export function PlayerStatsSection() {
	// undefined = still loading, null = couldn't load
	const [stats, setStats] = useState<PlayerStats | null | undefined>(undefined);
	// An API from before this feature answers 404: then show no section at all.
	const [isMissing, setIsMissing] = useState(false);

	// useEffect with []: load once, when the page opens. `ignore` drops an answer
	// that comes after the page closed.
	useEffect(() => {
		let ignore = false;
		getMyStats()
			.then((loaded) => { if (!ignore) setStats(loaded); })
			.catch((err) => {
				if (ignore) return;
				if (err instanceof AccountError && err.status === 404) setIsMissing(true);
				setStats(null);
			});
		return () => { ignore = true; };
	}, []);

	if (isMissing) return null;

	// The numbers in the order they're shown.
	const items = stats && [
		{ label: "Games played", value: String(stats.played) },
		{ label: "Games won", value: `${stats.won} (${percent(stats.winRate)})` },
		{ label: "Right on the first try", value: percent(stats.accuracy) },
		{ label: "Winning streak", value: String(stats.currentStreak) },
		{ label: "Longest streak", value: String(stats.longestStreak) },
	];

	return (
		<Card className="p-6">
			<section aria-labelledby="your-results-heading" className="space-y-4">
				<div className="space-y-1">
					<h2 id="your-results-heading" className="text-xl font-medium">Your results</h2>
					<p className="text-sm text-muted-foreground">Only you can see these. Giving up counts as a loss; unfinished games don’t count.</p>
				</div>
				{stats === undefined && <p className="text-sm text-muted-foreground">Loading…</p>}
				{stats === null && <p className="text-sm text-muted-foreground">We couldn’t load your results. Please try again later.</p>}
				{stats?.played === 0 && <p className="text-sm">Finish a game while you’re signed in, and your results appear here.</p>}
				{/* <dl> is HTML's list of names and values; screen readers read each pair together. */}
				{items && stats.played > 0 && (
					<dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
						{items.map(({ label, value }) => (
							<div key={label}>
								<dt className="text-sm text-muted-foreground">{label}</dt>
								<dd className="text-xl font-medium">{value}</dd>
							</div>
						))}
					</dl>
				)}
			</section>
		</Card>
	);
}
