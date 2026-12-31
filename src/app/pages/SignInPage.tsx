import { useNavigate, useSearchParams } from "react-router";
import { SignInForm } from "../components/SignInForm";
import { Card } from "../components/ui/card";

/**
 * SignInPage (/sign-in): sign up or sign in with an emailed code. The steps are
 * in SignInForm; afterwards the player goes to `?next=` (or /account).
 */
export function SignInPage() {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	// Only follow local paths, so a crafted link can't send players elsewhere.
	const next = searchParams.get("next")?.startsWith("/") ? searchParams.get("next")! : "/account";

	return (
		<div className="max-w-md mx-auto w-full space-y-6">
			<div className="space-y-2">
				<h1 className="text-3xl font-bold">Sign in</h1>
				<p className="text-muted-foreground">
					New here? This creates your account. There’s no password: we email you a code instead.
				</p>
			</div>

			<Card className="p-6">
				<SignInForm onDone={() => navigate(next)} />
			</Card>
		</div>
	);
}
