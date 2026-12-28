import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { getContactApiKey } from "../config";
import { useAccount } from "../services/account";
import { ContactError, sendContactMessage } from "../services/contact";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

/** Long enough for any real message, and well under the API's 100 KB limit. */
const MAX_MESSAGE_LENGTH = 5000;

/**
 * ContactForm: an email address and a message, sent to us through the API.
 *
 * The browser checks the fields (`required`, `type`, `pattern`) before onSubmit
 * runs, so mistakes don't use up one of the visitor's few tries.
 */
export function ContactForm() {
	// useAccount: a signed-in player doesn't have to type their address. It's
	// only the starting value; useState ignores it after the first render.
	const account = useAccount();
	const [email, setEmail] = useState(account?.email ?? "");
	const [message, setMessage] = useState("");
	const [status, setStatus] = useState<"editing" | "sending" | "sent">("editing");
	const [error, setError] = useState<string | null>(null);

	const submit = async (e: FormEvent<HTMLFormElement>) => {
		// Without this, the browser would reload the page to submit the form.
		e.preventDefault();
		if (!message.trim()) {
			setError("Please write a message first.");
			return;
		}
		// Read the honeypot straight from the form: some programs change the page's
		// fields without React noticing, so state could miss it.
		const honeypot = String(new FormData(e.currentTarget).get("hp_topic") ?? "");
		setStatus("sending");
		setError(null);
		try {
			await sendContactMessage(email, message, honeypot);
			setStatus("sent");
		} catch (err) {
			// The fields keep their text, so nothing has to be typed again.
			setError(err instanceof ContactError ? err.message : "Something went wrong. Please try again.");
			setStatus("editing");
		}
	};

	if (!getContactApiKey()) {
		return <p className="text-muted-foreground">The contact form isn’t available right now. You can reach us on Discord.</p>;
	}

	if (status === "sent") {
		// role="status": screen readers announce it when it replaces the form.
		return (
			<div role="status" className="space-y-1">
				<p className="font-semibold">Thanks, your message is on its way.</p>
				<p className="text-muted-foreground">We’ll reply to {email.trim()} if it needs an answer.</p>
			</div>
		);
	}

	return (
		<form onSubmit={submit} className="space-y-4">
			<div className="space-y-2">
				<Label htmlFor="contact-email">Your email</Label>
				<Input
					id="contact-email"
					type="email"
					autoComplete="email"
					required
					// Browsers accept "me@home"; the API wants a dot after the @.
					pattern="\S+@\S+\.\S+"
					title="An address like name@example.com"
					value={email}
					onChange={(e) => setEmail(e.target.value)}
				/>
			</div>
			<div className="space-y-2">
				<Label htmlFor="contact-message">Message</Label>
				<Textarea
					id="contact-message"
					required
					maxLength={MAX_MESSAGE_LENGTH}
					className="min-h-32"
					value={message}
					onChange={(e) => setMessage(e.target.value)}
				/>
			</div>
			{/* Honeypot: a field for programs that fill in everything. It's moved off
			    the screen, since some skip fields with display: none. aria-hidden and
			    tabIndex keep it away from screen readers and the Tab key. */}
			<div aria-hidden="true" className="absolute -left-[9999px]">
				<label htmlFor="contact-topic">Leave this empty</label>
				<input id="contact-topic" name="hp_topic" type="text" tabIndex={-1} autoComplete="off" />
			</div>
			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}
			<Button type="submit" disabled={status === "sending"}>
				{status === "sending" && <Loader2 className="animate-spin" aria-hidden="true" />}
				Send message
			</Button>
			<p className="text-sm text-muted-foreground">
				We keep your message, email address and IP address, so we can reply and stop spam.
			</p>
		</form>
	);
}
