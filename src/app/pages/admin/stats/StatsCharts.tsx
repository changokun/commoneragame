/**
 * The charts on the admin usage-stats page. Each one is a small component
 * that only renders what it's given; the reshaping lives in statsData.ts.
 *
 * Built on Recharts through the shadcn `ChartContainer` (components/ui/chart),
 * which turns a ChartConfig's colours into CSS variables (--color-<key>) and
 * gives tooltips and legends the app's styling. Colours are theme tokens
 * (--stats-*, --heat-* in styles/theme.css), so dark mode just works.
 *
 * Every chart also has a "Show data" table under it: some series colours are
 * low-contrast on white, and a table is the accessible way to read exact values.
 */
import { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card } from "../../../components/ui/card";
import {
	ChartConfig,
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
} from "../../../components/ui/chart";
import { ContributionDay, DayGroups, heatLevel, WEEKDAY_LABELS } from "./statsData";

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

interface ChartCardProps {
	title: string;
	/** One line saying what the chart answers */
	description?: string;
	children: ReactNode;
	/** The same numbers as a table, shown on request */
	table?: ReactNode;
}

/** A titled card holding one chart, with its data table folded away below. */
export function ChartCard({ title, description, children, table }: ChartCardProps) {
	return (
		<Card className="p-5 gap-3">
			<div>
				<h2 className="text-base font-semibold">{title}</h2>
				{description && <p className="text-sm text-muted-foreground">{description}</p>}
			</div>
			{children}
			{table && (
				// <details>: a native disclosure, keyboard and screen-reader friendly for free
				<details className="text-sm">
					<summary className="cursor-pointer text-muted-foreground">Show data</summary>
					<div className="mt-2 max-h-72 overflow-auto">{table}</div>
				</details>
			)}
		</Card>
	);
}

interface SimpleTableProps {
	headers: string[];
	rows: (string | number)[][];
}

