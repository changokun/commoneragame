/**
 * The "Add tag" form on the admin tags list. It asks only for a name: the edit
 * page, which opens next, already handles the description and parent.
 */
import { useState } from "react";
import { useNavigate } from "react-router";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { createTag } from "../../../services/adminTags";

interface AddTagFormProps {
	/** Close the form without adding anything. */
	onCancel: () => void;
}

export function AddTagForm({ onCancel }: AddTagFormProps) {
	// Controlled input: React state holds the text, and the field shows it.
	const [name, setName] = useState("");
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const navigate = useNavigate();

	/** Runs for the button and for Enter in the field, because it's a real form. */
	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault(); // stop the browser from reloading the page
		if (isSaving || !name.trim()) return;
		setIsSaving(true);
		setError(null);
		try {
			const tag = await createTag(name.trim());
			navigate(`/admin/tags/edit/${tag._id}`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Something went wrong.");
			setIsSaving(false); // only on failure: on success this page is gone
		}
	};

	return (
		<Card className="p-6 mb-6">
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="new-tag-name">Name</Label>
					<Input
						id="new-tag-name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						aria-describedby="new-tag-hint"
						autoComplete="off"
						autoFocus
					/>
					<p id="new-tag-hint" className="text-sm text-muted-foreground">
						You can add a description and a parent next. Until it has a parent, players see it as a main topic on the New Game page.
					</p>
				</div>
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<div className="flex gap-2">
					<Button type="submit" disabled={isSaving || !name.trim()}>{isSaving ? "Adding…" : "Add tag"}</Button>
					<Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>Cancel</Button>
				</div>
			</form>
		</Card>
	);
}
