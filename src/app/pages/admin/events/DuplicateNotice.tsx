/**
 * Shown on the event editor when an event has an unresolved "duplicate" flag:
 * what the flag says, links to the events it names, and a button to delete
 * this one for good. Other events are rejected instead, which keeps the record.
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../components/ui/alert-dialog";
import { Button } from "../../../components/ui/button";
import { deleteDuplicateEvent } from "../../../services/adminAuth";
import type { Feedback } from "../../../types";

interface DuplicateNoticeProps {
	eventId: string;
	title: string;
	/** The event's unresolved duplicate flags, at least one */
	flags: Feedback[];
	/** True while the page is moving on, to turn the button off */
	disabled: boolean;
	/** Called once the event is gone */
	onDeleted: () => void;
}

/**
 * The flag's text, with each event id in it as a link. The API's own check
 * writes: Possible duplicate of "Moon Landing" (1969, id 6ac3...).
 */
function FlagText({ text }: { text: string }) {
	// The brackets in the pattern make split() keep the ids, at odd positions.
	return (
		<>
			{text.split(/\bid ([0-9a-f]{24})\b/).map((part, index) =>
				index % 2 === 0 ? part : (
					<a key={index} href={`/admin/events/edit/${part}`} target="_blank" rel="noopener noreferrer" className="underline">
						open it in a new tab
					</a>
				),
			)}
		</>
	);
}

export function DuplicateNotice({ eventId, title, flags, disabled, onDeleted }: DuplicateNoticeProps) {
	const [isConfirming, setIsConfirming] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const remove = async () => {
		setIsDeleting(true);
		setError(null);
		try {
			await deleteDuplicateEvent(eventId);
			onDeleted();
		} catch (err) {
			// Such as a game having used it. Shown on the page, not in the dialog.
			setError(err instanceof Error ? err.message : "Something went wrong.");
			setIsDeleting(false);
			setIsConfirming(false);
		}
	};

	return (
		<section aria-label="Flagged as a duplicate" className="space-y-3 rounded-lg border p-4 text-sm">
			<p className="font-medium">Flagged as a duplicate</p>
			{flags.filter((flag) => flag.text).map((flag) => (
				<p key={flag._id}><FlagText text={flag.text!} /></p>
			))}
			<p className="text-muted-foreground">
				If it isn’t one, mark the flag as resolved under Feedback. If it is, you can delete this event.
			</p>
			{error && <p role="alert" className="text-destructive">{error}</p>}
			<Button variant="destructive" size="sm" disabled={disabled || isDeleting} onClick={() => setIsConfirming(true)}>
				Delete this event…
			</Button>

			<AlertDialog open={isConfirming} onOpenChange={(open) => !isDeleting && setIsConfirming(open)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete “{title}”?</AlertDialogTitle>
						<AlertDialogDescription>
							This deletes the event and its feedback for good. It can’t be undone. The event it duplicates stays.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={isDeleting}>Keep it</AlertDialogCancel>
						{/* A plain Button, not AlertDialogAction, which would close the
						    dialog before the answer is in. */}
						<Button variant="destructive" disabled={isDeleting} onClick={remove}>
							{isDeleting && <Loader2 className="animate-spin" aria-hidden="true" />}
							Delete event
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}
