import { Link } from "react-router";
import { Check, UserPlus } from "lucide-react";
import { Button } from "./ui/button";

/**
 * Where a guest's result stands:
 * - offer: a guest finished the game, and can save it with an account
 * - saved: they came back from signing in, and the game is the account's now
 * - pending: they signed in, but moving the game to the account failed.
 *   claimGuest() (services/account.ts) tries again every time the site loads.
 */
export type SaveResultState = "offer" | "saved" | "pending";

interface SaveResultProps {
	state: SaveResultState;
	/** The name in this game: what the guest typed, or the account's username */
	name: string;
	/** Where to come back to after signing in */
	returnTo: string;
}

/**
 * SaveResult: the end screen's offer to keep a guest's result, and what came of
 * it. Saving is signing in: the account then gets everything this guest played.
 */
export function SaveResult({ state, name, returnTo }: SaveResultProps) {
	return (
		// shrink-0: the end screen's column scrolls, and would otherwise squeeze this.
		<div className="w-full shrink-0 space-y-3 rounded-xl border border-border bg-background/70 px-5 py-4 text-sm backdrop-blur-sm">
			{state === "offer" && (
				<>
					<p>
						You’re playing as a guest. With a free account you keep the result of every game you’ve played here
						as <strong className="break-words">{name}</strong>. There’s no password.
					</p>
					{/* An outline button: the screen's one Ink button is "Play again". */}
					<Button asChild variant="outline" className="w-full">
						<Link to={`/sign-in?next=${encodeURIComponent(returnTo)}`}>
							<UserPlus aria-hidden="true" />
							Save this result
						</Link>
					</Button>
				</>
			)}
			{state === "saved" && (
				<p role="status">
					<Check aria-hidden="true" className="mr-1 inline size-4 align-text-bottom" />
					Saved to your account, <strong className="break-words">{name}</strong>.{" "}
					<Link to="/account" className="whitespace-nowrap underline">See your results</Link>
				</p>
			)}
			{state === "pending" && (
				<p role="status">
					You’re signed in, but we couldn’t save this result yet. Reload the page to try again.
				</p>
			)}
		</div>
	);
}
