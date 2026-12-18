import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Alert, AlertDescription } from "./ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "./ui/alert-dialog";
import { AccountError } from "../services/account";
import { createKey, listKeys, revokeKey, type ApiKey } from "../services/apiKeys";

/** A friendly message for any failed key request. */
const problem = (err: unknown) =>
	err instanceof AccountError ? err.message : "We couldn’t reach the server. Please try again.";

/** "15 Dec 2026": dates the player reads, in their own time zone. */
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** The name a key gets when the player leaves the name box empty. */
const DEFAULT_KEY_NAME = "AI assistant";

/**
 * ApiKeysSection: on the account page, the player's keys for their AI
 * assistant. They make a key (shown once, with a Copy button), see when
 * each key was last used, and revoke keys.
 *
 * State lives here, not in AccountPage, because nothing else needs it.
 */
export function ApiKeysSection() {
	// null = still loading the list.
	const [keys, setKeys] = useState<ApiKey[] | null>(null);
	const [name, setName] = useState("");
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// The secret of the key just made; shown until the player clicks Done.
	const [newKey, setNewKey] = useState<{ id: string; key: string; name: string } | null>(null);
	const [copied, setCopied] = useState(false);
	// The key the "Revoke?" dialog is asking about (null = dialog closed).
	const [revoking, setRevoking] = useState<ApiKey | null>(null);

	// useEffect: load the keys once when the section appears. The `active`
	// flag ignores an answer that arrives after the page has gone.
	useEffect(() => {
		let active = true;
		listKeys()
			.then((list) => active && setKeys(list))
			.catch((err) => {
				if (!active) return;
				setKeys([]);
				setError(problem(err));
			});
		return () => {
			active = false;
		};
	}, []);

	/** Make a key and show its secret. */
	const create = async (e: FormEvent) => {
		e.preventDefault();
		setCreating(true);
		setError(null);
		try {
			const { key, apiKey } = await createKey(name.trim() || DEFAULT_KEY_NAME);
			setKeys((list) => [apiKey, ...(list ?? [])]);
			setNewKey({ id: apiKey._id, key, name: apiKey.name });
			setCopied(false);
			setName("");
		} catch (err) {
			setError(problem(err));
		} finally {
			setCreating(false);
		}
	};

	/**
	 * Copy the new key. The clipboard API can be refused (some embedded or
	 * older browsers), so fall back to selecting the field and the older
	 * execCommand("copy"); if that fails too, ask the player to copy it.
	 */
	const copy = async () => {
		if (!newKey) return;
		try {
			await navigator.clipboard.writeText(newKey.key);
			setCopied(true);
			return;
		} catch {
			// Fall through to the older way.
		}
		const field = document.getElementById("api-key-secret") as HTMLInputElement | null;
		field?.select();
		if (field && document.execCommand("copy")) setCopied(true);
		else setError("Your browser didn’t allow copying. Select the key and copy it yourself.");
	};

	/** Revoke the key the dialog asked about. */
	const confirmRevoke = async () => {
		if (!revoking) return;
		const target = revoking;
		setRevoking(null);
		setError(null);
		try {
			await revokeKey(target._id);
			setKeys((list) => (list ?? []).filter((k) => k._id !== target._id));
			// Revoking the key just made: its secret is useless now, so hide it.
			setNewKey((shown) => (shown?.id === target._id ? null : shown));
			// The row (and the Revoke button that had focus) is gone; put focus
			// somewhere useful rather than letting it drop to the page body.
			document.getElementById("api-key-name")?.focus();
		} catch (err) {
			setError(problem(err));
		}
	};

	return (
		<section aria-labelledby="api-keys-heading" className="space-y-4">
			<div className="space-y-1">
				<h2 id="api-keys-heading" className="text-xl font-medium">Keys for your AI assistant</h2>
				<p className="text-sm text-muted-foreground">
					A key lets an AI assistant, like Claude, suggest events for the game in your name.
					Anyone who has a key can do that, so give it only to your assistant, and revoke it if it gets out.
				</p>
				<p className="text-sm text-muted-foreground">
					Give your assistant the key, and ask it to read{" "}
					<a href="/contribute.md" className="underline underline-offset-2 break-all">{`${window.location.origin}/contribute.md`}</a>
					{" "}first. The events it adds appear on your “My events” page.
				</p>
			</div>

			{newKey && (
				// role="status": screen readers announce the new key's arrival.
				<div role="status" className="rounded-md border p-4 space-y-3 bg-muted/50">
					<p className="text-sm">
						<span className="font-medium">Your new key “{newKey.name}”.</span> Copy it now: you won’t be able to see it again.
					</p>
					<div className="flex gap-2">
						<Input
							readOnly
							id="api-key-secret"
							aria-label="New API key"
							value={newKey.key}
							className="font-mono text-xs"
							onFocus={(e) => e.currentTarget.select()}
						/>
						<Button type="button" variant="outline" onClick={copy}>
							{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
							{copied ? "Copied" : "Copy"}
						</Button>
					</div>
					<Button type="button" size="sm" onClick={() => setNewKey(null)}>Done</Button>
				</div>
			)}

			<form onSubmit={create} className="space-y-2">
				<Label htmlFor="api-key-name">New key’s name (optional)</Label>
				<div className="flex gap-2">
					<Input
						id="api-key-name"
						aria-describedby="api-key-name-hint"
						maxLength={60}
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
					{/* Not disabled for an empty name: a greyed-out button doesn't
					    say what it's waiting for. */}
					<Button type="submit" disabled={creating}>
						{creating && <Loader2 className="animate-spin" aria-hidden="true" />}
						Make a key
					</Button>
				</div>
				<p id="api-key-name-hint" className="text-xs text-muted-foreground">
					Helps you tell your keys apart, for example “Claude”. Without one, it’s called “{DEFAULT_KEY_NAME}”.
				</p>
			</form>

			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			{keys === null ? (
				<p className="text-sm text-muted-foreground">Loading your keys…</p>
			) : keys.length === 0 ? (
				<p className="text-sm text-muted-foreground">You have no keys yet.</p>
			) : (
				<ul className="divide-y border rounded-md">
					{keys.map((k) => (
						<li key={k._id} className="flex items-center justify-between gap-4 p-3">
							<div className="min-w-0">
								<p className="font-medium truncate">{k.name}</p>
								<p className="text-xs text-muted-foreground">
									<span className="font-mono">{k.prefix}…</span> · Made {day(k.createdAt)} ·{" "}
									{k.lastUsedAt ? `Last used ${day(k.lastUsedAt)}` : "Never used"}
								</p>
							</div>
							<Button type="button" variant="outline" size="sm" onClick={() => setRevoking(k)}>
								Revoke
							</Button>
						</li>
					))}
				</ul>
			)}

			{/* Controlled dialog (open from state) rather than AlertDialogTrigger:
			    the trigger needs a ref on its button, and this project's ui/Button
			    drops refs on React 18. Radix still returns focus on close. */}
			<AlertDialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Revoke “{revoking?.name}”?</AlertDialogTitle>
						<AlertDialogDescription>
							The key stops working at once. An assistant using it will need a new key.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep it</AlertDialogCancel>
						<AlertDialogAction
							onClick={confirmRevoke}
							className="bg-destructive text-white hover:bg-destructive/90"
						>
							Revoke
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}
