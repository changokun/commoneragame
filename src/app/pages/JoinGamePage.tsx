import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Lobby } from "../components/Lobby";

/**
 * JoinGamePage (/join-game/:code?): with a code, the game's waiting list, where
 * people join it. That address is the invite link. Without one, a field to type
 * the code.
 */
export function JoinGamePage() {
	const { code } = useParams();
	// key: another code is another game, so React starts the Lobby afresh.
	if (code) return <Lobby key={code} code={code} />;
	return <CodeForm />;
}

/** For players who got the code but not the link. */
function CodeForm() {
	const navigate = useNavigate();
	const [code, setCode] = useState("");
	const [error, setError] = useState<string | null>(null);

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault(); // or the browser would load a new page
		const digits = code.replace(/[\s-]/g, "");
		if (/^\d{9}$/.test(digits)) navigate(`/join-game/${digits}`);
		else setError("A game code has 9 digits.");
	};

	return (
		<div className="max-w-md mx-auto w-full space-y-6">
			<div className="space-y-2">
				<h1 className="text-3xl font-bold">Join a game</h1>
				<p className="text-muted-foreground">Did a friend send you a link? It takes you straight to the game. Otherwise, type the code here.</p>
			</div>
			<Card className="p-6">
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="game-code">Game code</Label>
						{/* inputMode: phones show their number keys */}
						<Input
							id="game-code"
							inputMode="numeric"
							autoComplete="off"
							autoFocus
							placeholder="123 456 789"
							className="tabular-nums"
							value={code}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "game-code-error" : undefined}
							onChange={(e) => { setCode(e.target.value); setError(null); }}
						/>
						{error && <p id="game-code-error" role="alert" className="text-sm text-destructive">{error}</p>}
					</div>
					<Button type="submit">Continue</Button>
				</form>
			</Card>
		</div>
	);
}
