/**
 * The admin tags list's rules, with no React: where each tag sits in the tree
 * of parents, and how the list is filtered, sorted and grouped.
 *
 * Every tag has at most one parent, and that parent can have a parent too:
 * Geographic > Europe > Western Europe > France. "Geographic" and "Topic" have
 * no parent, so the tag at the top of a tag's line says what type of tag it is.
 */
import type { AdminTag } from "../../../services/adminTags";

/** A tag with its place in the tree. */
export interface TagRow {
	tag: AdminTag;
	/** Every tag above it, from the top down: [Geographic, Europe, Western Europe] */
	ancestors: AdminTag[];
	/** Tags directly under it */
	childCount: number;
	/** Tags anywhere under it, children included */
	descendantCount: number;
}

export type TagSort = "name" | "type" | "parents" | "children" | "under";
export type TagGrouping = "none" | "type" | "parent";

/** What the list shows. */
export interface TagFilter {
	/** Only tags under this one (an id), NO_PARENT for tags without a parent, or null for all */
	under: string | null;
	/** With `under`: its direct children only, not everything below them */
	directOnly: boolean;
	/** Text to look for in names and aliases */
	search: string;
}

export interface TagGroup {
	label: string;
	rows: TagRow[];
}

/** The `under` value for tags without a parent. */
export const NO_PARENT = "none";

/** Give every tag its line of ancestors and its counts. */
export function buildTagRows(tags: AdminTag[]): TagRow[] {
	const byId = new Map(tags.map((tag) => [tag._id, tag]));
	const childCounts = new Map<string, number>();
	const descendantCounts = new Map<string, number>();
	const addOne = (counts: Map<string, number>, id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);

	const lines = tags.map((tag) => {
		const ancestors: AdminTag[] = [];
		// The API doesn't stop two tags from being each other's parent. Without
		// this list of tags already passed, such a loop would never end.
		const seen = new Set([tag._id]);
		let parent = tag.parent ? byId.get(tag.parent) : undefined;
		while (parent && !seen.has(parent._id)) {
			seen.add(parent._id);
			ancestors.unshift(parent);
			parent = parent.parent ? byId.get(parent.parent) : undefined;
		}
		if (tag.parent) addOne(childCounts, tag.parent);
		ancestors.forEach((ancestor) => addOne(descendantCounts, ancestor._id));
		return { tag, ancestors };
	});

	return lines.map(({ tag, ancestors }) => ({
		tag,
		ancestors,
		childCount: childCounts.get(tag._id) ?? 0,
		descendantCount: descendantCounts.get(tag._id) ?? 0,
	}));
}

/** "Geographic", "Topic", or "No parent" for the tags at the top. */
export const typeLabel = (row: TagRow) => row.ancestors[0]?.name ?? "No parent";

/** "Geographic › Europe": the tags above this one. */
export const pathLabel = (row: TagRow) => row.ancestors.map((tag) => tag.name).join(" › ");

/** Lower case and without accents, so "sao" finds "São Tomé". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function filterTagRows(rows: TagRow[], { under, directOnly, search }: TagFilter): TagRow[] {
	const wanted = plain(search.trim());
	return rows.filter((row) => {
		if (under === NO_PARENT && row.tag.parent) return false;
		if (under && under !== NO_PARENT) {
			const isUnder = directOnly ? row.tag.parent === under : row.ancestors.some((tag) => tag._id === under);
			if (!isUnder) return false;
		}
		return !wanted || [row.tag.name, ...(row.tag.aliases ?? [])].some((name) => plain(name).includes(wanted));
	});
}

/**
 * A test for "does an event with these tags match the chosen ones?", by the
 * same rule as games and presets: a chosen tag covers every tag under it, two
 * places (or two topics) mean either one, and a place and a topic mean both.
 */
export function tagMatcher(rows: TagRow[], chosen: string[]): (eventTags: string[]) => boolean {
	// For each type (Geographic, Topic), the ids that satisfy it.
	const wantedByType = new Map<string, Set<string>>();
	for (const id of chosen) {
		const row = rows.find((r) => r.tag._id === id);
		const type = row?.ancestors[0]?._id ?? id; // a tag at the top is its own type
		const wanted = wantedByType.get(type) ?? new Set<string>();
		wanted.add(id);
		rows.filter((r) => r.ancestors.some((tag) => tag._id === id)).forEach((r) => wanted.add(r.tag._id));
		wantedByType.set(type, wanted);
	}
	const groups = [...wantedByType.values()];
	return (eventTags) => groups.every((wanted) => eventTags.some((id) => wanted.has(id)));
}

const byName = (a: TagRow, b: TagRow) => a.tag.name.localeCompare(b.tag.name);

/** One comparison per column, lowest first. */
const COMPARE: Record<TagSort, (a: TagRow, b: TagRow) => number> = {
	name: byName,
	type: (a, b) => typeLabel(a).localeCompare(typeLabel(b)),
	parents: (a, b) => a.ancestors.length - b.ancestors.length,
	children: (a, b) => a.childCount - b.childCount,
	under: (a, b) => a.descendantCount - b.descendantCount,
};

/** A sorted copy. Equal rows are always A to Z, whichever way the column goes. */
export function sortTagRows(rows: TagRow[], sort: TagSort, descending: boolean): TagRow[] {
	return [...rows].sort((a, b) => (descending ? -1 : 1) * COMPARE[sort](a, b) || byName(a, b));
}

/**
 * Split rows under headings, keeping their order within each. Headings are A to
 * Z by their whole path, so Europe's regions follow Europe. Tags without a
 * parent come first.
 */
export function groupTagRows(rows: TagRow[], grouping: TagGrouping): TagGroup[] {
	if (grouping === "none") return [{ label: "", rows }];
	const groups = new Map<string, TagRow[]>();
	for (const row of rows) {
		const label = grouping === "type" ? typeLabel(row) : pathLabel(row) || "No parent";
		groups.set(label, [...(groups.get(label) ?? []), row]);
	}
	return [...groups]
		.map(([label, groupRows]) => ({ label, rows: groupRows }))
		.sort((a, b) => Number(b.label === "No parent") - Number(a.label === "No parent") || a.label.localeCompare(b.label));
}
