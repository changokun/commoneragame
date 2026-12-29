/**
 * Admin tags list (/admin/tags): every tag with its type, place in the tree and
 * counts. It can be narrowed to the tags under one tag, searched, sorted and
 * grouped. The rules are in tagTree.ts.
 *
 * What the list shows is kept in the address (?under=...&sort=...), not in
 * React state, so the browser's Back button steps back out of a tag and a
 * reload keeps the view.
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigationType, useSearchParams } from "react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Plus } from "lucide-react";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Checkbox } from "../../../components/ui/checkbox";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { type AdminTag, listTags } from "../../../services/adminTags";
import { AddTagForm } from "./AddTagForm";
import {
	buildTagRows, filterTagRows, groupTagRows, NO_PARENT, pathLabel, sortTagRows,
	type TagGrouping, type TagSort, typeLabel,
} from "./tagTree";

const COLUMNS: { sort: TagSort; label: string; isCount: boolean }[] = [
	{ sort: "name", label: "Name", isCount: false },
	{ sort: "type", label: "Type", isCount: false },
	{ sort: "parents", label: "Parents", isCount: true },
	{ sort: "children", label: "Children", isCount: true },
	{ sort: "under", label: "All under it", isCount: true },
];

const GROUPINGS: { value: TagGrouping; label: string }[] = [
	{ value: "none", label: "None" },
	{ value: "type", label: "Type" },
	{ value: "parent", label: "Parent" },
];

const countLabel = (count: number) => `${count} ${count === 1 ? "tag" : "tags"}`;

interface ChoiceButtonProps {
	isChosen: boolean;
	onClick: () => void;
	children: React.ReactNode;
}

/** One of a row of choices. aria-pressed tells screen readers which is on. */
function ChoiceButton({ isChosen, onClick, children }: ChoiceButtonProps) {
	return (
		<Button size="sm" variant={isChosen ? "default" : "outline"} aria-pressed={isChosen} onClick={onClick}>
			{children}
		</Button>
	);
}

