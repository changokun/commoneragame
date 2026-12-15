import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Card } from "../components/ui/card";
import { Alert, AlertDescription } from "../components/ui/alert";
import { EventForm } from "../components/contribute/EventForm";
import { EMPTY_VALUES } from "../components/contribute/eventFormValues";
import { refreshAccount, useAccount } from "../services/account";
import { getFormat, submitEvent, type ContributionFormat } from "../services/contribute";

/** What the edit page is told after a save (router state, see EditMyEventPage). */
export interface SavedState {
	saved: "created" | "updated";
	issues: string[];
}

/**
 * AddEventPage (/my-events/new): suggest one event by hand. On success it
 * goes to the new event's page, which says it was saved and lists anything
 * flagged for review.
 */
export function AddEventPage() {
	const account = useAccount();
	const navigate = useNavigate();
	const [format, setFormat] = useState<ContributionFormat | null>(null);
	const [loadError, setLoadError] = useState(false);

	// useEffect: re-read the account from the API when the page opens, so a
	// block an admin set since sign-in shows here (the stored copy is from
	// sign-in). useAccount() re-renders when it changes. Failures are ignored:
	// the API still refuses a blocked account's changes.
	useEffect(() => {
		refreshAccount().catch(() => {});
	}, []);

	// useEffect: load the tag list the form offers.
	useEffect(() => {
		if (!account) return;
		getFormat().then(setFormat, () => setLoadError(true));
	}, [account?._id]);

	if (!account) return <Navigate to="/sign-in?next=/my-events/new" replace />;

	return (
		<div className="max-w-2xl mx-auto w-full space-y-6">
			<Link to="/my-events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
				<ArrowLeft className="size-4" aria-hidden="true" /> My events
			</Link>
			<h1 className="text-3xl font-bold">Add an event</h1>
			<p className="text-muted-foreground">It will wait for an admin’s review before it appears in games.</p>

			{loadError ? (
				<Alert variant="destructive">
					<AlertDescription>We couldn’t load the list of tags. Please reload the page.</AlertDescription>
				</Alert>
			) : !format ? (
				<p className="text-muted-foreground">Loading…</p>
			) : (
				<Card className="p-6">
					<EventForm
						initialValues={EMPTY_VALUES}
						format={format}
						submitLabel="Submit for review"
						disabled={account.contributorBlocked}
						onSubmit={async (event) => {
							const { id, issues } = await submitEvent(event);
							const state: SavedState = { saved: "created", issues };
							navigate(`/my-events/${id}`, { state });
						}}
					/>
				</Card>
			)}
		</div>
	);
}
