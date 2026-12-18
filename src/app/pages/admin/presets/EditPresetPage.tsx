/**
 * Admin preset editor: /admin/presets/new makes a preset, and
 * /admin/presets/edit/:id changes one (or deletes it). The API checks the
 * rules; every reason it gives for refusing is listed above the form.
 */
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Loader2, X } from "lucide-react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../components/ui/alert-dialog";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { Switch } from "../../../components/ui/switch";
import { CompositeDateInput } from "../../../components/CompositeDateInput";
import { DIFFICULTY_LABELS } from "../../../constants";
import { DEFAULT_DIFFICULTY_RANGE, MIN_EVENTS_TO_PLAY, splitPresetDate } from "../../../game/presets";
import {
	AdminPreset,
	countPresetEvents,
	createPreset,
	deletePreset,
	listAllTags,
	listPresets,
	PresetError,
	TagOption,
	updatePreset,
} from "../../../services/adminPresets";
import type { MistakeMode } from "../../../types";

/** What the form holds: dates split into a number and a unit. */
interface PresetForm {
	name: string;
	from: { number: string; suffix: string };
	to: { number: string; suffix: string };
	/** Lowest and highest difficulty, 1-5 */
	difficultyRange: [number, number];
	filterTags: string[];
	/** "" = not pinned (a Select can't have an empty value, so it shows as "any") */
	mistakeMode: MistakeMode | "";
	isDefault: boolean;
	hidden: boolean;
}

const EMPTY_FORM: PresetForm = {
	name: "",
	from: { number: "", suffix: "BCE" },
	to: { number: "", suffix: "CE" },
	difficultyRange: DEFAULT_DIFFICULTY_RANGE,
	filterTags: [],
	mistakeMode: "",
	isDefault: false,
	hidden: false,
};

/** A stored preset as form values. */
function formFromPreset(preset: AdminPreset): PresetForm {
	return {
		name: preset.name,
		from: preset.beginningFrom ? splitPresetDate(preset.beginningFrom) : EMPTY_FORM.from,
		to: preset.upThrough ? splitPresetDate(preset.upThrough) : EMPTY_FORM.to,
		difficultyRange: [preset.difficultyMin, preset.difficultyMax],
		filterTags: preset.filterTags,
		mistakeMode: preset.mistakeMode ?? "",
		isDefault: preset.isDefault,
		hidden: preset.hidden,
	};
}

/** The date as the API stores it: "4000 BCE", or "" for no limit. */
const joinDate = ({ number, suffix }: { number: string; suffix: string }) => (number ? `${number} ${suffix}` : "");

const reasons = (err: unknown) =>
	err instanceof PresetError ? err.errors : [err instanceof Error ? err.message : "Something went wrong."];

interface DifficultySelectProps {
	/** Names the menu for screen readers */
	label: string;
	value: number;
	onChange: (level: number) => void;
}

