/**
 * The date on the event edit page: a plain text field that takes YYYY,
 * YYYY-MM or YYYY-MM-DD, with a minus in front for BCE. Like the page's other
 * fields, it saves when you leave it. Text in another form isn't saved: the
 * field says what's wrong and keeps the text, so it can be corrected.
 */
import { useEffect, useState } from "react";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { parseDateText, storedDateToText, typedDateToStored, type StoredDate } from "../../../eventDates";

/** The page uses this id to put the cursor back in the field. */
export const DATE_FIELD_ID = "event-date";

interface EventDateFieldProps {
	/** The date as last saved */
	stored: StoredDate;
	/** Save a new date. Only called with a valid one that differs from `stored`. */
	onSave: (date: StoredDate) => void;
	/** Tells the page if the field holds text that can't be saved */
	onValidChange: (isValid: boolean) => void;
}

export function EventDateField({ stored, onSave, onValidChange }: EventDateFieldProps) {
	// The text being typed is this component's own state, because half a date
	// ("1945-0") can't be kept in the event itself.
	const [text, setText] = useState(() => storedDateToText(stored));
	const [error, setError] = useState<string | null>(null);

	// useEffect: when the precision changes (in its own field below), show the
	// date again, as "1945" becomes "1945-01-01" once the day counts as known.
	// Text with an error stays, so it isn't lost. Only the precision is in the
	// dependency list: after a save the field keeps what was typed.
	useEffect(() => {
		if (!error) setText(storedDateToText(stored));
	}, [stored.datePrecision]);

	const report = (problem: string | null) => {
		setError(problem);
		onValidChange(problem === null);
	};

	const handleBlur = () => {
		const trimmed = text.trim();
		setText(trimmed);
		// Untouched, or put back as it was: nothing to check or save.
		if (trimmed === storedDateToText(stored)) return report(null);

		const typed = parseDateText(trimmed);
		if ("error" in typed) return report(typed.error);
		report(null);

		const next = typedDateToStored(typed, stored);
		const isSame = next.date === stored.date && next.dateBCE === stored.dateBCE && next.datePrecision === stored.datePrecision;
		if (!isSame) onSave(next);
	};

	return (
		<div className="flex-1 space-y-2">
			<Label htmlFor={DATE_FIELD_ID}>Date</Label>
			<Input
				id={DATE_FIELD_ID}
				type="text"
				value={text}
				onChange={(e) => setText(e.target.value)}
				onBlur={handleBlur}
				onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
				placeholder="YYYY-MM-DD"
				autoComplete="off"
				// For screen readers: the field is wrong, and which text explains it
				aria-invalid={error !== null}
				aria-describedby={`${DATE_FIELD_ID}-help`}
			/>
			<p id={`${DATE_FIELD_ID}-help`} role={error ? "alert" : undefined} className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>
				{error ? `Not saved. ${error}` : "YYYY, YYYY-MM or YYYY-MM-DD. Put a minus in front for BCE: -44-03-15."}
			</p>
		</div>
	);
}