export function TagsPage() {
	// null = still loading.
	const [tags, setTags] = useState<AdminTag[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	// Whether the "Add tag" form is open. It takes the button's place.
	const [isAdding, setIsAdding] = useState(false);

	// useSearchParams: like useState, but the values live in the address.
	const [params, setParams] = useSearchParams();
	const under = params.get("under");
	const directOnly = params.get("direct") === "1";
	// Anything unknown in the address falls back to the default.
	const sort = COLUMNS.find((column) => column.sort === params.get("sort"))?.sort ?? "name";
	const descending = params.get("dir") === "desc";
	const grouping = GROUPINGS.find((choice) => choice.value === params.get("group"))?.value ?? "none";

	// The search text also has its own state: the router updates the address a
	// moment late, which would make the cursor jump while typing.
	const [search, setSearch] = useState(params.get("q") ?? "");
	const location = useLocation();
	const navigationType = useNavigationType();

	// useEffect: when Back or Forward ("POP") changes the address, copy its
	// search text into the field. Our own changes already set both.
	useEffect(() => {
		if (navigationType === "POP") setSearch(new URLSearchParams(location.search).get("q") ?? "");
	}, [location.key, location.search, navigationType]);

	// useEffect: load the tags once. `active` drops an answer that arrives
	// after the page has gone.
	useEffect(() => {
		let active = true;
		listTags()
			.then((list) => active && setTags(list))
			.catch((err) => active && setError(err instanceof Error ? err.message : "Something went wrong."));
		return () => { active = false; };
	}, []);

	// useMemo: work out the tree again only when the tags change, not on every
	// letter typed in the search field.
	const rows = useMemo(() => buildTagRows(tags ?? []), [tags]);

	/**
	 * Change some of the address's values; null removes one. `replace` leaves no
	 * step for the Back button, for small changes like typing and sorting.
	 */
	const update = (changes: Record<string, string | null>, replace = true) => {
		setParams((previous) => {
			const next = new URLSearchParams(previous);
			for (const [key, value] of Object.entries(changes)) {
				if (value === null) next.delete(key);
				else next.set(key, value);
			}
			return next;
		}, { replace });
	};

	/** Show the tags under one tag. The search is cleared, or it could hide them. */
	const showUnder = (id: string | null) => {
		setSearch("");
		update({ under: id, q: null }, false);
		window.scrollTo(0, 0); // the button may be far down a list that's now much shorter
	};

	/** Sort by a column; choosing it again turns it around. Counts start with the highest. */
	const sortBy = (column: (typeof COLUMNS)[number]) => {
		const nextDescending = column.sort === sort ? !descending : column.isCount;
		update({ sort: column.sort, dir: nextDescending ? "desc" : null });
	};

	if (error) return (
		<div className="max-w-5xl mx-auto p-8 space-y-4">
			<h1 className="text-3xl font-bold">Tags</h1>
			<Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
			<Button onClick={() => window.location.reload()}>Retry</Button>
		</div>
	);

	const roots = rows.filter((row) => !row.tag.parent);
	const focus = rows.find((row) => row.tag._id === under);
	// The top tag of the line being shown, so its button stays on further down.
	const focusRootId = focus && (focus.ancestors[0] ?? focus.tag)._id;
	const shown = sortTagRows(filterTagRows(rows, { under, directOnly, search }), sort, descending);
	const groups = groupTagRows(shown, grouping);

	return (
		<div className="max-w-5xl mx-auto p-8 space-y-6">
			<div>
				<Link to="/admin" className="text-sm text-muted-foreground hover:underline">← Admin</Link>
				<div className="flex flex-wrap items-center justify-between gap-4 mt-2">
					<h1 className="text-3xl font-bold">Tags</h1>
					{!isAdding && (
						<Button onClick={() => setIsAdding(true)}>
							<Plus aria-hidden="true" />
							Add tag
						</Button>
					)}
				</div>
			</div>
			{isAdding && <AddTagForm onCancel={() => setIsAdding(false)} />}

			{tags === null ? (
				<Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading tags" />
			) : (
				<>
					<div className="space-y-4">
						<Input
							type="search"
							aria-label="Search names and aliases"
							placeholder="Search names and aliases"
							value={search}
							onChange={(e) => {
								setSearch(e.target.value);
								update({ q: e.target.value || null });
							}}
						/>
						<div className="flex flex-wrap gap-x-8 gap-y-4">
							<div role="group" aria-label="Show" className="flex flex-wrap items-center gap-2">
								<span className="text-sm font-medium">Show</span>
								<ChoiceButton isChosen={!under} onClick={() => showUnder(null)}>All ({rows.length})</ChoiceButton>
								{/* One button per tag at the top that has tags under it: Geographic, Topic */}
								{roots.filter((row) => row.childCount > 0).map((row) => (
									<ChoiceButton key={row.tag._id} isChosen={focusRootId === row.tag._id} onClick={() => showUnder(row.tag._id)}>
										{row.tag.name} ({row.descendantCount})
									</ChoiceButton>
								))}
								<ChoiceButton isChosen={under === NO_PARENT} onClick={() => showUnder(NO_PARENT)}>No parent ({roots.length})</ChoiceButton>
							</div>
							<div role="group" aria-label="Group by" className="flex flex-wrap items-center gap-2">
								<span className="text-sm font-medium">Group by</span>
								{GROUPINGS.map(({ value, label }) => (
									<ChoiceButton key={value} isChosen={grouping === value} onClick={() => update({ group: value === "none" ? null : value })}>
										{label}
									</ChoiceButton>
								))}
							</div>
						</div>
					</div>

					{focus && (
						<div className="flex flex-wrap items-center justify-between gap-4">
							{/* The way back up: each tag above is a button */}
							<nav aria-label="Tags above" className="flex flex-wrap items-center gap-1 text-sm">
								{focus.ancestors.map((tag) => (
									<span key={tag._id} className="flex items-center gap-1">
										<Button variant="link" size="sm" className="px-1 underline" onClick={() => showUnder(tag._id)}>{tag.name}</Button>
										<span aria-hidden="true">›</span>
									</span>
								))}
								<span className="px-1 font-medium" aria-current="true">{focus.tag.name}</span>
							</nav>
							<div className="flex items-center gap-2">
								<Checkbox
									id="direct-only"
									checked={directOnly}
									onCheckedChange={(checked) => update({ direct: checked === true ? "1" : null })}
								/>
								<Label htmlFor="direct-only">Direct children only</Label>
							</div>
						</div>
					)}

					{/* role="status": read out when it changes, for people who can't see the list shrink */}
					<p role="status" className="text-sm text-muted-foreground">
						{countLabel(shown.length)}{focus && ` under ${focus.tag.name}`}
					</p>

					{shown.length > 0 && (
						<Card className="p-0 overflow-hidden">
							<Table>
								<TableHeader>
									<TableRow>
										{COLUMNS.map((column) => {
											const isSorted = column.sort === sort;
											const Icon = !isSorted ? ArrowUpDown : descending ? ArrowDown : ArrowUp;
											return (
												<TableHead
													key={column.sort}
													aria-sort={isSorted ? (descending ? "descending" : "ascending") : undefined}
													className={column.isCount ? "text-right" : undefined}
												>
													<Button variant="ghost" size="sm" className="px-2" onClick={() => sortBy(column)}>
														{column.label}
														<Icon aria-hidden="true" className={isSorted ? undefined : "opacity-40"} />
													</Button>
												</TableHead>
											);
										})}
									</TableRow>
								</TableHeader>
								{/* A <tbody> per group: that's how HTML ties a heading to its rows */}
								{groups.map((group) => (
									<TableBody key={group.label} className="border-b last:border-b-0">
										{group.label && (
											<TableRow className="bg-muted hover:bg-muted">
												<th scope="rowgroup" colSpan={COLUMNS.length} className="px-4 py-2 text-left font-medium">
													{group.label} <span className="font-normal text-muted-foreground">({group.rows.length})</span>
												</th>
											</TableRow>
										)}
										{group.rows.map((row) => (
											<TableRow key={row.tag._id}>
												<TableCell className="px-4 whitespace-normal">
													<Link
														to={`/admin/tags/edit/${row.tag._id}`}
														state={{ tagsSearch: location.search }}
														className="font-medium hover:underline"
													>
														{row.tag.name}
													</Link>
													{/* Grouped by parent, the heading already says this */}
													{grouping !== "parent" && row.ancestors.length > 0 && (
														<p className="text-xs text-muted-foreground">{pathLabel(row)}</p>
													)}
												</TableCell>
												<TableCell className="px-4">
													<Badge variant={typeLabel(row) === "Topic" ? "default" : "outline"}>{typeLabel(row)}</Badge>
												</TableCell>
												<TableCell className="px-4 text-right tabular-nums">{row.ancestors.length}</TableCell>
												<TableCell className="px-4 text-right tabular-nums">{row.childCount}</TableCell>
												<TableCell className="px-4 text-right tabular-nums">
													{row.descendantCount > 0 ? (
														<Button
															variant="outline" size="sm"
															aria-label={`Show the ${countLabel(row.descendantCount)} under ${row.tag.name}`}
															onClick={() => showUnder(row.tag._id)}
														>
															Show {row.descendantCount}
														</Button>
													) : 0}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								))}
							</Table>
						</Card>
					)}
				</>
			)}
		</div>
	);
}
