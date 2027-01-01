import { useCallback, useEffect, useRef, useState } from "react";
import type { SeatView } from "../game/race";
import { openLiveGame, type Gap, type LiveGame, type LiveMessage, type LiveReaction } from "../services/live";

/** A game that arrived, with what is known about the change. */
export type LiveGameUpdate = Extract<LiveMessage, { type: "game" }>;

interface LiveState {
	/** Ids of the players who have the game open; null until we know */
	online: string[] | null;
	/** The gap the current player is looking at */
	gap: Gap | null;
	/** Competitive games: whose cards they're looking at; null = their own timeline */
	view: SeatView | null;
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
	const [state, setState] = useState<LiveState>({ online: null, gap: null, view: null, isConnected: false });
	const live = useRef<LiveGame | null>(null);
	// Whose turn it was in the latest game, to notice when it passes.
	const turn = useRef<number | undefined>(undefined);
	// Whoever wants to hear about emoji. Not state: an emoji is something that
	// happens, not something the page shows from then on.
	const reactionListeners = useRef(new Set<(reaction: LiveReaction) => void>());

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
				if (message.type === "looking") setState((previous) => ({ ...previous, view: message.view }));
				if (message.type === "reaction") reactionListeners.current.forEach((listener) => listener(message));
				if (message.type === "game") {
					// Without a connection (a fetched game) nobody can show a gap.
					// The view comes with the first game only. After that it stays until
					// "looking" changes it, or somebody else gets the turn.
					setState((previous) => ({
						...previous,
						gap: message.gap ?? null,
						view: message.view !== undefined ? message.view
							: message.game.state.currentTurn === turn.current ? previous.view : null,
					}));
					turn.current = message.game.state.currentTurn;
					latestOnGame.current(message);
				}
			},
			(isConnected) => setState((previous) => (
				// Not connected: we don't know who's there, so don't claim they left.
				isConnected ? { ...previous, isConnected } : { online: null, gap: null, view: null, isConnected }
			)),
		);
		live.current = game;
		return () => {
			live.current = null;
			game.close();
		};
	}, [gameId, identity]);

	const consider = useCallback((gap: Gap | null) => live.current?.consider(gap), []);
	const look = useCallback((view: SeatView | null) => live.current?.look(view), []);
	const react = useCallback((id: string) => live.current?.react(id), []);
	/** Call the listener for every emoji that arrives. Returns the function that stops it. */
	const onReaction = useCallback((listener: (reaction: LiveReaction) => void) => {
		reactionListeners.current.add(listener);
		return () => { reactionListeners.current.delete(listener); };
	}, []);
	return { ...state, consider, look, react, onReaction };
}
