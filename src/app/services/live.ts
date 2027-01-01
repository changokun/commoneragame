/**
 * Live updates: a game on several devices changes while you watch.
 *
 * The API (game-phase-api `games/common-era/live/`) keeps a WebSocket open and
 * sends the whole game after every change. Moves don't go through it: they stay
 * ordinary API calls. So nothing is lost when the connection drops. Until it's
 * back, this asks for the game every few seconds instead, which also makes
 * games work on networks that block WebSockets (some schools do).
 *
 * Plain TypeScript, no React. Components use the hook in ../hooks/useLiveGame.ts.
 */

import { getApiUrl } from "../config";
import type { SeatView } from "../game/race";
import type { GameState } from "../types";
import { getToken } from "./auth";

/** A place in the timeline, as the events on either side of it. */
export interface Gap {
	earlierEventId?: string;
	laterEventId?: string;
}

/** A placement somebody made. `seat` is their index in the game's seats. */
export interface LiveMove {
	eventId: string;
	success: boolean;
	seat: number;
}

/** An emoji for the player whose turn it is (game/reactions.ts). `player` sent it. */
export interface LiveReaction {
	reaction: string;
	player: string;
}

/** What can arrive. The API's live/server.js has the same list. */
export type LiveMessage =
	| { type: "game"; game: GameState; gap?: Gap | null; view?: SeatView | null; move?: LiveMove; from?: string }
	| { type: "online"; players: string[] }
	| { type: "considering"; gap: Gap | null }
	// Competitive games: what the current player has on screen; null = their own timeline
	| { type: "looking"; view: SeatView | null }
	| ({ type: "reaction" } & LiveReaction)
	| { type: "gone" };

/**
 * This page's own random id, sent with every change it makes (the header
 * X-Live-Client). It comes back as `from`, so a page can tell its own moves
 * from the others'. A player id couldn't: one player may have two tabs open.
 */
export const PAGE_ID = Math.random().toString(36).slice(2);

const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 15_000;
const POLL_MS = 4_000;
const CONSIDER_EVERY_MS = 150;

/** An open live game. */
export interface LiveGame {
	/** Show the others which gap this player is looking at (null = none). */
	consider: (gap: Gap | null) => void;
	/** Competitive games: show the others whose cards this player is looking at (null = their own timeline). */
	look: (view: SeatView | null) => void;
	/** Send the player whose turn it is an emoji, by its id. Lost without a connection. */
	react: (id: string) => void;
	close: () => void;
}

/**
 * Follow a game until close() is called.
 * @param gameId - the game
 * @param onMessage - called for everything that arrives, including games
 *   fetched while there's no connection
 * @param onConnection - called with false when the connection drops, and with
 *   true when it's there
 */
export function openLiveGame(
	gameId: string,
	onMessage: (message: LiveMessage) => void,
	onConnection: (isConnected: boolean) => void,
): LiveGame {
	let socket: WebSocket | null = null;
	let isClosed = false;
	let retryMs = FIRST_RETRY_MS;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	let pollTimer: ReturnType<typeof setInterval> | undefined;

	/** Without a connection: fetch the game like a page load does. */
	const poll = async () => {
		if (document.hidden) return; // nobody's looking; save the phone's battery
		try {
			const response = await fetch(`${getApiUrl()}/games/${gameId}`);
			if (response.ok && !isClosed) onMessage({ type: "game", game: await response.json() });
		} catch {
			// offline: try again next time
		}
	};
	const startPolling = () => { pollTimer ??= setInterval(poll, POLL_MS); };
	const stopPolling = () => { clearInterval(pollTimer); pollTimer = undefined; };

	const connect = () => {
		clearTimeout(retryTimer);
		// http://... becomes ws://..., and https://... becomes wss://...
		const current = new WebSocket(`${getApiUrl().replace(/^http/, "ws")}/live`);
		socket = current;
		current.onopen = () => current.send(JSON.stringify({ type: "hello", gameId, token: getToken() }));
		current.onmessage = (event) => {
			if (isClosed) return;
			const message: LiveMessage = JSON.parse(event.data);
			if (message.type === "game") {
				// The first game is the answer to "hello": we're connected.
				retryMs = FIRST_RETRY_MS;
				stopPolling();
				onConnection(true);
			}
			if (message.type === "gone") close();
			onMessage(message);
		};
		// Also called when connecting fails.
		current.onclose = () => {
			if (isClosed || socket !== current) return;
			socket = null;
			onConnection(false);
			startPolling();
			// Wait longer each time, and not exactly as long as everybody else:
			// after an API restart they'd all come back in the same second.
			retryTimer = setTimeout(connect, retryMs * (0.75 + Math.random() / 2));
			retryMs = Math.min(retryMs * 2, LONGEST_RETRY_MS);
		};
	};

	// Back from another app or a locked screen: don't wait for the next try.
	const onVisible = () => {
		if (document.hidden || socket) return;
		retryMs = FIRST_RETRY_MS;
		connect();
		poll();
	};
	document.addEventListener("visibilitychange", onVisible);
	window.addEventListener("online", onVisible);

	// At most one "consider" message per CONSIDER_EVERY_MS, and always the
	// latest one: a mouse crosses many gaps on its way.
	let considered: Gap | null = null;
	let considerTimer: ReturnType<typeof setTimeout> | undefined;
	const consider = (gap: Gap | null) => {
		considered = gap;
		considerTimer ??= setTimeout(() => {
			considerTimer = undefined;
			if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "consider", gap: considered }));
		}, CONSIDER_EVERY_MS);
	};

	// Once per tap, so there's nothing to hold back.
	const look = (view: SeatView | null) => {
		if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "look", view }));
	};

	// Each click is sent at once, unlike the gaps: every one of them counts.
	const react = (id: string) => {
		if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "react", reaction: id }));
	};

	function close() {
		isClosed = true;
		clearTimeout(retryTimer);
		clearTimeout(considerTimer);
		stopPolling();
		document.removeEventListener("visibilitychange", onVisible);
		window.removeEventListener("online", onVisible);
		socket?.close();
	}

	connect();
	return { consider, look, react, close };
}
