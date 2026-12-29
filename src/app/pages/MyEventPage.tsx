import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Alert, AlertDescription } from "../components/ui/alert";
import { MONTHS, PRECISION_LABELS } from "../components/contribute/eventFormValues";
import { STATUS_TEXT } from "../components/contribute/statusText";
import { DIFFICULTY_LABELS } from "../constants";
import { useAccount } from "../services/account";
import { ContributionError, getMyEvent, type ContributedEvent } from "../services/contribute";
import { formatYearForDisplay } from "../utils";
import type { SavedState } from "./AddEventPage";

/** The event's date with as much as is known: "March 15, 44 BCE", "March 44 BCE" or "44 BCE". */
function fullDate({ year, month, day }: ContributedEvent): string {
	const displayYear = formatYearForDisplay(year);
	if (!month) return displayYear;
	return day ? `${MONTHS[month - 1]} ${day}, ${displayYear}` : `${MONTHS[month - 1]} ${displayYear}`;
}

/** The day of a timestamp, in the player's own language and timezone. */
const dayOf = (timestamp: string) => new Date(timestamp).toLocaleDateString(undefined, { dateStyle: "long" });

/** Props for Detail. */
interface DetailProps {
	label: string;
	children: ReactNode;
}

/** One name and value in the page's <dl> (HTML's list of names and values). */
function Detail({ label, children }: DetailProps) {
	return (
		<div className="space-y-1">
			<dt className="text-sm text-muted-foreground">{label}</dt>
			<dd>{children}</dd>
		</div>
	);
}

/**
 * MyEventPage (/my-events/:id): everything about one event the player added,
 * to read only. Changing events is for admins, who have their own page
 * (/admin/events/edit/:id).
 */
export function MyEventPage() {
	const { id = "" } = useParams();
	const account = useAccount();
	// useLocation().state: what the add page passed on ("saved, with these issues").
	const notice = useLocation().state as SavedState | null;

	const [event, setEvent] = useState<ContributedEvent | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);

	// useEffect: load the event when the page opens or the id in the address
	// changes. `active` drops an answer that arrives after that.
	useEffect(() => {
		if (!account) return;
		let active = true;
		setEvent(null);
		setLoadError(null);
		getMyEvent(id)
			.then((loaded) => active && setEvent(loaded))
			.catch((err) => {
				if (!active) return;
				setLoadError(
					err instanceof ContributionError && err.status === 404
						? "This event isn’t among the ones you added. It may have been deleted."
						: "We couldn’t load this event. Please try again.",
				);
			});
		return () => {
			active = false;
		};
	}, [id, account?._id]);

	if (!account) return <Navigate to={`/sign-in?next=/my-events/${encodeURIComponent(id)}`} replace />;

	return (
		<div className="max-w-2xl mx-auto w-full space-y-6">
			<Link to="/my-events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
				<ArrowLeft className="size-4" aria-hidden="true" /> My events
			</Link>

			{/* role="status": read out by screen readers without moving focus. */}
			{notice && (
				<Alert role="status">
					<AlertDescription>
						<p>Submitted for review.</p>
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

			{loadError ? (
				<Alert variant="destructive">
					<AlertDescription>{loadError}</AlertDescription>
				</Alert>
			) : !event ? (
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

					<Card className="p-6">
						<dl className="space-y-6">
							<Detail label="Description">{event.description}</Detail>
							<div className="grid sm:grid-cols-2 gap-6">
								<Detail label="Date">{fullDate(event)}</Detail>
								<Detail label="How exact the date is">{PRECISION_LABELS[event.datePrecision] ?? event.datePrecision}</Detail>
								<Detail label="Difficulty">{DIFFICULTY_LABELS[event.difficulty as keyof typeof DIFFICULTY_LABELS] ?? event.difficulty}</Detail>
								<Detail label="Tags">
									<ul className="flex flex-wrap gap-2">
										{event.tags.map((tag) => (
											<li key={tag}><Badge variant="secondary">{tag}</Badge></li>
										))}
									</ul>
								</Detail>
							</div>
							<Detail label="Sources">
								<ul className="space-y-1">
									{event.sources.map((source) => (
										// break-all: a long address wraps instead of running off a phone screen.
										<li key={source} className="break-all">
											{/* Only http(s) becomes a link, so an odd address can't run code when clicked. */}
											{/^https?:\/\//i.test(source) ? (
												<a href={source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{source}</a>
											) : source}
										</li>
									))}
								</ul>
							</Detail>
							<div className="grid sm:grid-cols-2 gap-6 border-t pt-6">
								<Detail label="Added">{dayOf(event.createdAt)}</Detail>
								<Detail label="Last changed">{dayOf(event.updatedAt)}</Detail>
							</div>
						</dl>
					</Card>

					<p className="text-sm text-muted-foreground">
						Is something wrong here? <Link to="/contact" className="underline underline-offset-2">Write to us</Link>, and we’ll correct it.
					</p>
				</>
			)}
		</div>
	);
}
