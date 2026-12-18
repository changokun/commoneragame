import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Alert, AlertDescription } from "../ui/alert";
import { DIFFICULTY_LABELS } from "../../constants";
import { ContributionError, type ContributionFormat, type EventSubmission } from "../../services/contribute";
import {
	MONTHS,
	PRECISION_LABELS,
	findTag,
	submissionFromValues,
	type EventFormValues,
} from "./eventFormValues";

// Native <select>s, styled like ui/Input: simple, keyboard- and
// screen-reader-friendly, and easy to test. (The Radix ui/select is a
// custom listbox, more than these short fixed lists need.)
const selectClass =
	"border-input flex h-9 w-full rounded-md border bg-input-background px-3 py-1 text-base md:text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:opacity-50";

/** Props for EventForm. */
interface EventFormProps {
	/** The values to start with (empty for a new event). */
	initialValues: EventFormValues;
	/** The tags the API accepts (from getFormat()). */
	format: ContributionFormat;
	/** Text of the submit button, e.g. "Submit event" or "Save changes". */
	submitLabel: string;
	/**
	 * Save the event. Throw ContributionError to show the API's reasons;
	 * the form stays filled in so the player can fix them.
	 */
	onSubmit: (event: EventSubmission) => Promise<void>;
	/** True when the account may not submit or edit (blocked). */
	disabled?: boolean;
}

/**
 * EventForm: the fields of one event, for adding and for editing. It owns
 * the values while the player types (controlled inputs in useState) and
 * hands the parent a finished submission. The API checks the rules: when
 * it refuses, every reason it gives is listed above the button.
 */
