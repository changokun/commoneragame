import { useCallback, useEffect, useRef, useState } from "react";
import { openLiveGame, type Gap, type LiveGame, type LiveMessage } from "../services/live";

/** A game that arrived, with what is known about the change. */
export type LiveGameUpdate = Extract<LiveMessage, { type: "game" }>;

interface LiveState {
	/** Ids of the players who have the game open; null until we know */
	online: string[] | null;
	/** The gap the current player is looking at */
	gap: Gap | null;
	isConnected: boolean;
}

/**
 * React hook: follow a game on several devices (services/live.ts).
 *
 * @param gameId - the game, or null for none (a game on one device). Hooks
 *   can't be called conditionally, so "don't" has to be a value.
 * @param onGame - called with the new game after every change, by anybody
 * @param identity - who this player is. A change (joining, signing in) opens a
 *   new connection, because the API asks who you are only when it opens.
 */
export function useLiveGame(gameId: string | null, onGame: (update: LiveGameUpdate) => void, identity?: string) {
	const [state, setState] = useState<LiveState>({ online: null, gap: null, isConnected: false });
	const live = useRef<LiveGame | null>(null);

	// The effect below must always call the newest onGame, without reconnecting
	// each time it changes (it's a new function on every render). A ref is a box
	// that keeps its identity while what's in it changes.
	const latestOnGame = useRef(onGame);
	useEffect(() => { latestOnGame.current = onGame; });

	// useEffect: connect when the game is known, and disconnect (the returned
	// function) when it changes or the page closes.
	useEffect(() => {
		if (!gameId) return;
		const game = openLiveGame(
			gameId,
			(message) => {
				if (message.type === "online") setState((previous) => ({ ...previous, online: message.players }));
				if (message.type === "considering") setState((previous) => ({ ...previous, gap: message.gap }));
				if (message.type === "game") {
					// Without a connection (a fetched game) nobody can show a gap.
					setState((previous) => ({ ...previous, gap: message.gap ?? null }));
					latestOnGame.current(message);
				}
			},
			(isConnected) => setState((previous) => (
				// Not connected: we don't know who's there, so don't claim they left.
				isConnected ? { ...previous, isConnected } : { online: null, gap: null, isConnected }
			)),
		);
		live.current = game;
		return () => {
			live.current = null;
			game.close();
		};
	}, [gameId, identity]);

	const consider = useCallback((gap: Gap | null) => live.current?.consider(gap), []);
	return { ...state, consider };
}
