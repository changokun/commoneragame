import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { Loader2, Plus } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";
import { ApiKeysSection } from "../components/ApiKeysSection";
import { PlayerStatsSection } from "../components/PlayerStatsSection";
import { AccountError, refreshAccount, renameAccount, signOut, useAccount } from "../services/account";

/**
 * AccountPage: the signed-in player's details, a username change, signing
 * out, their results (PlayerStatsSection), and keys for the player's AI assistant (ApiKeysSection).
 * Signed-out visitors are sent to /sign-in.
 */
export function AccountPage() {
	const navigate = useNavigate();
	// useAccount re-renders this page when the account changes (e.g. a rename,
	// or a sign-out in another tab).
	const account = useAccount();

	const [username, setUsername] = useState(account?.username ?? "");
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ kind: "error" | "saved"; text: string } | null>(null);
	// useRef: set when the player clicks Sign out, so the signed-out render
	// below doesn't redirect to /sign-in before navigate("/") takes over.
	// (A ref, not state: it must be true in the very next render.)
	const signingOut = useRef(false);

	// useEffect: check the stored account with the API once when the page
	// opens. An expired token signs the player out, and useAccount then
	// returns null, which redirects below.
	useEffect(() => {
		refreshAccount().catch(() => {
			// Offline or API down: keep showing the stored details.
		});
	}, []);

	if (!account) {
		return signingOut.current ? null : <Navigate to="/sign-in?next=/account" replace />;
	}

	const unchanged = username.trim() === account.username;

	/** Save a new username. */
	const save = async (e: FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setMessage(null);
		try {
			const updated = await renameAccount(username.trim());
			setUsername(updated.username);
			setMessage({ kind: "saved", text: "Username saved." });
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof AccountError ? err.message : "We couldn’t reach the server. Please try again." });
		} finally {
			setBusy(false);
		}
	};

	/** Sign out and go home. */
	const leave = () => {
		signingOut.current = true;
		signOut();
		navigate("/");
	};

	return (
		<div className="max-w-xl mx-auto w-full space-y-6">
			<h1 className="text-3xl font-bold">Your account</h1>

			<Card className="p-6 space-y-6">
				<div className="space-y-1">
					<p className="text-sm text-muted-foreground">Email</p>
					<p>{account.email}</p>
				</div>

				<form onSubmit={save} className="space-y-2">
					<Label htmlFor="account-username">Username</Label>
					<div className="flex gap-2">
						<Input
							id="account-username"
							autoComplete="username"
							required
							minLength={3}
							maxLength={24}
							value={username}
							onChange={(e) => { setUsername(e.target.value); setMessage(null); }}
						/>
						<Button type="submit" disabled={busy || unchanged || username.trim().length < 3}>
							{busy && <Loader2 className="animate-spin" aria-hidden="true" />}
							Save
						</Button>
					</div>
					{/* role="status": a quiet confirmation; errors use Alert's role="alert". */}
					{message?.kind === "saved" && <p role="status" className="text-sm text-muted-foreground">{message.text}</p>}
					{message?.kind === "error" && (
						<Alert variant="destructive">
							<AlertDescription>{message.text}</AlertDescription>
						</Alert>
					)}
				</form>

				<div className="border-t pt-4">
					<Button variant="outline" onClick={leave}>Sign out</Button>
				</div>
			</Card>

			<PlayerStatsSection />

			<Card className="p-6">
				<section aria-labelledby="your-events-heading" className="space-y-4">
					<div className="space-y-1">
						<h2 id="your-events-heading" className="text-xl font-medium">Your events</h2>
						<p className="text-sm text-muted-foreground">Suggest events for the game, and see and change the ones you’ve suggested.</p>
					</div>
					{/* Add one event by hand (the form at /my-events/new), or see them
					    all. A blocked contributor can't add, so they get only the list. */}
					<div className="flex flex-wrap gap-2">
						{!account.contributorBlocked && (
							<Button asChild>
								<Link to="/my-events/new">
									<Plus aria-hidden="true" />
									Add an event
								</Link>
							</Button>
						)}
						<Button asChild variant="outline">
							<Link to="/my-events">My events</Link>
						</Button>
					</div>
				</section>
			</Card>

			<Card className="p-6">
				<ApiKeysSection />
			</Card>
		</div>
	);
}
