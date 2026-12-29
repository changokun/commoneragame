import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Loader2 } from "lucide-react";
import { Honeypot, readHoneypot } from "../components/Honeypot";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";
import { AccountError, completeSignup, getSignInQuestion, requestCode, verifyCode, type SignInQuestion } from "../services/account";

/** Which part of the sign-in the player is on. */
type Step = "email" | "code" | "username";

/** Seconds before "Send a new code" works again (the API's cooldown). */
const RESEND_SECONDS = 60;

/**
 * SignInPage: sign up or sign in with an emailed code, no password.
 *
 * One page, three steps, kept in `step` state:
 *   1. email:    the player types an address and answers a simple history
 *                question, which keeps bots out; we ask the API to email a code
 *   2. code:     they paste the code from the email
 *   3. username: only for a new email, they pick a username
 * Then they go to `?next=` (or /account).
 *
 * Each step is a <form>, so Enter submits it. Each step's field has
 * autoFocus: it mounts fresh when its step appears, so focus moves there,
 * which also tells screen-reader users the page moved on. (A ref wouldn't
 * work: this project's ui/Input doesn't forward refs on React 18.)
 */
export function SignInPage() {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	// Only follow local paths, so a crafted link can't send players elsewhere.
	const next = searchParams.get("next")?.startsWith("/") ? searchParams.get("next")! : "/account";

	const [step, setStep] = useState<Step>("email");
	const [email, setEmail] = useState("");
	// undefined = still loading, null = there is none (see getSignInQuestion)
	const [question, setQuestion] = useState<SignInQuestion | null | undefined>(undefined);
	const [answer, setAnswer] = useState("");
	const [code, setCode] = useState("");
	const [username, setUsername] = useState("");
	const [signupToken, setSignupToken] = useState("");
	const [devCode, setDevCode] = useState<string | null>(null);
	// The API is getting too many requests from new addresses (see requestCode).
	const [apiBusy, setApiBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [resendIn, setResendIn] = useState(0);

	// useEffect: count down the resend wait once a second while it's above 0.
	// The cleanup clears the timer if the page closes or the count changes.
	useEffect(() => {
		if (resendIn <= 0) return;
		const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
		return () => clearTimeout(timer);
	}, [resendIn]);

	// Get a new question each time the email step appears, also after "Use a
	// different email". `ignore` drops an answer that comes too late: after
	// leaving the step, or from the extra run React does in development.
	useEffect(() => {
		if (step !== "email") return;
		let ignore = false;
		setQuestion(undefined);
		setAnswer("");
		// The site is in English for now. Pass the player's language here once
		// there are others.
		getSignInQuestion("en").then((q) => { if (!ignore) setQuestion(q); });
		return () => { ignore = true; };
	}, [step]);

	/**
	 * Run an API call with the busy flag and error message handled.
	 * AccountError messages come from the API and are written for players.
	 */
	const run = async (action: () => Promise<void>) => {
		setBusy(true);
		setError(null);
		try {
			await action();
		} catch (err) {
			setError(err instanceof AccountError ? err.message : "We couldn’t reach the server. Please try again.");
		} finally {
			setBusy(false);
		}
	};

	/** Step 1: email the code (also used by "Send a new code"). */
	const sendCode = (e?: FormEvent<HTMLFormElement>) => {
		e?.preventDefault();
		// Read it now: after the first `await`, e.currentTarget is null. "Send a
		// new code" is on another form, without the hidden field; it sends the
		// same answer again.
		const honeypot = e ? readHoneypot(e.currentTarget) : "";
		return run(async () => {
			const result = await requestCode(email, { answer: question ? answer : undefined, questionToken: question?.token, honeypot });
			setApiBusy(Boolean(result.busy));
			setDevCode(result.devCode ?? null);
			setCode("");
			setResendIn(RESEND_SECONDS);
			setStep("code");
		});
	};

	/** Step 2: check the code. */
	const checkCode = (e: FormEvent) => {
		e.preventDefault();
		return run(async () => {
			const result = await verifyCode(email, code);
			if (result.kind === "signedIn") {
				navigate(next);
			} else {
				setSignupToken(result.signupToken);
				setStep("username");
			}
		});
	};

	/** Step 3: create the account. */
	const createAccount = (e: FormEvent) => {
		e.preventDefault();
		return run(async () => {
			await completeSignup(signupToken, username);
			navigate(next);
		});
	};

	return (
		<div className="max-w-md mx-auto w-full space-y-6">
			<div className="space-y-2">
				<h1 className="text-3xl font-bold">Sign in</h1>
				<p className="text-muted-foreground">
					New here? This creates your account. There’s no password: we email you a code instead.
				</p>
			</div>

			<Card className="p-6 space-y-4">
				{step === "email" && (
					<form onSubmit={sendCode} className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="signin-email">Email</Label>
							<Input
								id="signin-email"
								type="email"
								autoComplete="email"
								required
								autoFocus
								value={email}
								onChange={(e) => setEmail(e.target.value)}
							/>
						</div>
						{question && (
							<div className="space-y-2">
								<Label htmlFor="signin-answer" className="leading-normal">{question.text}</Label>
								{/* inputMode: phones show their number keys. Any answer is accepted
								    here; only the API knows whether it's right. */}
								<Input
									id="signin-answer"
									inputMode="numeric"
									autoComplete="off"
									required
									maxLength={40}
									placeholder="A year, like 1850"
									aria-describedby="signin-answer-help"
									value={answer}
									onChange={(e) => setAnswer(e.target.value)}
								/>
								<p id="signin-answer-help" className="text-sm text-muted-foreground">
									An easy one, to keep bots out. You’ll only get the email if it’s right.
								</p>
							</div>
						)}
						<Honeypot id="signin-topic" />
						<Button
							type="submit"
							className="w-full"
							disabled={busy || !email.trim() || question === undefined || (question !== null && !answer.trim())}
						>
							{busy && <Loader2 className="animate-spin" aria-hidden="true" />}
							Email me a code
						</Button>
						{/* The check itself is in services/botCheck.ts, called by requestCode(). */}
						<p className="text-sm text-muted-foreground">
							To stop spam, your browser does a quick automatic check. See our{" "}
							<Link to="/privacy" className="underline">privacy policy</Link>.
						</p>
					</form>
				)}

				{step === "code" && (
					<form onSubmit={checkCode} className="space-y-4">
						{apiBusy ? (
							<p className="text-sm">
								We’re getting unusually many requests today. If <strong>{email}</strong> already has an account,
								a code is on its way and works for 15 minutes. If you’re new, please try again tomorrow, or{" "}
								<Link to="/contact" className="underline">write to us</Link>.
							</p>
						) : (
							<p className="text-sm">
								We sent a code to <strong>{email}</strong>. It works for 15 minutes.
							</p>
						)}
						{/* Everyone sees this, whatever they answered: the API doesn't tell us. */}
						<p className="text-sm text-muted-foreground">
							No email after a few minutes? Check your spam folder. If it isn’t there, choose “Use a different
							email” to go back, and check your address and your answer to the question.
						</p>
						{/* Only the API's local test mode sends this; never on the live site. */}
						{devCode && (
							<p className="text-sm rounded-md bg-muted p-2">
								Test mode, no email sent. Your code is <code className="font-mono font-semibold">{devCode}</code>
							</p>
						)}
						<div className="space-y-2">
							<Label htmlFor="signin-code">Code</Label>
							{/* autocomplete="one-time-code" lets phones offer the code from the email. */}
							<Input
								autoFocus
								id="signin-code"
								autoComplete="one-time-code"
								autoCapitalize="characters"
								spellCheck={false}
								required
								placeholder="ABCD-2345"
								className="font-mono tracking-widest uppercase"
								value={code}
								onChange={(e) => setCode(e.target.value)}
							/>
						</div>
						<Button type="submit" className="w-full" disabled={busy || !code.trim()}>
							{busy && <Loader2 className="animate-spin" aria-hidden="true" />}
							Continue
						</Button>
						<div className="flex flex-wrap justify-between gap-2 text-sm">
							<Button type="button" variant="link" className="px-0" onClick={() => { setStep("email"); setError(null); }}>
								Use a different email
							</Button>
							<Button type="button" variant="link" className="px-0" disabled={busy || resendIn > 0} onClick={() => sendCode()}>
								{resendIn > 0 ? `Send a new code (${resendIn}s)` : "Send a new code"}
							</Button>
						</div>
					</form>
				)}

				{step === "username" && (
					<form onSubmit={createAccount} className="space-y-4">
						<p className="text-sm">Welcome! Pick a username to finish creating your account.</p>
						<div className="space-y-2">
							<Label htmlFor="signin-username">Username</Label>
							<Input
								autoFocus
								id="signin-username"
								autoComplete="username"
								required
								minLength={3}
								maxLength={24}
								aria-describedby="signin-username-help"
								value={username}
								onChange={(e) => setUsername(e.target.value)}
							/>
							<p id="signin-username-help" className="text-sm text-muted-foreground">
								3 to 24 characters. Only the game’s admins see it for now.
							</p>
						</div>
						<Button type="submit" className="w-full" disabled={busy || username.trim().length < 3}>
							{busy && <Loader2 className="animate-spin" aria-hidden="true" />}
							Create account
						</Button>
					</form>
				)}

				{/* role="alert" (inside Alert): screen readers read errors out as they appear. */}
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
			</Card>
		</div>
	);
}
