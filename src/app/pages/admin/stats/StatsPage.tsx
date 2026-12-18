/**
 * Admin usage stats (/admin/stats): is the game being played, when, for how
 * long, how hard it is, and which cards are hard, liked or flagged.
 *
 * Data comes from GET /admin/stats (game-phase-api statsService). Only games
 * created since usage tracking shipped are counted, so the history starts
 * then. Games started in a browser an admin has logged in from are hidden
 * unless "Include my games" is on.
 *
 * Layout: filters in one row at the top, headline numbers, then charts, then
 * the card table. Each chart has a "Show data" table under it.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Loader2 } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Label } from "../../../components/ui/label";
import { Switch } from "../../../components/ui/switch";
import { adminFetch } from "../../../services/adminAuth";
import {
	ChartCard,
	ContributionsPerDayChart,
	contributionTable,
	CountBars,
	EmptyChart,
	heatmapTable,
	OutcomesPerDayChart,
	outcomeTable,
	SimpleTable,
	TimeOfDayHeatmap,
} from "./StatsCharts";
import { CardTable } from "./CardTable";
import { groupDay, percent, RANGE_OPTIONS, rangeFor, TopicStat, UsageStats } from "./statsData";

/** One headline number with its label and an optional second line. */
function StatTile({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
	return (
		<Card className="p-4 gap-1">
			<span className="text-sm text-muted-foreground">{label}</span>
			<span className="text-3xl font-semibold tabular-nums">{value}</span>
			{detail && <span className="text-xs text-muted-foreground">{detail}</span>}
		</Card>
	);
}

/** Rows for the tags / presets tables: games, finished and win rate. */
function topicRows(topics: TopicStat[]): (string | number)[][] {
	return topics.map((t) => [t.name, t.games, t.finished, percent(t.won, t.finished)]);
}

export function StatsPage() {
	// useState: the filters. Changing either refetches (see the useEffect below).
	const [days, setDays] = useState(30);
	const [includeInternal, setIncludeInternal] = useState(false);

	const [stats, setStats] = useState<UsageStats | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	// useEffect: fetch the stats whenever the range or the internal switch changes.
	// `cancelled` stops an older, slower response from overwriting a newer one
	// when the admin clicks through the ranges quickly.
	useEffect(() => {
		let cancelled = false;
		const { from, to } = rangeFor(days);
		const query = new URLSearchParams({ from, to, includeInternal: String(includeInternal) });
		setIsLoading(true);
		setError(null);
		(async () => {
			try {
				const response = await adminFetch(`/admin/stats?${query}`);
				if (!response.ok) throw new Error(`The stats request failed (${response.status}).`);
				const data: UsageStats = await response.json();
				if (!cancelled) setStats(data);
			} catch (err) {
				if (!cancelled) setError(err instanceof Error ? err.message : "The stats could not be loaded.");
			} finally {
				if (!cancelled) setIsLoading(false);
			}
		})();
		// The cleanup function runs before the next fetch (or on unmount).
		return () => { cancelled = true; };
	}, [days, includeInternal]);

	// useMemo: reshape the per-day counts only when new stats arrive.
	const dayGroups = useMemo(() => (stats ? stats.perDay.map(groupDay) : []), [stats]);

	const t = stats?.totals;
	const hasGames = Boolean(t && t.started > 0);

	const contributions = stats?.contributions;
	const hasContributions = Boolean(contributions?.perDay.some((d) => d.published + d.pending + d.rejected > 0));

	return (
		<div className="max-w-6xl mx-auto p-8 space-y-6">
			<div>
				<Link to="/admin" className="text-sm text-muted-foreground hover:underline">← Admin</Link>
				<h1 className="text-3xl font-bold mt-2">Usage stats</h1>
				<p className="text-muted-foreground mt-1">
					How the game is actually played. Counts games started since usage tracking began; times are each player's local time.
				</p>
			</div>

			{/* Filters: one row above everything they affect */}
			<div className="flex flex-wrap items-center gap-4">
				<div role="group" aria-label="Date range" className="flex gap-1">
					{RANGE_OPTIONS.map((option) => (
						<Button
							key={option.days}
							size="sm"
							variant={days === option.days ? "default" : "outline"}
							aria-pressed={days === option.days}
							onClick={() => setDays(option.days)}
						>
							{option.label}
						</Button>
					))}
				</div>
				<div className="flex items-center gap-2">
					<Switch id="include-internal" checked={includeInternal} onCheckedChange={setIncludeInternal} />
					<Label htmlFor="include-internal">Include my games</Label>
				</div>
				{isLoading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />}
			</div>

			{error && (
				<Card className="p-4 text-sm" role="alert">
					{error} The API needs the usage-stats update to answer this page.
				</Card>
			)}

			{stats && t && (
				<>
					{/* Headline numbers */}
					<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
						<StatTile label="Games started" value={t.started} detail={`${t.withMoves} with at least one move`} />
						<StatTile label="Finished" value={percent(t.finished, t.started)} detail={`${t.finished} games`} />
						<StatTile label="Won" value={percent(t.won, t.finished)} detail="of finished games" />
						<StatTile label="Abandoned" value={t.abandoned} detail={`no move for ${stats.settings.abandonHours} h`} />
						<StatTile label="Typical length" value={t.medianActiveMinutes !== null ? `${t.medianActiveMinutes} min` : "–"} detail="median active time" />
						<StatTile label="Deck placed" value={t.medianDeckPlacedPercent !== null ? `${Math.round(t.medianDeckPlacedPercent)}%` : "–"} detail="median, finished games" />
					</div>

					<ChartCard
						title="Games per day"
						description="Each day's games, by how they ended. Abandoned: no move for a day."
						table={<SimpleTable {...outcomeTable(dayGroups)} />}
					>
						{hasGames ? <OutcomesPerDayChart days={dayGroups} /> : <EmptyChart />}
					</ChartCard>

					<ChartCard
						title="When people play"
						description="Games started, by weekday and hour in the player's own time."
						table={<SimpleTable {...heatmapTable(stats.heatmap)} />}
					>
						{hasGames ? <TimeOfDayHeatmap grid={stats.heatmap} /> : <EmptyChart />}
					</ChartCard>

					<div className="grid md:grid-cols-2 gap-6">
						<ChartCard
							title="How long games last"
							description={`Active minutes of finished games (pauses over ${stats.settings.pauseMinutes} min not counted).`}
							table={<SimpleTable headers={["Minutes", "Games"]} rows={stats.durations.map((d) => [d.label, d.count])} />}
						>
							{t.finished ? <CountBars data={stats.durations} labelKey="label" valueKey="count" valueLabel="Games" /> : <EmptyChart>No finished games yet.</EmptyChart>}
						</ChartCard>

						<ChartCard
							title="Mistakes per game"
							description="Wrong placements in finished games (10 = 10 or more)."
							table={<SimpleTable headers={["Mistakes", "Games"]} rows={stats.mistakesPerGame.map((m) => [m.mistakes, m.count])} />}
						>
							{t.finished ? <CountBars data={stats.mistakesPerGame} labelKey="mistakes" valueKey="count" valueLabel="Games" /> : <EmptyChart>No finished games yet.</EmptyChart>}
						</ChartCard>

						<ChartCard
							title="Where hearts run out"
							description="Timeline length when a game was lost to mistakes."
							table={<SimpleTable headers={["Timeline length", "Games"]} rows={stats.heartsRanOutAt.map((h) => [h.timelineLength, h.count])} />}
						>
							{stats.heartsRanOutAt.length ? <CountBars data={stats.heartsRanOutAt} labelKey="timelineLength" valueKey="count" valueLabel="Games" /> : <EmptyChart>No games lost to mistakes.</EmptyChart>}
						</ChartCard>

						<ChartCard
							title="Where abandoned games stop"
							description="Moves made before the player left (20 = 20 or more)."
							table={<SimpleTable headers={["Moves", "Games"]} rows={stats.dropOff.map((d) => [d.moves, d.count])} />}
						>
							{stats.dropOff.length ? <CountBars data={stats.dropOff} labelKey="moves" valueKey="count" valueLabel="Games" /> : <EmptyChart>No abandoned games.</EmptyChart>}
						</ChartCard>
					</div>

					<CardTable cards={stats.cards} />

					{contributions && (
						<ChartCard
							title="Events submitted per day"
							description={`Events players sent in, by hand or through their AI, by status now. ${contributions.waitingForReview} waiting for review in all. Days are UTC.`}
							table={<SimpleTable {...contributionTable(contributions.perDay)} />}
						>
							{hasContributions ? <ContributionsPerDayChart days={contributions.perDay} /> : <EmptyChart>No events submitted in this range.</EmptyChart>}
						</ChartCard>
					)}

					{/* Settings and topics: small tables, no chart needed */}
					<div className="grid md:grid-cols-3 gap-6">
						<ChartCard title="By settings" description="Finished games and win rate per hearts and mistake mode.">
							<SimpleTable
								headers={["Hearts · mode", "Games", "Won"]}
								rows={stats.bySettings.map((s) => [`${s.hearts ?? "?"} · ${s.mistakeMode}`, s.games, percent(s.won, s.games)])}
							/>
						</ChartCard>
						<ChartCard title="Topics" description="Games per tag chosen at setup; win rate of finished games.">
							<SimpleTable headers={["Tag", "Games", "Finished", "Won"]} rows={topicRows(stats.tags)} />
						</ChartCard>
						<ChartCard title="Presets" description="How games were started; win rate of finished games.">
							<SimpleTable headers={["Preset", "Games", "Finished", "Won"]} rows={topicRows(stats.presets)} />
						</ChartCard>
					</div>
				</>
			)}
		</div>
	);
}
