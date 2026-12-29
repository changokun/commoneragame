import { useState, useEffect } from "react";
import { Link } from "react-router";
import { Button } from "./ui/button";
import { PlayCircle } from "lucide-react";
import { useAccount } from "../services/account";
import { getMyCurrentGameId } from "../services/myGames";
import { getSavedGameId } from "../services/storage";

/**
 * ResumeGameButton Component
 *
 * Links to the player's unfinished game, if there is one.
 * - Anonymous: the game this browser saved (services/storage.ts).
 * - Signed in: the account's latest unfinished game, which may have been
 *   started on another device, so the API is asked.
 *
 * @returns {JSX.Element | null} The Resume Game button if a game exists, otherwise null
 */
export function ResumeGameButton() {
	const [gameId, setGameId] = useState<string | null>(null);
	const accountId = useAccount()?._id;

	// useEffect: runs after the first render, and again when the player signs in
	// or out. The saved game shows at once; the account's replaces it.
	useEffect(() => {
		setGameId(getSavedGameId());
		if (!accountId) return;
		// `ignore` drops an answer for an account that has since signed out.
		let ignore = false;
		getMyCurrentGameId()
			.then((id) => { if (!ignore) setGameId(id); })
			.catch((err) => console.warn("Could not look up the account's game; using the saved one.", err));
		return () => { ignore = true; };
	}, [accountId]);

	// If no game ID found, don't render anything
	if (!gameId) {
		return null;
	}

	return (
		<Link to={`/play/${gameId}`} className="block">
			<Button variant="secondary" className="gap-2 w-full max-w-120">
				<PlayCircle className="h-4 w-4" />
				Resume Current Game
			</Button>
		</Link>
	);
}
