import { Link } from "react-router";
import { CircleUser } from "lucide-react";
import { useAccount } from "../services/account";

interface AccountLinkProps {
	/** Where to go after signing in, like "/play/123". Left out: the account page. */
	returnTo?: string;
	/** Extra Tailwind classes, to place the link in its header. */
	className?: string;
}

/**
 * The account link in the page headers. Signed in: the username, linking to
 * the account page. Otherwise: "Sign in".
 *
 * RootLayout and the play page each have their own header, so the link is a
 * component they share instead of the same code twice.
 */
export function AccountLink({ returnTo, className = "" }: AccountLinkProps) {
	// useAccount: re-renders the link when the player signs in, renames or signs out.
	const account = useAccount();
	const signInAddress = returnTo ? `/sign-in?next=${encodeURIComponent(returnTo)}` : "/sign-in";

	return (
		<Link
			to={account ? "/account" : signInAddress}
			className={`inline-flex min-w-0 items-center gap-1.5 text-sm font-medium hover:underline ${className}`}
		>
			<CircleUser aria-hidden="true" className="size-4 shrink-0" />
			{/* truncate + min-w-0: a long username is cut off with "…" instead of
			    pushing the rest of a narrow header aside. */}
			<span className="truncate">{account ? account.username : "Sign in"}</span>
		</Link>
	);
}
