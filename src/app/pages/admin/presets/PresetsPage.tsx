/**
 * Admin presets list (/admin/presets): the ready-made setups in the New Game
 * page's topic list, in the order players see them. Rows link to the editor
 * (EditPresetPage); the arrows change the order.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, Loader2, Plus } from "lucide-react";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { difficultyRangeLabel, MIN_EVENTS_TO_PLAY } from "../../../game/presets";
import { AdminPreset, countPresetEvents, listPresets, reorderPresets } from "../../../services/adminPresets";

const message = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.");

/** "4000 BCE to today · Elementary to Secondary · Europe · Mistakes can be fixed" */
function summary(preset: AdminPreset): string {
	const parts = [
		`${preset.beginningFrom || "The beginning of time"} to ${preset.upThrough || "today"}`,
		difficultyRangeLabel([preset.difficultyMin, preset.difficultyMax]),
		preset.tagNames.length ? preset.tagNames.join(", ") : "All topics",
	];
	if (preset.mistakeMode) parts.push(preset.mistakeMode === "fixable" ? "Mistakes can be fixed" : "Mistakes are permanent");
	return parts.join(" · ");
}

export function PresetsPage() {
	// null = still loading.
	const [presets, setPresets] = useState<AdminPreset[] | null>(null);
	// Events each preset offers, by preset id; filled in after the list shows.
	const [counts, setCounts] = useState<Record<string, number>>({});
	const [isMoving, setIsMoving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// Read out after a move, since the row's new place is only visible.
	const [announcement, setAnnouncement] = useState("");

	// useEffect: load the list once, then count each preset's events. `active`
	// drops answers that arrive after the page has gone.
	useEffect(() => {
		let active = true;
		(async () => {
			try {
				const list = await listPresets();
				if (!active) return;
				setPresets(list);
				list.forEach((preset) => {
					countPresetEvents(preset)
						.then((count) => active && setCounts((prev) => ({ ...prev, [preset._id]: count })))
						.catch(() => {}); // the count is a hint; the list works without it
				});
			} catch (err) {
				if (active) setError(message(err));
			}
		})();
		return () => { active = false; };
	}, []);

	/** Swap a preset with its neighbour, and save the new order. */
	const move = async (index: number, by: -1 | 1) => {
		if (!presets) return;
		const before = presets;
		const next = [...presets];
		[next[index], next[index + by]] = [next[index + by], next[index]];
		setPresets(next); // show it at once; put it back if saving fails
		setIsMoving(true);
		setError(null);
		try {
			setPresets(await reorderPresets(next.map((p) => p._id)));
			setAnnouncement(`${before[index].name} is now number ${index + by + 1} of ${next.length}.`);
		} catch (err) {
			setPresets(before);
			setError(message(err));
		} finally {
			setIsMoving(false);
		}
	};

	return (
		<div className="max-w-4xl mx-auto p-8 space-y-6">
			<div>
				<Link to="/admin" className="text-sm text-muted-foreground hover:underline">← Admin</Link>
				<div className="flex flex-wrap items-center justify-between gap-4 mt-2">
					<h1 className="text-3xl font-bold">Presets</h1>
					<Button asChild>
						<Link to="/admin/presets/new">
							<Plus aria-hidden="true" />
							Add a preset
						</Link>
					</Button>
				</div>
				<p className="text-muted-foreground mt-1">
					The ready-made games on the New Game page, in this order. The default is chosen when the page opens.
				</p>
			</div>

			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}
			<p role="status" className="sr-only">{announcement}</p>

			{presets === null ? (
				!error && <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading presets" />
			) : (
				<Card className="p-0">
					<ul className="divide-y">
						{presets.map((preset, index) => {
							const count = counts[preset._id];
							return (
								<li key={preset._id} className="flex items-center gap-4 p-4">
									<div className="flex flex-col">
										{/* aria-disabled, not disabled, while saving: a disabled button
										    loses keyboard focus, so you couldn't press it twice in a row. */}
										<Button
											variant="ghost" size="icon" className="size-7"
											aria-label={`Move ${preset.name} up`}
											disabled={index === 0}
											aria-disabled={isMoving}
											onClick={() => !isMoving && move(index, -1)}
										>
											<ArrowUp aria-hidden="true" />
										</Button>
										<Button
											variant="ghost" size="icon" className="size-7"
											aria-label={`Move ${preset.name} down`}
											disabled={index === presets.length - 1}
											aria-disabled={isMoving}
											onClick={() => !isMoving && move(index, 1)}
										>
											<ArrowDown aria-hidden="true" />
										</Button>
									</div>
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<Link to={`/admin/presets/edit/${preset._id}`} className="font-medium hover:underline">{preset.name}</Link>
											{preset.isDefault && <Badge>Default</Badge>}
											{preset.hidden && <Badge variant="outline">Hidden</Badge>}
										</div>
										<p className="text-sm text-muted-foreground">{summary(preset)}</p>
										{count !== undefined && count < MIN_EVENTS_TO_PLAY && (
											<p className="text-sm text-destructive">Too few events to play: a game needs {MIN_EVENTS_TO_PLAY}.</p>
										)}
									</div>
									<span className="text-sm text-muted-foreground tabular-nums whitespace-nowrap">
										{count === undefined ? "…" : `${count} ${count === 1 ? "event" : "events"}`}
									</span>
								</li>
							);
						})}
					</ul>
				</Card>
			)}
			<p className="text-xs text-muted-foreground">
				Event counts are published events that match the preset.
			</p>
		</div>
	);
}
