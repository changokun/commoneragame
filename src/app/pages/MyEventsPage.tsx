import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { Plus } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Alert, AlertDescription } from "../components/ui/alert";
import { refreshAccount, useAccount } from "../services/account";
import { ContributionError, listMyEvents, type ContributedEvent, type ContributionStatus } from "../services/contribute";
import { STATUS_TEXT } from "../components/contribute/statusText";
import { formatYearForDisplay } from "../utils";

/** The filter buttons above the list. */
const FILTERS: { value: ContributionStatus | "all"; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "pending", label: STATUS_TEXT.pending.label },
	{ value: "published", label: STATUS_TEXT.published.label },
	{ value: "rejected", label: STATUS_TEXT.rejected.label },
];

/**
 * MyEventsPage (/my-events): every event the player (or their AI assistant)
 * has submitted, filterable by status, each linking to its edit page.
 * Signed-out visitors are sent to sign in first.
 */
export function MyEventsPage() {
	const account = useAccount();
	// null = still loading.
	const [events, setEvents] = useState<ContributedEvent[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [filter, setFilter] = useState<ContributionStatus | "all">("all");

	// useEffect: re-read the account from the API when the page opens, so a
	// block an admin set since sign-in shows here (the stored copy is from
	// sign-in). useAccount() re-renders when it changes. Failures are ignored:
	// the API still refuses a blocked account's changes.
	useEffect(() => {
		refreshAccount().catch(() => {});
	}, []);

	// useEffect: load the list once the page opens (and again if the
	// account changes, e.g. a sign-in in another tab). `active` drops an
	// answer that arrives after the page has gone.
	useEffect(() => {
		if (!account) return;
		let active = true;
		listMyEvents()
			.then((list) => active && setEvents(list))
			.catch((err) => {
				if (!active) return;
				setEvents([]);
				setError(err instanceof ContributionError ? err.message : "We couldn’t reach the server. Please try again.");
			});
		return () => {
			active = false;
		};
	}, [account?._id]);

	if (!account) return <Navigate to="/sign-in?next=/my-events" replace />;

	const count = (status: ContributionStatus | "all") =>
		events ? (status === "all" ? events.length : events.filter((e) => e.status === status).length) : 0;
	const shown = (events ?? []).filter((e) => filter === "all" || e.status === filter);

	return (
		<div className="max-w-3xl mx-auto w-full space-y-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<h1 className="text-3xl font-bold">My events</h1>
				{!account.contributorBlocked && (
					<Button asChild>
						<Link to="/my-events/new">
							<Plus aria-hidden="true" />
							Add an event
						</Link>
					</Button>
				)}
			</div>
			<p className="text-muted-foreground">
				Events you suggest for the game, by hand or through your AI assistant (see{" "}
				<Link to="/account" className="underline underline-offset-2">keys on your account page</Link>).
				New events wait for an admin’s review before they appear in games.
			</p>

			{account.contributorBlocked && (
				<Alert>
					<AlertDescription>Your account can no longer add or change events. Contact the game’s admins if you think this is a mistake.</AlertDescription>
				</Alert>
			)}
			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			{events === null ? (
				<p className="text-muted-foreground">Loading your events…</p>
			) : events.length === 0 ? (
				<Card className="p-6 text-muted-foreground">You haven’t suggested any events yet.</Card>
			) : (
				<>
					{/* aria-pressed: each filter is a toggle button, and screen readers say which is on. */}
					<div className="flex flex-wrap gap-2" role="group" aria-label="Show">
						{FILTERS.map((f) => (
							<Button
								key={f.value}
								size="sm"
								variant={filter === f.value ? "default" : "outline"}
								aria-pressed={filter === f.value}
								onClick={() => setFilter(f.value)}
							>
								{f.label} ({count(f.value)})
							</Button>
						))}
					</div>

					{shown.length === 0 ? (
						<p className="text-muted-foreground">None.</p>
					) : (
						<ul className="divide-y border rounded-md bg-card">
							{shown.map((event) => (
								<li key={event.id}>
									<Link
										to={`/my-events/${event.id}`}
										className="flex items-center justify-between gap-4 p-4 hover:bg-accent focus-visible:bg-accent"
									>
										<span className="min-w-0">
											<span className="block font-medium truncate">{event.title}</span>
											<span className="block text-sm text-muted-foreground">{formatYearForDisplay(event.year)}</span>
										</span>
										<Badge variant="outline" className="shrink-0">{STATUS_TEXT[event.status].label}</Badge>
									</Link>
								</li>
							))}
						</ul>
					)}
				</>
			)}
		</div>
	);
}
