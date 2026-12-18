import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Alert, AlertDescription } from "../components/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { EventForm } from "../components/contribute/EventForm";
import { valuesFromEvent } from "../components/contribute/eventFormValues";
import { STATUS_TEXT } from "../components/contribute/statusText";
import { refreshAccount, useAccount } from "../services/account";
import {
	ContributionError,
	deleteMyEvent,
	getFormat,
	getMyEvent,
	updateMyEvent,
	type ContributedEvent,
	type ContributionFormat,
} from "../services/contribute";
import type { SavedState } from "./AddEventPage";

/**
 * EditMyEventPage (/my-events/:id): one of the player's events. Shows its
 * status and what that means, lets them change it (changes go live, even
 * when published) and delete it while it's pending.
 */
export function EditMyEventPage() {
	const { id = "" } = useParams();
	const account = useAccount();
	const navigate = useNavigate();
	// useLocation().state: what the add page passed on ("saved, with these issues").
	const location = useLocation();

	const [event, setEvent] = useState<ContributedEvent | null>(null);
	const [format, setFormat] = useState<ContributionFormat | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [notice, setNotice] = useState<SavedState | null>((location.state as SavedState | null) ?? null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [deleteError, setDeleteError] = useState<string | null>(null);
	// useRef: the save message, to bring it into view. Save is at the bottom
	// of a long form and the message at the top, so it would go unseen.
	const noticeRef = useRef<HTMLDivElement>(null);

	// useEffect: re-read the account from the API when the page opens, so a
	// block an admin set since sign-in shows here (the stored copy is from
	// sign-in). useAccount() re-renders when it changes. Failures are ignored:
	// the API still refuses a blocked account's changes.
	useEffect(() => {
		refreshAccount().catch(() => {});
	}, []);

	// useEffect: after each save (a new notice object), scroll the message
	// into view; smoothly, unless the player asked for reduced motion.
	useEffect(() => {
		if (!notice) return;
		const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
		noticeRef.current?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
	}, [notice]);

	// useEffect: load the event and the tag list when the page opens or the
	// id in the address changes.
	useEffect(() => {
		if (!account) return;
		let active = true;
		setEvent(null);
		Promise.all([getMyEvent(id), getFormat()])
			.then(([loaded, loadedFormat]) => {
				if (!active) return;
				setEvent(loaded);
				setFormat(loadedFormat);
			})
			.catch((err) => {
				if (!active) return;
				setLoadError(
					err instanceof ContributionError && err.status === 404
						? "This event isn’t among your contributions. It may have been deleted."
						: "We couldn’t load this event. Please try again.",
				);
			});
		return () => {
			active = false;
		};
	}, [id, account?._id]);

	if (!account) return <Navigate to={`/sign-in?next=/my-events/${encodeURIComponent(id)}`} replace />;

	/** Delete after confirming, then back to the list. */
	const remove = async () => {
		setConfirmDelete(false);
		setDeleteError(null);
		try {
			await deleteMyEvent(id);
			navigate("/my-events");
		} catch (err) {
			setDeleteError(err instanceof ContributionError ? err.message : "We couldn’t reach the server. Please try again.");
		}
	};

	return (
		<div className="max-w-2xl mx-auto w-full space-y-6">
			<Link to="/my-events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
				<ArrowLeft className="size-4" aria-hidden="true" /> My events
			</Link>

			{loadError ? (
				<Alert variant="destructive">
					<AlertDescription>{loadError}</AlertDescription>
				</Alert>
			) : !event || !format ? (
				<p className="text-muted-foreground">Loading…</p>
			) : (
				<>
					<div className="space-y-2">
						<h1 className="text-3xl font-bold">{event.title}</h1>
						<p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
							<Badge variant="outline">{STATUS_TEXT[event.status].label}</Badge>
							{STATUS_TEXT[event.status].explanation}
						</p>
					</div>

					{/* role="status": the save result is announced without moving focus. */}
					<div role="status" ref={noticeRef} className="scroll-mt-4">
						{notice && (
							<Alert>
								<AlertDescription>
									<p>{notice.saved === "created" ? "Submitted for review." : "Changes saved."}</p>
									{notice.issues.length > 0 && (
										<>
											<p>It was also flagged for the admins to check:</p>
											<ul className="list-disc pl-5">
												{notice.issues.map((issue) => (
													<li key={issue}>{issue}</li>
												))}
											</ul>
										</>
									)}
								</AlertDescription>
							</Alert>
						)}
					</div>

					<Card className="p-6">
						<EventForm
							// key: a fresh form (and fresh values) for a different event.
							key={event.id}
							initialValues={valuesFromEvent(event)}
							format={format}
							submitLabel="Save changes"
							disabled={account.contributorBlocked}
							onSubmit={async (changes) => {
								setNotice(null);
								const result = await updateMyEvent(event.id, changes);
								setEvent(result.event);
								setNotice({ saved: "updated", issues: result.issues });
							}}
						/>
					</Card>

					{event.status === "pending" && !account.contributorBlocked && (
						<div className="border-t pt-4 space-y-2">
							<Button variant="outline" onClick={() => setConfirmDelete(true)}>Delete this event</Button>
							{deleteError && (
								<Alert variant="destructive">
									<AlertDescription>{deleteError}</AlertDescription>
								</Alert>
							)}
						</div>
					)}

					{/* Controlled dialog: ui/Button drops refs on React 18, so no AlertDialogTrigger. */}
					<AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Delete “{event.title}”?</AlertDialogTitle>
								<AlertDialogDescription>It will be gone for good. This can’t be undone.</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Keep it</AlertDialogCancel>
								<AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">
									Delete
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</>
			)}
		</div>
	);
}