export function EventForm({ initialValues, format, submitLabel, onSubmit, disabled = false }: EventFormProps) {
	const [values, setValues] = useState<EventFormValues>(initialValues);
	const [tagText, setTagText] = useState("");
	const [tagMessage, setTagMessage] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [errors, setErrors] = useState<string[]>([]);
	// useId: unique ids for label/field pairs, safe if two forms are on a page.
	const id = useId();

	const allTags = [...format.tags.continents, ...format.tags.places, ...format.tags.topics];
	const isPlace = (tag: string) => format.tags.continents.includes(tag) || format.tags.places.includes(tag);

	/** Change one field (and clear old errors, which may no longer apply). */
	const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) => {
		setValues((v) => ({ ...v, [key]: value }));
		setErrors([]);
	};

	/** Add the typed tag if it exists. */
	const addTag = (text = tagText) => {
		if (!text.trim()) return;
		const tag = findTag(text, allTags);
		if (!tag) {
			setTagMessage(`There's no tag called “${text.trim()}”. Pick one from the list.`);
			return;
		}
		if (!values.tags.includes(tag)) set("tags", [...values.tags, tag]);
		setTagText("");
		setTagMessage(null);
	};

	/** Enter adds the tag instead of submitting the whole form. */
	const onTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter") {
			e.preventDefault();
			addTag();
		}
	};

	/** Picking from the suggestions fills the field with an exact name: add it at once. */
	const onTagChange = (text: string) => {
		setTagText(text);
		setTagMessage(null);
		const exact = allTags.find((tag) => tag === text);
		if (exact) addTag(exact);
	};

	const submit = async (e: FormEvent) => {
		e.preventDefault();
		setSaving(true);
		setErrors([]);
		try {
			await onSubmit(submissionFromValues(values));
		} catch (err) {
			if (err instanceof ContributionError) setErrors(err.errors.length ? err.errors : [err.message]);
			else setErrors(["We couldn’t reach the server. Please try again."]);
		} finally {
			setSaving(false);
		}
	};

	const hasPlace = values.tags.some(isPlace);

	return (
		<form onSubmit={submit} className="space-y-6">
			{/* min-w-0: a fieldset otherwise refuses to shrink below its widest
			    content (a long source URL), pushing fields off a phone screen. */}
			<fieldset disabled={disabled || saving} className="space-y-6 min-w-0">
				<div className="space-y-2">
					<Label htmlFor={`${id}-title`}>Title</Label>
					<Input
						id={`${id}-title`}
						required
						maxLength={200}
						value={values.title}
						onChange={(e) => set("title", e.target.value)}
					/>
					<p className="text-xs text-muted-foreground">What happened, in a few words (about 20 to 50 characters). Don’t give the year.</p>
				</div>

				<div className="space-y-2">
					<Label htmlFor={`${id}-description`}>Description</Label>
					<Textarea
						id={`${id}-description`}
						required
						maxLength={1000}
						rows={4}
						value={values.description}
						onChange={(e) => set("description", e.target.value)}
						aria-describedby={`${id}-description-hint`}
					/>
					<p id={`${id}-description-hint`} className="text-xs text-muted-foreground">
						One or two plain sentences, about 120 to 250 characters. Don’t give the year, not even another event’s; “three years later” is fine. Connect it to other events players may know, such as what led to it or what followed, so they can work out where it belongs. {values.description.length}/1000
					</p>
				</div>

				{/* A fieldset groups the date's parts, and its legend names the group for screen readers. */}
				<fieldset className="space-y-2 min-w-0">
					<legend className="text-sm font-medium">Date</legend>
					<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
						<div className="space-y-1">
							<Label htmlFor={`${id}-year`} className="text-xs text-muted-foreground">Year</Label>
							<Input
								id={`${id}-year`}
								required
								inputMode="numeric"
								value={values.year}
								onChange={(e) => set("year", e.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor={`${id}-era`} className="text-xs text-muted-foreground">Era</Label>
							<select id={`${id}-era`} className={selectClass} value={values.era} onChange={(e) => set("era", e.target.value as "CE" | "BCE")}>
								<option value="CE">CE</option>
								<option value="BCE">BCE</option>
							</select>
						</div>
						<div className="space-y-1">
							<Label htmlFor={`${id}-month`} className="text-xs text-muted-foreground">Month (optional)</Label>
							<select id={`${id}-month`} className={selectClass} value={values.month} onChange={(e) => set("month", e.target.value)}>
								<option value="">No month</option>
								{MONTHS.map((name, i) => (
									<option key={name} value={String(i + 1)}>{name}</option>
								))}
							</select>
						</div>
						<div className="space-y-1">
							<Label htmlFor={`${id}-day`} className="text-xs text-muted-foreground">Day (optional)</Label>
							<Input
								id={`${id}-day`}
								inputMode="numeric"
								disabled={!values.month}
								value={values.month ? values.day : ""}
								onChange={(e) => set("day", e.target.value)}
							/>
						</div>
					</div>
				</fieldset>

				<div className="grid sm:grid-cols-2 gap-4">
					<div className="space-y-2">
						<Label htmlFor={`${id}-precision`}>How exact is the date?</Label>
						<select id={`${id}-precision`} className={selectClass} value={values.datePrecision} onChange={(e) => set("datePrecision", e.target.value)}>
							{Object.entries(PRECISION_LABELS).map(([value, label]) => (
								<option key={value} value={value}>{label}</option>
							))}
						</select>
						<p className="text-xs text-muted-foreground">How closely historians agree on it.</p>
					</div>
					<div className="space-y-2">
						<Label htmlFor={`${id}-difficulty`}>Difficulty</Label>
						<select id={`${id}-difficulty`} className={selectClass} value={values.difficulty} onChange={(e) => set("difficulty", e.target.value)}>
							{Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
								<option key={value} value={value}>{value}: {label}</option>
							))}
						</select>
						<p className="text-xs text-muted-foreground">When someone schooled where it happened would learn about it. Not how famous it is worldwide.</p>
					</div>
				</div>

				<div className="space-y-2">
					<Label htmlFor={`${id}-tags`}>Tags</Label>
					{values.tags.length > 0 && (
						<ul className="flex flex-wrap gap-2" aria-label="Chosen tags">
							{values.tags.map((tag) => (
								<li key={tag} className="flex items-center gap-1 rounded-full border px-3 py-0.5 text-sm">
									{tag}
									<button
										type="button"
										className="-mr-1 rounded-full p-1 hover:bg-accent"
										aria-label={`Remove ${tag}`}
										onClick={() => set("tags", values.tags.filter((t) => t !== tag))}
									>
										<X className="size-3" aria-hidden="true" />
									</button>
								</li>
							))}
						</ul>
					)}
					<div className="flex gap-2">
						{/* list= links the field to the <datalist> below: the browser
						    suggests matching tag names as the player types. */}
						<Input
							id={`${id}-tags`}
							list={`${id}-tag-options`}
							placeholder="Start typing, e.g. Europe"
							value={tagText}
							onChange={(e) => onTagChange(e.target.value)}
							onKeyDown={onTagKeyDown}
							aria-describedby={`${id}-tags-hint`}
						/>
						<Button type="button" variant="outline" onClick={() => addTag()} disabled={!tagText.trim()}>
							Add
						</Button>
					</div>
					<datalist id={`${id}-tag-options`}>
						{allTags.map((tag) => (
							<option key={tag} value={tag} />
						))}
					</datalist>
					<p id={`${id}-tags-hint`} className="text-xs text-muted-foreground">
						Existing tags only. Include at least one place: a continent, or a country or region in one.
						{values.tags.length > 0 && !hasPlace && " (No place yet.)"}
					</p>
					{tagMessage && <p role="status" className="text-sm">{tagMessage}</p>}
				</div>

				<div className="space-y-2">
					<Label htmlFor={`${id}-sources`}>Sources</Label>
					<Textarea
						id={`${id}-sources`}
						required
						rows={3}
						placeholder="https://"
						value={values.sources}
						onChange={(e) => set("sources", e.target.value)}
					/>
					<p className="text-xs text-muted-foreground">Web pages where a reader can check the date and facts, one per line.</p>
				</div>
			</fieldset>

			{errors.length > 0 && (
				<Alert variant="destructive">
					<AlertDescription>
						<p>Please fix {errors.length === 1 ? "this" : "these"}:</p>
						<ul className="list-disc pl-5">
							{errors.map((error) => (
								<li key={error}>{error}</li>
							))}
						</ul>
					</AlertDescription>
				</Alert>
			)}

			<Button type="submit" disabled={disabled || saving}>
				{saving && <Loader2 className="animate-spin" aria-hidden="true" />}
				{submitLabel}
			</Button>
		</form>
	);
}
