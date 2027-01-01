import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { Button } from "../components/ui/button";
import { isHost } from "../game/turns";
import { useLiveGame } from "../hooks/useLiveGame";
import { ensureVerifiedAuth } from "../services/auth";
import { getInvite } from "../services/multiplayer";
import type { GameState } from "../types";
import { NewGamePage } from "./NewGamePage";

/**
 * GameSettingsPage (/join-game/:code/settings): the host changes the settings
 * of a game on several devices while it waits for players. It's the New Game
 * form, filled in from the game. Anybody else, and a game that has started,
 * goes to the waiting list, which knows what to do with them.
 */
export function GameSettingsPage() {
	const { code = "" } = useParams();
	const [game, setGame] = useState<GameState | null>(null);
	const [playerId, setPlayerId] = useState<string>();
	const [error, setError] = useState<string | null>(null);

	// useEffect: find out who this is, and get the game.
	useEffect(() => {
		let ignore = false; // set when the page closes before the answers are here
		(async () => {
			try {
				const id = await ensureVerifiedAuth();
				const invited = await getInvite(code);
				if (ignore) return;
				setPlayerId(id);
				setGame(invited);
			} catch (err) {
				if (!ignore) setError((err as Error).message);
			}
		})();
		return () => { ignore = true; };
	}, [code]);

	// Stay connected, so the friends who wait still see the host online. The form
	// reads the game only once, so news about it doesn't undo what's being typed.
	useLiveGame(game?._id ?? null, ({ game: next }) => setGame(next), playerId);

	if (error) {
		return (
			<div className="max-w-md mx-auto w-full space-y-4">
				<h1 className="text-3xl font-bold">Change the game settings</h1>
				<p role="alert">{error}</p>
				<Button asChild variant="outline"><Link to={`/join-game/${code}`}>Back to the waiting list</Link></Button>
			</div>
		);
	}
	if (!game) return <p className="text-center text-muted-foreground">Loading game…</p>;
	if (game.state.state !== "lobby" || !isHost(game, playerId)) return <Navigate to={`/join-game/${code}`} replace />;
	return <NewGamePage editing={game} />;
}
