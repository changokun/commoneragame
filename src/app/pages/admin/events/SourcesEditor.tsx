/**
 * An event's sources on the edit page: one field each, to change, remove or
 * add to. Like the page's other fields, a source saves when you leave its field.
 */
import { useId, useRef, useState } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";

interface SourcesEditorProps {
	/** The sources as stored when the event opened */
	sources: string[];
	/** Save the whole list. The page skips it when nothing changed. */
	onSave: (sources: string[]) => void;
	/** Shown beside the heading, as the page's own indicator is at the top, out of sight */
	status: "idle" | "saving" | "success" | "error";
}

interface SourceRow {
	/** React needs a key that stays with its row when another row is removed */
	key: number;
	text: string;
}

const STATUS_TEXT = { idle: "", saving: "Saving…", success: "Saved", error: "Not saved" };

const isWebAddress = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());

export function SourcesEditor({ sources, onSave, status }: SourcesEditorProps) {
	const id = useId();
	// useRef: the next key. Changing it needs no re-render.
	const nextKey = useRef(sources.length);
	// What's in the fields, including edits and empty rows not saved yet.
	const [rows, setRows] = useState<SourceRow[]>(() => sources.map((text, key) => ({ key, text })));

	/** Save what the rows hold. Empty ones are left out. */
	const save = (current: SourceRow[]) => onSave(current.map((row) => row.text.trim()).filter(Boolean));

	const remove = (key: number) => {
		const rest = rows.filter((row) => row.key !== key);
		setRows(rest);
		save(rest);
		// The button that had the keyboard focus is gone, so pass it on.
		document.getElementById(`${id}-add`)?.focus();
	};

	return (
		<div role="group" aria-labelledby={`${id}-label`} className="space-y-2 pt-4 border-t border-border">
			<div className="flex items-center gap-3">
				<span id={`${id}-label`} className="text-sm font-medium">Sources</span>
				<span role="status" className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>{STATUS_TEXT[status]}</span>
			</div>
			{rows.length === 0 && <p className="text-sm text-muted-foreground">No sources yet.</p>}
			{rows.map((row, index) => (
				<div key={row.key}>
					<div className="flex items-center gap-1">
						<Input
							aria-label={`Source ${index + 1}`}
							placeholder="https://…"
							value={row.text}
							onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, text: e.target.value } : r)))}
							onBlur={() => save(rows)}
							onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
							autoFocus={row.key >= sources.length && row.text === ""} // only rows just added
						/>
						{isWebAddress(row.text) && (
							<Button asChild variant="ghost" size="icon">
								<a href={row.text.trim()} target="_blank" rel="noopener noreferrer" aria-label={`Open source ${index + 1} in a new tab`}>
									<ExternalLink aria-hidden="true" />
								</a>
							</Button>
						)}
						{/* preventDefault on mouse down keeps the focus in the field, so a
						    click here sends one save, not the field's own save and then this one. */}
						<Button variant="ghost" size="icon" aria-label={`Remove source ${index + 1}`} onMouseDown={(e) => e.preventDefault()} onClick={() => remove(row.key)}>
							<X aria-hidden="true" />
						</Button>
					</div>
					{row.text.trim() && !isWebAddress(row.text) && (
						<p className="mt-1 text-xs text-muted-foreground">Not a full web address (https://…), so players see it as plain text.</p>
					)}
				</div>
			))}
			<Button id={`${id}-add`} variant="outline" size="sm" onClick={() => setRows([...rows, { key: nextKey.current++, text: "" }])}>
				<Plus aria-hidden="true" />
				Add a source
			</Button>
		</div>
	);
}
