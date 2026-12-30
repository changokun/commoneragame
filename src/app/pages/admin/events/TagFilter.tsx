/**
 * The events list's tag filter: type to find a tag, and each chosen one becomes
 * a chip. Which events match is decided by tagMatcher() in tags/tagTree.ts.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import type { AdminTag } from "../../../services/adminTags";

interface TagFilterProps {
	/** Every tag, to choose from */
	tags: AdminTag[];
	/** Ids of the chosen ones */
	selected: string[];
	onChange: (selected: string[]) => void;
}

export function TagFilter({ tags, selected, onChange }: TagFilterProps) {
	const [text, setText] = useState("");
	const [message, setMessage] = useState<string | null>(null);

	const nameOf = (id: string) => tags.find((tag) => tag._id === id)?.name ?? "Unknown tag";

	const add = (tag: AdminTag) => {
		if (!selected.includes(tag._id)) onChange([...selected, tag._id]);
		setText("");
		setMessage(null);
	};

	return (
		<div className="mb-4 space-y-1">
			<div className="flex flex-wrap items-center gap-2">
				<label htmlFor="tag-filter" className="text-sm font-medium whitespace-nowrap">Tags:</label>
				{/* list= links the field to the <datalist>: the browser suggests
				    matching names while typing. */}
				<Input
					id="tag-filter"
					list="tag-filter-options"
					placeholder="Start typing, e.g. Europe"
					className="w-[300px]"
					value={text}
					onChange={(e) => {
						setText(e.target.value);
						setMessage(null);
						// Picking a suggestion fills in a whole name at once, and browsers
						// report that differently from typing. Typing "Asia" waits for
						// Enter, or "Oman" could never become "Omani".
						const { inputType } = e.nativeEvent as InputEvent;
						if (inputType && inputType !== "insertReplacementText") return;
						const tag = tags.find((t) => t.name === e.target.value);
						if (tag) add(tag);
					}}
					onKeyDown={(e) => {
						const typed = text.trim();
						if (e.key !== "Enter" || !typed) return;
						const tag = tags.find((t) => t.name.toLowerCase() === typed.toLowerCase());
						if (tag) add(tag);
						else setMessage(`There’s no tag called “${typed}”. Pick one from the list.`);
					}}
					aria-describedby="tag-filter-hint"
				/>
				<datalist id="tag-filter-options">
					{tags.map((tag) => <option key={tag._id} value={tag.name} />)}
				</datalist>
				{selected.length > 0 && (
					<ul className="flex flex-wrap gap-2" aria-label="Chosen tags">
						{selected.map((id) => (
							<li key={id} className="flex items-center gap-1 rounded-full border px-3 py-0.5 text-sm">
								{nameOf(id)}
								<button
									type="button"
									className="-mr-1 rounded-full p-1.5 hover:bg-accent"
									aria-label={`Remove ${nameOf(id)}`}
									onClick={() => onChange(selected.filter((other) => other !== id))}
								>
									<X className="size-3" aria-hidden="true" />
								</button>
							</li>
						))}
					</ul>
				)}
				{selected.length > 0 && <Button variant="ghost" size="sm" onClick={() => onChange([])}>Clear</Button>}
			</div>
			<p id="tag-filter-hint" className="text-xs text-muted-foreground">
				Tags under a chosen one count too. Two places, or two topics, mean either one; a place and a topic mean both.
			</p>
			{message && <p role="status" className="text-sm">{message}</p>}
		</div>
	);
}
