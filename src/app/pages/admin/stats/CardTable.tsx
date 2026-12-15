/**
 * The per-card table on the usage-stats page: which events are hard, easy,
 * liked or flagged.
 *
 * Misses are shown per try, as the admin asked: a miss on the 1st try, on the
 * 2nd try, and on the 3rd or later each mean more than the last. Each rate is
 * misses ÷ tries at that attempt, with the number of tries beside it, so a
 * "100%" from a single try is easy to spot.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Button } from "../../../components/ui/button";
import { DIFFICULTY_LABELS } from "../../../constants";
import { CardSort, CardStat, sortCards } from "./statsData";

/** A sortable column: what it sorts by, its header, and a tooltip saying what it means. */
const SORTABLE: { sort: CardSort; label: string; hint: string }[] = [
	{ sort: "draws", label: "Draws", hint: "Times the card was drawn from the deck" },
	{ sort: "miss1", label: "Miss, 1st try", hint: "Share of first tries that were wrong (number of first tries)" },
	{ sort: "miss2", label: "Miss, 2nd try", hint: "Share of second tries that were wrong (number of second tries)" },
	{ sort: "miss3", label: "Miss, 3rd+ try", hint: "Share of third and later tries that were wrong (number of tries)" },
	{ sort: "missYears", label: "Typical miss", hint: "Median distance of wrong guesses, in years (and gaps)" },
	{ sort: "favorites", label: "Favourites", hint: "Hearts given in this range" },
	{ sort: "flags", label: "Flags", hint: "Flags given in this range; hover the number for the reasons" },
];

/** How many rows show before "Show all". */
const PAGE = 50;

interface CardTableProps {
	cards: CardStat[];
}

/** "62% (13)": the rate and how many tries it's out of, or a dash. */
function rateCell(rate: number | null, tries: number): string {
	return rate === null ? "–" : `${Math.round(rate)}% (${tries})`;
}

/** The flag reasons as one line for the hover title: "difficult 3, confusing 1". */
function flagReasons(flags: Record<string, number>): string {
	return Object.entries(flags).map(([reason, n]) => `${reason} ${n}`).join(", ");
}

/**
 * Sortable table of every card in the range.
 * useState holds the sort column, the minimum draws and whether all rows
 * show; useMemo re-sorts only when one of those (or the data) changes.
 */
export function CardTable({ cards }: CardTableProps) {
	const [sort, setSort] = useState<CardSort>("miss1");
	const [minDraws, setMinDraws] = useState(5);
	const [showAll, setShowAll] = useState(false);

	const sorted = useMemo(() => sortCards(cards, sort, minDraws), [cards, sort, minDraws]);
	const visible = showAll ? sorted : sorted.slice(0, PAGE);

	return (
		<Card className="p-5 gap-3">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 className="text-base font-semibold">Cards</h2>
					<p className="text-sm text-muted-foreground">
						Which events are hard, easy, liked or flagged. Click a column to sort, highest first.
					</p>
				</div>
				<div className="flex items-center gap-2">
					<Label htmlFor="min-draws" className="text-sm">Minimum draws</Label>
					<Input
						id="min-draws"
						type="number"
						min={0}
						className="w-20"
						value={minDraws}
						onChange={(e) => setMinDraws(Math.max(0, Number(e.target.value) || 0))}
					/>
				</div>
			</div>

			{sorted.length === 0 ? (
				<p className="text-sm text-muted-foreground py-6 text-center">
					No cards with at least {minDraws} draws in this range. Lower the minimum to see more.
				</p>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-sm tabular-nums">
						<thead>
							<tr className="border-b border-border text-muted-foreground">
								<th scope="col" className="py-2 pr-3 text-left font-medium">Event</th>
								<th scope="col" className="py-2 pr-3 text-left font-medium" title="The difficulty an admin set for the event">Rated</th>
								{SORTABLE.map((col) => (
									<th
										key={col.sort}
										scope="col"
										className="py-2 pr-3 text-right font-medium whitespace-nowrap"
										// aria-sort tells screen readers which column the table is sorted by
										aria-sort={sort === col.sort ? "descending" : "none"}
									>
										<button
											type="button"
											title={col.hint}
											onClick={() => setSort(col.sort)}
											className={`hover:text-foreground ${sort === col.sort ? "text-foreground font-semibold" : ""}`}
										>
											{col.label}{sort === col.sort ? " ↓" : ""}
										</button>
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{visible.map((c) => (
								<tr key={c.eventId} className="border-b border-border/50 hover:bg-muted/50">
									<td className="py-2 pr-3 max-w-[280px] truncate">
										<Link to={`/admin/events/edit/${c.eventId}`} className="hover:underline" title={c.title}>
											{c.title}
										</Link>
									</td>
									<td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
										{c.adminDifficulty !== null
											? DIFFICULTY_LABELS[c.adminDifficulty as keyof typeof DIFFICULTY_LABELS] ?? c.adminDifficulty
											: "–"}
									</td>
									<td className="py-2 pr-3 text-right">{c.draws}</td>
									<td className="py-2 pr-3 text-right whitespace-nowrap">{rateCell(c.missRates[0], c.tries[0])}</td>
									<td className="py-2 pr-3 text-right whitespace-nowrap">{rateCell(c.missRates[1], c.tries[1])}</td>
									<td className="py-2 pr-3 text-right whitespace-nowrap">{rateCell(c.missRates[2], c.tries[2])}</td>
									<td className="py-2 pr-3 text-right whitespace-nowrap">
										{c.medianMissYears === null
											? "–"
											: `${Math.round(c.medianMissYears).toLocaleString()} yr${c.medianMissGaps !== null ? ` (${c.medianMissGaps} gaps)` : ""}`}
									</td>
									<td className="py-2 pr-3 text-right">{c.favorites || "–"}</td>
									<td className="py-2 pr-3 text-right" title={flagReasons(c.flags) || undefined}>{c.flagCount || "–"}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			{sorted.length > PAGE && (
				<Button variant="outline" size="sm" className="self-start" onClick={() => setShowAll(!showAll)}>
					{showAll ? `Show the first ${PAGE}` : `Show all ${sorted.length}`}
				</Button>
			)}
		</Card>
	);
}