/** A plain data table for the "Show data" folds. Numbers align right. */
export function SimpleTable({ headers, rows }: SimpleTableProps) {
	return (
		<table className="w-full text-sm tabular-nums">
			<thead>
				<tr className="border-b border-border text-muted-foreground">
					{headers.map((h, i) => (
						<th key={h} scope="col" className={`py-1 pr-3 font-medium ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row, r) => (
					<tr key={r} className="border-b border-border/50">
						{row.map((cell, i) => (
							<td key={i} className={`py-1 pr-3 ${i === 0 ? "text-left" : "text-right"}`}>{cell}</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}

/** Shown instead of a chart when the range has nothing to plot. */
export function EmptyChart({ children = "No games in this range yet." }: { children?: ReactNode }) {
	return <p className="text-sm text-muted-foreground py-8 text-center">{children}</p>;
}

// ---------------------------------------------------------------------------
// Stacked bars per day: games by outcome, contributed events by status
// ---------------------------------------------------------------------------

// The stacking order (bottom to top) and colour of each outcome group.
// Fixed order: a series keeps its colour whatever the date range.
const OUTCOME_CONFIG = {
	won: { label: "Won", color: "var(--stats-1)" },
	outOfHearts: { label: "Out of hearts", color: "var(--stats-2)" },
	surrender: { label: "Gave up", color: "var(--stats-3)" },
	abandoned: { label: "Abandoned", color: "var(--stats-4)" },
	other: { label: "Playing / unknown", color: "var(--stats-other)" },
} satisfies ChartConfig;

// Contributed events by their status now. Same rule: fixed order and colours.
const CONTRIBUTION_CONFIG = {
	published: { label: "Published", color: "var(--stats-1)" },
	pending: { label: "Waiting", color: "var(--stats-2)" },
	rejected: { label: "Rejected", color: "var(--stats-3)" },
} satisfies ChartConfig;

/** "2026-12-15" -> "Dec 15", read as a calendar date (no timezone shift). */
function shortDate(isoDay: string): string {
	return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

interface StackedDaysChartProps {
	/** One entry per day: its date, and a count for each key in `config` */
	days: { date: string }[];
	/** The series, bottom of the stack first */
	config: ChartConfig;
}

/**
 * Stacked bars, one per day, with a legend and a tooltip.
 * The thin surface-coloured stroke separates the stacked segments.
 */
function StackedDaysChart({ days, config }: StackedDaysChartProps) {
	const keys = Object.keys(config);
	return (
		<ChartContainer config={config} className="aspect-auto h-64 w-full">
			<BarChart data={days} margin={{ left: -16, right: 8 }}>
				<CartesianGrid vertical={false} />
				<XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={24} />
				<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
				<ChartTooltip content={<ChartTooltipContent labelFormatter={(value) => shortDate(String(value))} />} />
				<ChartLegend content={<ChartLegendContent />} />
				{keys.map((key, i) => (
					<Bar
						key={key}
						dataKey={key}
						stackId="day"
						fill={`var(--color-${key})`}
						stroke="var(--card)"
						strokeWidth={1}
						// round only the top of the stack
						radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0}
						maxBarSize={32}
					/>
				))}
			</BarChart>
		</ChartContainer>
	);
}

/** Each day's games, split by how they ended. */
export function OutcomesPerDayChart({ days }: { days: DayGroups[] }) {
	return <StackedDaysChart days={days} config={OUTCOME_CONFIG} />;
}

/** Each day's contributed events, split by their status now. */
export function ContributionsPerDayChart({ days }: { days: ContributionDay[] }) {
	return <StackedDaysChart days={days} config={CONTRIBUTION_CONFIG} />;
}

/**
 * Per-day numbers as table rows, for "Show data".
 * <K extends string>: K stands for the config's own keys, so TypeScript checks
 * that every day really has a number for each series.
 */
function daysTable<K extends string>(days: ({ date: string } & Record<K, number>)[], config: Record<K, { label: string }>): SimpleTableProps {
	const keys = Object.keys(config) as K[];
	return {
		headers: ["Day", ...keys.map((k) => config[k].label)],
		rows: days.map((d) => [shortDate(d.date), ...keys.map((k) => d[k])]),
	};
}

export const outcomeTable = (days: DayGroups[]) => daysTable(days, OUTCOME_CONFIG);
export const contributionTable = (days: ContributionDay[]) => daysTable(days, CONTRIBUTION_CONFIG);

// ---------------------------------------------------------------------------
// One-series bar chart (histograms: length, mistakes, drop-off...)
// ---------------------------------------------------------------------------

interface CountBarsProps<T> {
	data: T[];
	/** The field holding the bar's label (x axis) */
	labelKey: keyof T & string;
	/** The field holding the count (bar height) */
	valueKey: keyof T & string;
	/** What one count is, for the tooltip ("games") */
	valueLabel: string;
}

/** A single-series bar chart. One series needs no legend; the card title names it. */
export function CountBars<T>({ data, labelKey, valueKey, valueLabel }: CountBarsProps<T>) {
	const config = { [valueKey]: { label: valueLabel, color: "var(--stats-1)" } } satisfies ChartConfig;
	return (
		<ChartContainer config={config} className="aspect-auto h-48 w-full">
			<BarChart data={data as object[]} margin={{ left: -16, right: 8 }}>
				<CartesianGrid vertical={false} />
				<XAxis dataKey={labelKey} tickLine={false} axisLine={false} interval={0} />
				<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
				<ChartTooltip content={<ChartTooltipContent hideIndicator />} />
				<Bar dataKey={valueKey} fill={`var(--color-${valueKey})`} radius={[4, 4, 0, 0]} maxBarSize={40} />
			</BarChart>
		</ChartContainer>
	);
}

// ---------------------------------------------------------------------------
// When people play: weekday x hour heatmap
// ---------------------------------------------------------------------------

/**
 * A 7 x 24 grid of cells shaded by how many games started then, in each
 * player's local time. Plain CSS grid rather than Recharts: it's just
 * coloured squares, and each cell's title gives the exact count on hover.
 * The grid is aria-hidden; the "Show data" table carries the numbers for
 * screen readers.
 */
export function TimeOfDayHeatmap({ grid }: { grid: number[][] }) {
	const max = Math.max(0, ...grid.flat());
	const hourLabel = (h: number) => (h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`);
	return (
		<div className="overflow-x-auto">
			<div
				aria-hidden="true"
				className="grid gap-[2px] min-w-[560px] text-[10px] text-muted-foreground"
				// 1 label column + 24 hour columns
				style={{ gridTemplateColumns: "2.5rem repeat(24, minmax(0, 1fr))" }}
			>
				<span />
				{Array.from({ length: 24 }, (_, h) => (
					<span key={h} className="text-center">{h % 3 === 0 ? hourLabel(h) : ""}</span>
				))}
				{grid.map((row, d) => (
					<HeatRow key={d} label={WEEKDAY_LABELS[d]} row={row} max={max} />
				))}
			</div>
			<div aria-hidden="true" className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
				<span>Fewer</span>
				{[0, 1, 2, 3, 4, 5].map((level) => (
					<span key={level} className="size-3 rounded-sm" style={{ background: heatColor(level) }} />
				))}
				<span>More games</span>
			</div>
		</div>
	);
}

/** The fill for a heat level: 0 is the empty muted cell, 1–5 the blue ramp. */
function heatColor(level: number): string {
	return level === 0 ? "var(--muted)" : `var(--heat-${level})`;
}

function HeatRow({ label, row, max }: { label: string; row: number[]; max: number }) {
	return (
		<>
			<span className="self-center">{label}</span>
			{row.map((count, h) => (
				<span
					key={h}
					className="aspect-square rounded-sm"
					style={{ background: heatColor(heatLevel(count, max)) }}
					title={`${label} ${h}:00–${h + 1}:00 · ${count} game${count === 1 ? "" : "s"}`}
				/>
			))}
		</>
	);
}

/** The heatmap as a table (rows = weekdays, only hours with games). */
export function heatmapTable(grid: number[][]): SimpleTableProps {
	const rows: (string | number)[][] = [];
	grid.forEach((row, d) => row.forEach((count, h) => {
		if (count > 0) rows.push([`${WEEKDAY_LABELS[d]} ${String(h).padStart(2, "0")}:00`, count]);
	}));
	return { headers: ["Day and hour (player's time)", "Games"], rows };
}