/** A menu of the five difficulty levels. Radix's Select only holds text, hence String/Number. */
function DifficultySelect({ label, value, onChange }: DifficultySelectProps) {
	return (
		<Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
			<SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
			<SelectContent>
				{Object.entries(DIFFICULTY_LABELS).map(([level, name]) => (
					<SelectItem key={level} value={level}>{name}</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function EditPresetPage() {
	// No id in the URL: this is /admin/presets/new.
	const { id } = useParams<{ id: string }>();
	const navigate = useNavigate();

	const [form, setForm] = useState<PresetForm | null>(id ? null : EMPTY_FORM);
	// As stored, for what can't be changed (the default can't be un-defaulted).
	const [stored, setStored] = useState<AdminPreset | null>(null);
	const [tags, setTags] = useState<TagOption[]>([]);
	const [tagText, setTagText] = useState("");
	const [tagMessage, setTagMessage] = useState<string | null>(null);
	const [count, setCount] = useState<number | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [errors, setErrors] = useState<string[]>([]);
	const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

	// useEffect: load the tags and, when editing, the preset.
	useEffect(() => {
		let active = true;
		(async () => {
			try {
				const [allTags, presets] = await Promise.all([listAllTags(), id ? listPresets() : []]);
				if (!active) return;
				setTags(allTags);
				if (!id) return;
				const preset = presets.find((p) => p._id === id);
				if (!preset) {
					setErrors(["There is no such preset. It may have been deleted."]);
					return;
				}
				setStored(preset);
				setForm(formFromPreset(preset));
			} catch (err) {
				if (active) setErrors(reasons(err));
			}
		})();
		return () => { active = false; };
	}, [id]);

	const beginningFrom = form ? joinDate(form.from) : "";
	const upThrough = form ? joinDate(form.to) : "";
	const filterTags = form?.filterTags;
	const [difficultyMin, difficultyMax] = form?.difficultyRange ?? DEFAULT_DIFFICULTY_RANGE;

	// useEffect: recount the matching events when the dates, difficulty or topics change.
	// The timer waits for a pause in typing, and the cleanup cancels it (and
	// drops a late answer) whenever something changes again.
	useEffect(() => {
		if (!filterTags) return;
		let active = true;
		setCount(null);
		const timer = setTimeout(() => {
			countPresetEvents({ beginningFrom, upThrough, difficultyMin, difficultyMax, filterTags })
				.then((n) => active && setCount(n))
				.catch(() => {}); // only a hint; saving doesn't depend on it
		}, 300);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [beginningFrom, upThrough, difficultyMin, difficultyMax, filterTags]);

	/** Change one form value. */
	const set = <K extends keyof PresetForm>(key: K, value: PresetForm[K]) =>
		setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

	const tagName = (tagId: string) =>
		tags.find((t) => t._id === tagId)?.name ?? stored?.tagNames[stored.filterTags.indexOf(tagId)] ?? "Unknown topic";

	/** Add the topic typed in the box, if there is one by that name. */
	const addTag = (text: string) => {
		if (!form) return;
		const tag = tags.find((t) => t.name.toLowerCase() === text.trim().toLowerCase());
		if (!tag) {
			setTagMessage(`There’s no topic called “${text.trim()}”. Pick one from the list.`);
			return;
		}
		if (!form.filterTags.includes(tag._id)) set("filterTags", [...form.filterTags, tag._id]);
		setTagText("");
		setTagMessage(null);
	};

	const onTagChange = (text: string) => {
		setTagText(text);
		setTagMessage(null);
		// Picking from the suggestions gives an exact name: add it at once.
		if (tags.some((t) => t.name === text)) addTag(text);
	};

	const onTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		// Enter would submit the form; here it adds the topic.
		if (e.key === "Enter") {
			e.preventDefault();
			if (tagText.trim()) addTag(tagText);
		}
	};

	const save = async (e: FormEvent) => {
		e.preventDefault();
		if (!form) return;
		if (tagText.trim()) {
			setErrors([`“${tagText.trim()}” is still in the topics box. Add it or clear it.`]);
			return;
		}
		setIsSaving(true);
		setErrors([]);
		try {
			const fields = {
				name: form.name,
				beginningFrom,
				upThrough,
				difficultyMin,
				difficultyMax,
				filterTags: form.filterTags,
				mistakeMode: form.mistakeMode || null,
				isDefault: form.isDefault,
				hidden: form.hidden,
			};
			if (id) await updatePreset(id, fields);
			else await createPreset(fields);
			navigate("/admin/presets");
		} catch (err) {
			setErrors(reasons(err));
			setIsSaving(false);
			window.scrollTo({ top: 0 });
		}
	};

	const remove = async () => {
		if (!id) return;
		setIsConfirmingDelete(false);
		setErrors([]);
		try {
			await deletePreset(id);
			navigate("/admin/presets");
		} catch (err) {
			setErrors(reasons(err));
		}
	};

	return (
		<div className="max-w-2xl mx-auto p-8 space-y-6">
			<div>
				<Link to="/admin/presets" className="text-sm text-muted-foreground hover:underline">← Presets</Link>
				<h1 className="text-3xl font-bold mt-2">{id ? "Edit preset" : "Add a preset"}</h1>
			</div>

			{errors.length > 0 && (
				<Alert variant="destructive">
					<AlertDescription>
						<ul className="list-disc pl-4">
							{errors.map((reason) => <li key={reason}>{reason}</li>)}
						</ul>
					</AlertDescription>
				</Alert>
			)}

			{!form ? (
				errors.length === 0 && <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading the preset" />
			) : (
				<Card className="p-6">
					<form onSubmit={save} className="space-y-6">
						<div className="space-y-2">
							<Label htmlFor="preset-name">Name</Label>
							<Input id="preset-name" required maxLength={60} value={form.name} onChange={(e) => set("name", e.target.value)} aria-describedby="preset-name-hint" />
							<p id="preset-name-hint" className="text-xs text-muted-foreground">
								Players see it on the start button: “Play {form.name.trim() || "European History"}”.
								{id && " Usage stats count games by name, so a new name starts a new row there."}
							</p>
						</div>

						<div className="space-y-2">
							<Label>Beginning from</Label>
							<CompositeDateInput
								label="Beginning from"
								numberValue={form.from.number}
								suffixValue={form.from.suffix}
								onNumberChange={(number) => set("from", { ...form.from, number })}
								onSuffixChange={(suffix) => set("from", { ...form.from, suffix })}
							/>
							<p className="text-xs text-muted-foreground">Leave the number empty to start at the beginning of time.</p>
						</div>

						<div className="space-y-2">
							<Label>Up through</Label>
							<CompositeDateInput
								label="Up through"
								numberValue={form.to.number}
								suffixValue={form.to.suffix}
								onNumberChange={(number) => set("to", { ...form.to, number })}
								onSuffixChange={(suffix) => set("to", { ...form.to, suffix })}
							/>
							<p className="text-xs text-muted-foreground">Leave the number empty to go up to today.</p>
						</div>

						{/* role="group" + aria-labelledby: a screen reader says "Difficulty"
						    before each of the two menus. */}
						<div className="space-y-2" role="group" aria-labelledby="preset-difficulty">
							<Label id="preset-difficulty" asChild><span>Difficulty</span></Label>
							<div className="flex items-center gap-2">
								{/* A level past the other end moves that end too, so the
								    range can never be backwards. */}
								<DifficultySelect
									label="Lowest difficulty"
									value={difficultyMin}
									onChange={(level) => set("difficultyRange", [level, Math.max(level, difficultyMax)])}
								/>
								<span className="text-sm text-muted-foreground">to</span>
								<DifficultySelect
									label="Highest difficulty"
									value={difficultyMax}
									onChange={(level) => set("difficultyRange", [Math.min(level, difficultyMin), level])}
								/>
							</div>
							<p className="text-xs text-muted-foreground">Players can still change it under “I want to explore the game setup”.</p>
						</div>

						<div className="space-y-2">
							<Label htmlFor="preset-topics">Topics and places</Label>
							{form.filterTags.length > 0 && (
								<ul className="flex flex-wrap gap-2" aria-label="Chosen topics">
									{form.filterTags.map((tagId) => (
										<li key={tagId} className="flex items-center gap-1 rounded-full border px-3 py-0.5 text-sm">
											{tagName(tagId)}
											<button
												type="button"
												className="-mr-1 rounded-full p-1.5 hover:bg-accent"
												aria-label={`Remove ${tagName(tagId)}`}
												onClick={() => set("filterTags", form.filterTags.filter((t) => t !== tagId))}
											>
												<X className="size-3" aria-hidden="true" />
											</button>
										</li>
									))}
								</ul>
							)}
							<div className="flex gap-2">
								{/* list= links the field to the <datalist>: the browser
								    suggests matching names while typing. */}
								<Input
									id="preset-topics"
									list="preset-topic-options"
									placeholder="Start typing, e.g. Europe"
									value={tagText}
									onChange={(e) => onTagChange(e.target.value)}
									onKeyDown={onTagKeyDown}
									aria-describedby="preset-topics-hint"
								/>
								<Button type="button" variant="outline" onClick={() => tagText.trim() && addTag(tagText)}>Add</Button>
							</div>
							<datalist id="preset-topic-options">
								{tags.map((tag) => <option key={tag._id} value={tag.name} />)}
							</datalist>
							<p id="preset-topics-hint" className="text-xs text-muted-foreground">
								None means everything. Two places, or two topics, mean either one; a place and a topic mean both (Europe and War: wars in Europe).
							</p>
							{tagMessage && <p role="status" className="text-sm">{tagMessage}</p>}
						</div>

						<p role="status" className="text-sm">
							{count === null ? (
								<span className="text-muted-foreground">Counting events…</span>
							) : (
								<>
									<span className="font-medium">{count} {count === 1 ? "event" : "events"}</span> match.
									{count < MIN_EVENTS_TO_PLAY && (
										<span className="text-destructive"> Too few: a game needs {MIN_EVENTS_TO_PLAY}.</span>
									)}
								</>
							)}
						</p>

						<div className="space-y-2">
							<Label htmlFor="preset-mistakes">Mistakes</Label>
							<Select
								value={form.mistakeMode || "any"}
								onValueChange={(value) => set("mistakeMode", value === "any" ? "" : (value as MistakeMode))}
							>
								<SelectTrigger id="preset-mistakes"><SelectValue /></SelectTrigger>
								<SelectContent>
									<SelectItem value="any">The game’s usual setting</SelectItem>
									<SelectItem value="permanent">Permanent</SelectItem>
									<SelectItem value="fixable">Can be fixed</SelectItem>
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-3">
							<div className="flex items-center gap-3">
								<Switch
									id="preset-default"
									checked={form.isDefault}
									disabled={stored?.isDefault || form.hidden}
									onCheckedChange={(on) => set("isDefault", on)}
									aria-describedby="preset-default-hint"
								/>
								<div>
									<Label htmlFor="preset-default">Default</Label>
									<p id="preset-default-hint" className="text-xs text-muted-foreground">
										{stored?.isDefault
											? "Chosen when the New Game page opens. To change that, make another preset the default."
											: "Chosen when the New Game page opens. Replaces the current default."}
									</p>
								</div>
							</div>
							<div className="flex items-center gap-3">
								<Switch
									id="preset-hidden"
									checked={form.hidden}
									disabled={form.isDefault}
									onCheckedChange={(on) => set("hidden", on)}
									aria-describedby="preset-hidden-hint"
								/>
								<div>
									<Label htmlFor="preset-hidden">Hidden</Label>
									<p id="preset-hidden-hint" className="text-xs text-muted-foreground">
										{form.isDefault ? "The default can’t be hidden." : "Keeps it here without offering it to players."}
									</p>
								</div>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-2">
							<Button type="submit" disabled={isSaving}>
								{isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
								{id ? "Save changes" : "Add preset"}
							</Button>
							<Button asChild variant="ghost"><Link to="/admin/presets">Cancel</Link></Button>
							{stored && !stored.isDefault && (
								<Button type="button" variant="outline" className="ml-auto" onClick={() => setIsConfirmingDelete(true)}>
									Delete
								</Button>
							)}
						</div>
					</form>
				</Card>
			)}

			<AlertDialog open={isConfirmingDelete} onOpenChange={setIsConfirmingDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete “{stored?.name}”?</AlertDialogTitle>
						<AlertDialogDescription>
							This can’t be undone. Games already started from it aren’t affected. To take it away from players for now, hide it instead.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep it</AlertDialogCancel>
						<AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
