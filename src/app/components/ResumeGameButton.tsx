import { useState, useEffect } from "react";
import { Link } from "react-router";
import { Button } from "./ui/button";
import { PlayCircle } from "lucide-react";
import { getSavedGameId } from "../services/storage";

/**
 * ResumeGameButton Component
 * 
 * This component checks for a saved current game ID (services/storage.ts).
 * If a game ID exists, it renders a button that links to the play page for that game.
 * This allows users to quickly resume their in-progress game.
 * 
 * @returns {JSX.Element | null} The Resume Game button if a game exists, otherwise null
 */
export function ResumeGameButton() {
	const [gameId, setGameId] = useState<string | null>(null);

	// useEffect: read the saved game ID once, on mount (storage is read after
	// the first render, so the page never waits on it)
	useEffect(() => {
		const savedGameId = getSavedGameId();
		if (savedGameId) {
			setGameId(savedGameId);
		}
	}, []);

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
