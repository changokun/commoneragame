import { useParams, useNavigate, useLocation, useSearchParams, Navigate } from "react-router";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { Button } from "../components/ui/button";
import { GameEndScreen } from "../components/GameEndScreen";
// All local storage (event cache, saved game, one-time guides) goes through
// services/storage.ts, which survives deploys and never throws on bad data.
import { readEventCache, cacheEvents, getSavedGameId, saveGameId, forgetGame, forgetSavedGameId, clearEventCaches, isEmojiMuted, markMistakeGuideSeen, saveEmojiMuted } from "../services/storage";
import { GameState, UserSession, Event, Strike, MistakeMode } from "../types";
import { createNetworkErrorModal, ApiError, NetworkError, ErrorModalConfig, DevelopmentError, InvalidMoveError } from "../errors";
import { ErrorModalDialog } from "../errors/ErrorModalDialog";
import { DrawPanelHorizontal } from "../components/DrawPanelHorizontal";
import { DrawPanelVertical } from "../components/DrawPanelVertical";
import { ensureVerifiedAuth, getGuestName, playerFetch } from "../services/auth";
import { PAGE_ID } from "../services/live";
import { useLiveGame, type LiveGameUpdate } from "../hooks/useLiveGame";
import { PlayersBar } from "../components/PlayersBar";
import { FollowSwitch } from "../components/play/FollowSwitch";
import { HandoverScreen } from "../components/play/HandoverScreen";
import { PlayerTabs, TAB_STRIP } from "../components/play/PlayerTabs";
import { CardStrip } from "../components/play/CardStrip";
import { EmojiLayer } from "../components/play/EmojiLayer";
import { PlayHeader } from "../components/play/PlayHeader";
import { SeatBar } from "../components/play/SeatBar";
import { SeatLostDialog, SignInAgainDialog } from "../components/play/PlayDialogs";
import type { ScrollMemory } from "../hooks/useKeptScroll";
import { TimelineArea } from "../components/play/TimelineArea";
import { becomeGuest, gameAddress, playAgain } from "../services/multiplayer";
import { getStoredAccount, isGuestWaiting, useAccount } from "../services/account";
import { getApiUrl } from "../config";
import { countMistakes, mistakeModeOf, getGameEndResult, describeTeamEnd } from "../game/gameEnd";
import { describeDraw, describeCorrectMove, describeIncorrectMove, describeTurn, describeTurnElsewhere, describeTheirDraw, describeTheirMove, describeTheirSteal, describeGap, describePoint } from "../game/announcements";
import { currentPlayerName, isHost, isHotSeat, isMultiDevice, isTeamGame, isTurnOf, mayPlay, nextTurn } from "../game/turns";
import { gapStatuses, sortEventsByDate } from "../game/placement";
import { describeLastRound, describeLooking, gameOfSeat, isRace, lootFor, outText, raceResult, seatIndexOf, shownView, tabOrder, victimName, type Seat, type SeatView } from "../game/race";

/**
 * How many timeline gaps the drawn card's earlier misses rule out, for the
 * draw announcement. Timeline works this out too, from the same event cache
 * and the same rule (gapStatuses in ../game/placement.ts).
 *
 * @param gameId - the game, for its event cache key
 * @param timelineIds - ids of the placed events
 * @param drawnCard - the card in hand
 */
function countRuledOutGaps(gameId: string | null | undefined, timelineIds: string[], drawnCard: Event): number {
	if (!gameId || !drawnCard.strikes?.length) return 0;
	const cache = readEventCache(gameId);
	const timeline = timelineIds.map((id) => cache[String(id)]).filter(Boolean);
	if (timeline.length !== timelineIds.length) return 0; // cache not ready; say nothing rather than a wrong count
	return gapStatuses(sortEventsByDate(timeline), drawnCard, cache).filter((status) => status !== "open").length;
}

/**
 * The first-mistake guide text: what a lost heart means in this game's mode.
 * (The count itself is in the hearts bar and the spoken announcement.)
 *
 * @param mode - the game's mistake mode
 */
function mistakeGuideText(mode: MistakeMode): string {
	return mode === "permanent"
		? "That mistake cost a heart, for good: mistakes are permanent. You can still try the card again from your missed pile."
		: "That mistake cost a heart. Place the missed card correctly later and you'll win its hearts back.";
}

/** The old list if the new one is the same, so React sees that nothing changed. */
const keepIfSame = (before: string[] | undefined, after: string[]): string[] =>
	(before?.length === after.length && before.every((id, index) => id === after[index]) ? before : after);

/** How long to stay where a card was just placed, before following the next player. */
const LINGER_MS = 2500;

interface GameScreenProps {
	/** The game to show */
	gameId: string;
}

/**
 * The page at /play/:gameId?: works out which game to show, and sends players
 * without one to the home page.
 *
 * It's separate from GameScreen because React needs a component to call the
 * same hooks on every render, so GameScreen can't stop halfway when there's no
 * game. Here the choice comes after the last hook.
 */
export function PlayPage() {
	const { gameId: urlGameId } = useParams();
	const location = useLocation();

	// gameId comes from the address or the saved game (services/storage.ts).
	// We don't use useState because it's computed, never set.
	// useMemo: read the saved game again only after a navigation (each has its own
	// location.key). It's forgotten when the game ends or the player is signed
	// out, and this page must keep showing its game then.
	const gameId = useMemo(() => urlGameId || getSavedGameId() || null, [urlGameId, location.key]);

	// <Navigate> redirects when it renders. Calling navigate() during a render
	// doesn't work: React Router ignores it on the first one. `replace` keeps
	// this address out of the history, so Back doesn't lead here again.
	if (!gameId) return <Navigate to="/" replace />;

	// key: another game is another screen. Without it, "Play again" would show
	// the new game with the old one's leftovers, because React keeps the state.
	return <GameScreen key={gameId} gameId={gameId} />;
}

/** The game itself: owns the game's state and every move the player makes. */
function GameScreen({ gameId }: GameScreenProps) {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams(); // what comes after "?" in the address

	// ==========================================================================
	// USER SESSION
	// ==========================================================================
	// User session is GLOBAL - it represents the person in front of the screen
	// It is NOT scoped to a specific game
	// When a game is loaded, we match this user against the game's players array
	// If there's a match, the user is a participant; otherwise, they're a spectator
	const [userSession, setUserSession] = useState<UserSession | null>(null);
	const [isLoadingSession, setIsLoadingSession] = useState(true);

	// useAccount re-renders this page when the player is signed out, here (the
	// API rejected an expired token) or in another tab.
	const account = useAccount();
	// Who was signed in when the page opened. useState keeps its first value, so
	// this still says whose game it was after the account is gone.
	const [accountAtStart] = useState(account);
	// The API refused a call because the game is somebody's account game.
	const [wasRefused, setWasRefused] = useState(false);
	const [signInDismissed, setSignInDismissed] = useState(false);

	/**
	 * playerFetch() for this game's routes. The API lets only the owner change
	 * an account's game, so each call needs the player's token. A 403 opens the
	 * "Sign in to keep playing" dialog (unless somebody is signed in).
	 */
	const gameFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
		// X-Live-Client: on several devices, this change comes back to us over the
		// live connection, and this says that it was ours.
		const response = await playerFetch(`${getApiUrl()}/games/${gameId}${path}`, {
			...init, headers: { ...init.headers, "X-Live-Client": PAGE_ID },
		});
		if (response.status === 403) setWasRefused(true);
		return response;
	};

	// Flag to indicate if the current user is a spectator (not a player in this game)
	// This is computed based on whether userSession._id matches any player in gameState.players
	const [isSpectator, setIsSpectator] = useState(false);

	// Flag to indicate if the current user is the one whose turn it is
	// This is computed based on whether the user matches the current player
	const [isUserTurn, setIsUserTurn] = useState(false);

	// ==========================================================================
	// GAME STATE
	// ==========================================================================
	const [gameState, setGameState] = useState<GameState | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	const [isPaused, setIsPaused] = useState(false);
	const [drawnCard, setDrawnCard] = useState<Event | null>(null);
	const [newlyPlacedId, setNewlyPlacedId] = useState<string | null>(null);
	const [newlyIncorrectId, setNewlyIncorrectId] = useState<string | null>(null);
	const [showEndScreen, setShowEndScreen] = useState(true);
	const [errorModal, setErrorModal] = useState<ErrorModalConfig | null>(null);
	const [allExpanded, setAllExpanded] = useState<boolean | null>(true);
	const [playerSurrendered, setPlayerSurrendered] = useState(false);

	// Track whether we've already updated the game state to 'complete' to avoid infinite loops
	const [hasUpdatedGameStateToComplete, setHasUpdatedGameStateToComplete] = useState(false);

	// useState: the latest sentence for screen readers (see src/app/game/announcements.ts).
	// `id` changes on every announcement so the same sentence twice in a row
	// (two identical misses, say) is still read out: React remounts the text.
	const [announcement, setAnnouncement] = useState<{ id: number; text: string }>({ id: 0, text: "" });
	// useState: the one-time guide shown on a player's first mistake in each
	// mistake mode (null = hidden). It explains what the lost heart means.
	const [mistakeGuide, setMistakeGuide] = useState<string | null>(null);

	const announce = useCallback((text: string) => {
		setAnnouncement((previous) => ({ id: previous.id + 1, text }));
	}, []);



	/**
	 * Turn a game from the API into what this page shows: the missed cards and the
	 * card in hand come as little more than ids, and get their events.
	 */
	const expandGame = async (data: any): Promise<{ game: GameState; card: Event | null }> => {
		const expandPile = async (pile: any[] = []) => {
			const cards = await Promise.all(pile.map(async (cardOrId: any) => {
				if (cardOrId.title) return cardOrId;
				const event = await getEventById(cardOrId._id ?? cardOrId);
				return event && { ...event, strikes: cardOrId.strikes ?? [] };
			}));
			// filter(Boolean) drops cards whose event couldn't be loaded, so one missing
			// event can't break the whole page
			return cards.filter(Boolean);
		};
		const game = { ...data, state: { ...data.state, incorrectCardStack: await expandPile(data.state?.incorrectCardStack) } };
		// A competitive game has a pile per player, and a timeline. Load all of
		// those events now, so looking at another player's is instant.
		if (isRace(data)) {
			const ids = data.seats.flatMap((seat: Seat) => [...(seat.timeline ?? []), ...(seat.missed ?? []).map((card) => card._id)]);
			if (ids.length) await getEventById(ids);
			game.seats = await Promise.all(data.seats.map(async (seat: Seat) => (seat.missed ? { ...seat, missed: await expandPile(seat.missed) } : seat)));
		}
		// limbo is the card that was drawn but not placed yet. It carries its
		// earlier strikes, if any.
		const limbo = data.state?.limbo;
		return { game, card: limbo ? { ...(await getEventById(limbo._id)), ...limbo } : null };
	};

	// Fetch game state before session jazz, because i'm going to get the anonymous user_id first.
	useEffect(() => {
		const fetchGameState = async (id: string) => {
			try {
				console.log('GETTING GAME STATE FROM API')
				const apiUrl = getApiUrl();
				const response = await fetch(`${apiUrl}/games/${id}`);
				// A game that's gone (or an id that was never valid) answers with
				// an error, not a game. Without this check the error body was used
				// as the game state and the page crashed on it.
				if (!response.ok) {
					throw new Error(`Game ${id} could not be loaded: ${response.status}`);
				}
				const data = await response.json();

				const { game, card } = await expandGame(data);
				setGameState(game);
				// "Resume" shouldn't offer a finished game. An unfinished one is
				// remembered below, once we know this isn't a spectator.
				if (data.state?.state === 'complete') forgetSavedGameId(id);
				// Only the game being looked at needs its events cached: dropping
				// the other games' caches keeps storage from filling up over time.
				clearEventCaches(id);
				console.log('just got this gamestate data', data)
				if (card) {
					setDrawnCard(card);
					setIsPaused(true);
				}

			} catch (error) {
				console.error("Failed to fetch game state:", error);
				// Couldn't load it: forget the saved id and this game's cache, so a
				// stale id or a cache written by an older build can't trap the
				// player on this page. gameState stays null, which shows
				// "Game not found". (Offline costs only the Resume button: the
				// game's own URL still works.)
				forgetGame(id);
			}
			setIsLoading(false);
			
		};

		// Fetch the game state using the gameId we computed at the top
		fetchGameState(gameId);

	}, [navigate, gameId]);

	useEffect(() => {
		const loadSession = async () => {
			console.log('get user session--------------------')
			try {
				// ensureVerifiedAuth returns the player id, after checking (once per
				// page load) that the stored token still works and replacing it if
				// not. Without that check, credentials left in localStorage from
				// before a token expiry or database reset made the player a
				// spectator in their own games (see services/auth.ts).
				const playerId = await ensureVerifiedAuth();
				// Map to UserSession for compatibility. A signed-in player has
				// their account (services/account.ts); the check above signs out
				// an account whose token was rejected.
				const account = getStoredAccount();
				const session: UserSession = {
					_id: playerId,
					username: account?.username ?? 'Anonymous',
					isAnonymous: !account
				};
				console.log('player session', session)
				setUserSession(session);
				setIsLoadingSession(false);
			} catch (error) {
				console.error("Failed to fetch user session:", error);
			}
		};
		loadSession();
		// Again when the player signs in or out, since that changes their id.
	}, [account?._id])


	// Competitive games on one shared device: the seat of whoever holds it. null =
	// nobody has said so yet, when the page has just opened.
	const [holder, setHolder] = useState<number | null>(null);

	/**
	 * Whenever gameState or userSession changes, update isSpectator and isUserTurn flags
	 */
	useEffect(() => {
		// console.log('check for turn and spectate', userSession, gameState)
		if (!userSession || !gameState) {
			setIsSpectator(false);
			setIsUserTurn(false);
			return;
		}

		// Check if user is a spectator (not a player who may move, see ../game/turns.ts)
		const isPlayer = mayPlay(gameState, userSession._id);
		setIsSpectator(!isPlayer);
		// Remember the player's own unfinished game, so /play and "Resume" come
		// back to it. Not one they only watch.
		// Nor a competitive game they're out of: the others play on without them.
		// (On a shared device the others need it, so there it stays.)
		const isOut = isMultiDevice(gameState) && Boolean(gameState.seats?.[seatIndexOf(gameState, userSession._id)]?.out);
		if (isOut) forgetSavedGameId(gameState._id);
		else if (isPlayer && gameState.state.state !== 'complete') saveGameId(gameState._id);

		// A competitive game on one device waits for the next player to take it.
		const isPassing = isRace(gameState) && isHotSeat(gameState) && holder !== gameState.state.currentTurn;
		setIsUserTurn(isTurnOf(gameState, userSession._id) && !isPassing);

	}, [gameState, userSession, holder]);


	// ==========================================================================
	// COMPETITIVE GAMES: whose cards are on the screen
	// ==========================================================================
	// Everybody has their own timeline (see ../game/race.ts). `myGame` is the game
	// with this player's cards in it, and in any other game it's just the game.
	const isCompetitive = Boolean(gameState && isRace(gameState));
	// On one shared device, "I" am whoever holds it.
	const isSharedRace = Boolean(gameState && isCompetitive && isHotSeat(gameState));
	const mySeatIndex = !gameState ? -1
		: isSharedRace ? (gameState.state.state === "complete" ? -1 : holder ?? gameState.state.currentTurn)
		: seatIndexOf(gameState, userSession?._id);
	// What this player chose to look at; null = their own on their turn, and
	// otherwise along with the current player.
	const [chosenView, setChosenView] = useState<SeatView | null>(null);
	// "Follow their moves": while you wait, show what the current player sees.
	// Looking at something else switches it off, and then it stays off.
	const [followsMoves, setFollowsMoves] = useState(true);
	const [lingeringView, setLingeringView] = useState<SeatView | null>(null);
	const lingerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(lingerTimer.current), []); // the page closes

	/** Stay with the card somebody just placed, for a moment. */
	const lingerAt = (view: SeatView) => {
		setLingeringView(view);
		clearTimeout(lingerTimer.current);
		lingerTimer.current = setTimeout(() => setLingeringView(null), LINGER_MS);
	};

	// useEffect: your turn starts on your own timeline, and after it you follow the
	// others again, or stay there when you don't follow. In between, a choice stays
	// until you change it.
	useEffect(() => { setChosenView(null); }, [isUserTurn]);

	const myGame = gameState && gameOfSeat(gameState, mySeatIndex);

	// useEffect: the turn has passed on. Leave a moment to see how the last move
	// went, and then ask to pass the device.
	const [isHandover, setIsHandover] = useState(false);
	const isPassing = isSharedRace && gameState?.state.state === "underway" && holder !== gameState.state.currentTurn;
	useEffect(() => {
		if (!isPassing) return setIsHandover(false);
		const timer = setTimeout(() => setIsHandover(true), holder === null ? 0 : LINGER_MS);
		return () => clearTimeout(timer);
	}, [isPassing, holder]);

	const guideLevel = myGame?.state ? Math.max(0, 7 - myGame.state.timelineCollaborative.length) : 5;
	const guideClass = `guide-${guideLevel}`;

	// no more cards left to draw. we will disable the button (permanently) and revise the verbiage.
	// memoize --- const drawStackEmpty = ! drawnCard && (!gameState?.remainingEventCount || gameState.remainingEventCount <= 0);
	const drawStackEmpty = useMemo(() =>
		!drawnCard && (!gameState?.remainingEventCount || gameState.remainingEventCount <= 0),
		[drawnCard, gameState?.remainingEventCount]
	);

	const handleToggleAll = () => {
		// Set the global override
		setAllExpanded(prev => !prev);
	};
	
	const handleExpandChange = (expanded: boolean, id: string) => {
		// If any card is toggled individually while allExpanded is active,
		// clear the global override so individual states take over
		if (allExpanded !== null) {
			setAllExpanded(null);
		}
	};
	

	const checkForGameEnd = (currentGameState: GameState, currentDrawnCard: Event | null) => {
		console.log('checkForGameEnd()', currentGameState, currentDrawnCard)
		setGameState(prevGameState => {
			if( ! prevGameState) return prevGameState;

			// obv if the game state is already complete, we do nothing.
			if(prevGameState.state.state === 'complete') {
				return prevGameState;
			}
			// obv if the game state is not underway (ie lobby), we do nothing.
			if(prevGameState.state.state !== 'underway') {
				return prevGameState;
			}
	
			if( ! userSession) {
				return prevGameState;
			}

			// On several devices the API decides, so that everybody sees the same
			// ending. It arrives with the game (see handleLiveGame).
			if (isMultiDevice(prevGameState) || isRace(prevGameState)) return prevGameState;

			console.log('currentGameState.remainingEventCount', currentGameState.remainingEventCount)

			// The rules (surrender, strikes, target score, empty deck) live in
			// ../game/gameEnd.ts as a plain function. This component only applies
			// the answer: update React state and tell the API.
			// Lives lost are counted from the same state the other rules use:
			// the state AFTER the latest move, which callers pass in.
			const result = getGameEndResult({
				gameState: currentGameState,
				drawnCard: currentDrawnCard,
				strikeCount: countMistakes(currentGameState, currentDrawnCard),
				playerSurrendered,
				player: userSession,
			});

			if (result) {
				console.log('game over:', result.description);
				// The game is over: "Resume" should no longer offer it. Its event
				// cache stays for the end screen; the next game's load drops it.
				if (gameId) forgetSavedGameId(gameId);

				// Tell the API the game is over. This runs in the background
				// (fire-and-forget): the UI updates right away, without waiting.
				(async () => {
					try {
						console.log('updating EOGame state with API')
						const response = await gameFetch('/state', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({
								state: result.state,
								victor: result.victor,
								// why it ended, for the usage stats
								endReason: result.endReason
							})
						});
						// Expect 204 No Content response - no response body to parse
						if (response.status !== 204) {
							console.error('Unexpected response status:', response.status);
						}
					} catch (error) {
						console.error('Failed to report game state to API:', error);
					}
				})();

				// Returning a new object from the setGameState updater is what
				// makes React re-render with the game marked complete.
				return {
					...prevGameState,
					state: {
						...prevGameState.state,
						state: result.state,
						victor: result.victor
					},
					viewData: {
						...prevGameState.viewData,
						gameEndDescription: result.description
					}
				};
			}

			console.log('nop! not end of game')
			
			return prevGameState;
		})

	}

	useEffect(() => {
    if (playerSurrendered) {
			checkForGameEnd(gameState, drawnCard);
    }
	}, [playerSurrendered, checkForGameEnd]);



	

	const isGameOver = gameState && gameState.state.state === 'complete'
	// A collaborative game with a victor was won by everybody in it. (Comparing
	// ids would show a defeat to the other players, watching on their devices.)
	const isVictory = gameState && userSession && (gameState.gameMode === "collaborative"
		? Boolean(gameState.state.victor)
		: gameState.state.victor === userSession._id)
	const gameEndDescription = gameState?.viewData?.gameEndDescription
		|| (gameState && isTeamGame(gameState) && gameState.endReason && describeTeamEnd(gameState.endReason, gameState))
		|| "Game Over, Man!"



	// If we have a saved gameId but not one in the URL, update the URL
	// useEffect(() => {
	//   if (!urlGameId && gameId) {
	//     navigate(`/play/${gameId}`, { replace: true });
	//   }
	// }, [urlGameId, gameId, navigate]);

	// Helper function to fetch event(s) by ID from cache or API
	// This consolidates the caching logic used in multiple places
	// @param eventId - Single event ID string or array of event IDs
	// @returns Promise resolving to the event object(s) or null if not found
	const getEventById = async (eventId: string | string[]): Promise<any | any[] | null> => {
		if (!gameId) return null;

		// The per-game event cache shared with Timeline (services/storage.ts).
		// A missing or unreadable cache comes back as {}.
		const cachedData: Record<string, any> = readEventCache(gameId);

		// Normalize to array for consistent handling
		const ids = Array.isArray(eventId) ? eventId : [eventId];

		// Check which events are cached and which need fetching
		const cachedEvents: any[] = [];
		const missingIds: string[] = [];

		for (const id of ids) {
			if (cachedData[id]) {
				cachedEvents.push(cachedData[id]);
			} else {
				missingIds.push(id);
			}
		}

		// If all events are cached, return them
		if (missingIds.length === 0) {
			return Array.isArray(eventId) ? cachedEvents : cachedEvents[0];
		}

		// Fetch missing events from API
		try {
			const apiUrl = getApiUrl();
			const idsParam = missingIds.join(",");
			// disabled in api?
			console.log('LOADING ONE OR MORE EVENTS FROM THE API', idsParam);
			const response = await fetch(`${apiUrl}/events?ids=${idsParam}`);
			const data = await response.json();

			if (response.ok && data.events?.length > 0) {
				// Add the newly fetched events to the cache (merged cache comes back)
				const newCache: Record<string, any> = cacheEvents(gameId, data.events);

				// Merge fetched events with cached ones and return
				const fetchedMap = new Map(data.events.map((e: any) => [e._id, e]));
				const allEvents = ids.map((id) => newCache[id] || fetchedMap.get(id)).filter(Boolean);

				return Array.isArray(eventId) ? allEvents : allEvents[0];
			}
		} catch (err) {
			console.error("Failed to fetch events:", err);
			// Return whatever we have cached
			return Array.isArray(eventId) ? cachedEvents : cachedEvents[0] || null;
		}

		// If we couldn't fetch missing events, return what we have
		return Array.isArray(eventId) ? cachedEvents : cachedEvents[0] || null;
	};


	// ==========================================================================
	// SEVERAL DEVICES: what the others do
	// ==========================================================================
	const isMulti = Boolean(gameState && isMultiDevice(gameState));
	// The newest copy of the game that arrived. A ref, because handleLiveGame
	// waits for events to load, and a newer copy may overtake it meanwhile.
	const newestUpdate = useRef("");
	// Whose turn it was in that copy, to notice a turn that ended without a move.
	const lastTurn = useRef<number | undefined>(undefined);
	// Where each timeline was scrolled to, by seat. A ref, because it has to
	// outlive the timelines that come and go, without rendering anything.
	const scrollMemory = useRef<ScrollMemory>(new Map());

	/**
	 * The game changed on the server, by anybody's hand (this page's moves come
	 * back too). Show it, with the same glow and announcement as on the device
	 * where it happened.
	 */
	const handleLiveGame = async ({ game: data, move, from }: LiveGameUpdate) => {
		const updatedAt = data.updatedAt ?? "";
		// ISO dates sort like text. The same copy may come twice; that's harmless.
		if (updatedAt < newestUpdate.current) return;
		newestUpdate.current = updatedAt;

		const [{ game, card }] = await Promise.all([
			expandGame(data),
			getEventById(data.state.timelineCollaborative ?? []), // so the timeline has them at once
		]);
		if (updatedAt < newestUpdate.current) return;

		setGameState((previous) => {
			// The same events: keep the old array, or the timeline would load again.
			const timelineCollaborative = keepIfSame(previous?.state.timelineCollaborative, game.state.timelineCollaborative);
			const seats = game.seats?.map((seat, index) => (
				seat.timeline ? { ...seat, timeline: keepIfSame(previous?.seats?.[index]?.timeline, seat.timeline) } : seat
			));
			return { ...game, seats, state: { ...game.state, timelineCollaborative } };
		});
		setDrawnCard(card);
		setIsPaused(Boolean(card));
		if (game.state.state === "complete") forgetSavedGameId(gameId);

		if (move && isRace(game)) lingerAt({ seat: move.seat });
		const turnBefore = lastTurn.current;
		lastTurn.current = game.state.currentTurn;
		const whoIsNext = describeTurnElsewhere(currentPlayerName(game), isTurnOf(game, userSession?._id ?? ""), Boolean(describeLastRound(game)));
		if (!move) {
			// Somebody was skipped.
			const isNewTurn = turnBefore !== undefined && turnBefore !== game.state.currentTurn;
			// (On a shared device the handover screen says so.)
			if (isNewTurn && isMultiDevice(game) && game.state.state === "underway") announce(whoIsNext.trim());
			return;
		}
		if (from === PAGE_ID) return; // ours: shown and announced already
		const event = readEventCache(gameId)[move.eventId];
		const name = game.seats?.[move.seat]?.name ?? "Somebody";
		if (!event) return;
		const setNew = move.success ? setNewlyPlacedId : setNewlyIncorrectId;
		setNew(move.eventId);
		setTimeout(() => setNew((current) => (current === move.eventId ? null : current)), 6000);
		const theirs = gameOfSeat(game, move.seat);
		const missed = theirs.state.incorrectCardStack.find((other) => other._id === move.eventId);
		const result = !move.success
			? describeIncorrectMove(missed ?? event, countMistakes(theirs, null), game.settings.strikeLimit, isRace(game) ? "their" : "your")
			: isRace(game)
				? describePoint(event, game.seats?.[move.seat]?.score ?? 0, game.settings.targetScore)
				: describeCorrectMove(event, game.state.timelineCollaborative.length, game.settings.targetScore);
		announce(describeTheirMove(name, result) + (game.state.state === "underway" ? whoIsNext : ""));
	};

	const live = useLiveGame(isMulti && userSession ? gameId : null, handleLiveGame, userSession?._id);

	// useEffect: the others follow along with what the current player looks at.
	// Their own timeline is what everybody expects, so that is sent as null.
	const lookAt = live.look;
	const isLookingAway = Boolean(chosenView && chosenView.seat !== mySeatIndex);
	useEffect(() => {
		if (isCompetitive && isUserTurn) lookAt(isLookingAway ? chosenView : null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isCompetitive, isUserTurn, isLookingAway, chosenView?.seat, lookAt]);

	// Hide the emoji other players send. Kept for the next games on this device.
	const [emojiMuted, setEmojiMuted] = useState(isEmojiMuted);
	const changeEmojiMuted = (isMuted: boolean) => {
		setEmojiMuted(isMuted);
		saveEmojiMuted(isMuted);
	};

	/** Get the game again: a move didn't work, or there's no live connection to bring the result. */
	const reloadGame = async () => {
		try {
			const response = await fetch(`${getApiUrl()}/games/${gameId}`);
			if (response.ok) await handleLiveGame({ type: "game", game: await response.json() });
		} catch (error) {
			console.error("Could not reload the game:", error);
		}
	};

	// ==========================================================================
	// AFTER A GAME FOR SEVERAL PLAYERS: what each did, and playing again
	// ==========================================================================

	// useEffect: on one device this page decides that the game is over, so the
	// API's stats have to be fetched. They come with the game on several devices,
	// and after a reload. The last move may still be on its way, so try until
	// every card is counted, a few times at most.
	const needsStats = Boolean(isGameOver && gameState && isHotSeat(gameState) && !isRace(gameState) && !gameState.seatStats);
	useEffect(() => {
		if (!needsStats || !gameState) return;
		const { timelineCollaborative, mistakeCount = 0 } = gameState.state;
		const moves = timelineCollaborative.length - 2 + mistakeCount; // it starts with 2 events
		let timer: ReturnType<typeof setTimeout>;
		let ignore = false; // set when the page closes or the stats are there
		const load = async (triesLeft: number) => {
			const stats = await fetch(`${getApiUrl()}/games/${gameId}`)
				.then(async (response) => (response.ok ? ((await response.json()) as GameState).seatStats : undefined))
				.catch(() => undefined);
			if (ignore) return;
			const counted = stats?.reduce((sum, player) => sum + player.placed + player.missed, 0);
			if (counted === moves) setGameState((game) => game && { ...game, seatStats: stats });
			else if (triesLeft > 0) timer = setTimeout(() => load(triesLeft - 1), 700);
		};
		load(5);
		return () => { ignore = true; clearTimeout(timer); };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [needsStats, gameId]);

	const [isStartingAgain, setIsStartingAgain] = useState(false);
	const [againError, setAgainError] = useState<string | null>(null);

	/** The same players, another game. On several devices: start it, or join the one somebody started. */
	const handlePlayAgain = async () => {
		setIsStartingAgain(true);
		setAgainError(null);
		try {
			const next = await playAgain(gameId);
			if (next.you) becomeGuest(next.you); // the same guest, with a fresh token
			navigate(gameAddress(next));
		} catch (error) {
			setAgainError((error as Error).message);
			setIsStartingAgain(false);
		}
	};

	// useEffect: tell screen readers when another player starts the next game.
	const nextGame = gameState?.nextGame;
	useEffect(() => {
		if (nextGame && nextGame.startedBy !== userSession?._id) announce(`${nextGame.name} wants to play again.`);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nextGame?._id, announce]);

	// A guest whose token no longer works has lost their seat (auth.ts replaced
	// the token), so say why they can only watch now.
	const [guestAtStart] = useState(getGuestName);
	const [seatLostDismissed, setSeatLostDismissed] = useState(false);
	const hasLostSeat = isMulti && !isGameOver && isSpectator && guestAtStart !== null && !account && getGuestName() === null && !seatLostDismissed;

	// useEffect: announce each newly drawn card to screen readers. Watching
	// drawnCard covers all three ways a card arrives (draw, draw by id, redraw
	// from the missed pile). Keyed on the id so expanding or collapsing the
	// card (which replaces the object) doesn't announce it again.
	useEffect(() => {
		if (!drawnCard?.title) return;
		const name = currentPlayerName(gameState!);
		const victim = victimName(gameState!, drawnCard);
		if (isMulti && !isUserTurn) announce(victim ? describeTheirSteal(name, drawnCard, victim) : describeTheirDraw(name, drawnCard));
		else announce(describeDraw(drawnCard, countRuledOutGaps(gameId, myGame?.state.timelineCollaborative ?? [], drawnCard)));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [drawnCard?._id, announce]);

	// useEffect: say once, out loud, that an empty draw pile doesn't end the
	// game while missed cards remain. (The panels show the same rule as text.)
	const missedLeft = gameState?.state.incorrectCardStack.length ?? 0;
	const pileEmpty = gameState ? (gameState.remainingEventCount ?? 0) <= 0 : false;
	useEffect(() => {
		if (!isCompetitive && pileEmpty && missedLeft > 0 && !drawnCard && gameState?.state.state === 'underway') {
			announce('The draw pile is empty. Place your missed cards correctly to win.');
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pileEmpty, announce]);

	// Show loading state while either game or user session is loading
	if (isLoadingSession) {
		return (
			<div className="flex items-center justify-center h-full">
				<p className="text-muted-foreground">Loading player…</p>
			</div>
		);
	}

	if (isLoading) {
		return (
			<div className="flex items-center justify-center h-full">
				<p className="text-muted-foreground">Loading game…</p>
			</div>
		);
	}

	// Game ID exists but failed to load game state
	// (fetchGameState already forgot the saved id and cache.)
	if (!gameState) {
		return (
			<div className="flex items-center justify-center h-full">
				<div className="text-center space-y-4">
					<p className="text-muted-foreground">Game not found</p>
					<Button onClick={() => {
						navigate("/play");
					}}>
						Carry on…
					</Button>
				</div>
			</div>
		);
	}

	// Several devices, and the host hasn't started the game: back to the waiting
	// list, where people also join.
	if (isMulti && gameState.state.state === "lobby") return <Navigate to={`/join-game/${gameState.inviteHash}`} replace />;

	const isShared = isHotSeat(gameState);
	// The API decides what happens next, so its game replaces ours after each move.
	const isServerLed = isMulti || isCompetitive;
	const isWatching = isMulti && !isGameOver && !isUserTurn;
	// On a shared device there's nobody to follow: stay with who holds it.
	const staysHome = mySeatIndex >= 0 && ((isSharedRace && !isGameOver) || (isWatching && !followsMoves));
	const view = shownView({
		game: gameState, mine: mySeatIndex,
		chosen: chosenView ?? (staysHome ? { seat: mySeatIndex } : null),
		lingering: lingeringView, followed: live.view,
	});
	// The header and the draw panel are about you. Somebody who only watches gets
	// those of the player on the screen.
	const panelGame = mySeatIndex >= 0 ? gameOfSeat(gameState, mySeatIndex) : gameOfSeat(gameState, view.seat);
	const shownGame = gameOfSeat(gameState, view.seat);
	const mySeat = gameState.seats?.[mySeatIndex];
	const amOut = isCompetitive && !isShared && Boolean(mySeat?.out);
	const joinLabel = nextGame && nextGame.startedBy !== userSession?._id ? `Join ${nextGame.name}’s new game` : undefined;
	const again = isGameOver && isTeamGame(gameState) && !isSpectator ? {
		label: joinLabel ?? "Play again with the same players",
		shortLabel: joinLabel ?? "Play again",
		onClick: handlePlayAgain,
		isBusy: isStartingAgain,
		error: againError,
	} : undefined;
	// Saving a guest's result. The seat, as the API sends it, says whose it is, so
	// "saved" shows only once the account really has the game. `?saved` is in the
	// address the sign-in page returns to: without it, everybody with an account
	// would be told about saving after every game.
	const seatToSave = isMulti && isGameOver ? mySeat : undefined;
	const saveState = seatToSave?.isGuest ? "offer" as const
		: !account || !searchParams.has("saved") ? undefined
		: seatToSave ? "saved" as const
		: isMulti && isGuestWaiting() ? "pending" as const : undefined;
	const save = saveState && { state: saveState, name: seatToSave?.name ?? account?.username ?? "", returnTo: `/play/${gameId}?saved` };
	// Several devices, and somebody else has to play.
	const turnName = currentPlayerName(gameState);
	// Where they're looking, in words. Undefined ids give undefined events.
	const gapEvents = isWatching && live.gap ? readEventCache(gameId) : {};
	const lookingAt = describeGap(gapEvents[live.gap?.earlierEventId ?? ""], gapEvents[live.gap?.laterEventId ?? ""]);

	// Determine what to show in the status pill
	// If user is a participant and it's their turn, show "Your turn"
	// If user is a participant but not their turn, show "{currentPlayerName}'s turn (Watching)"
	// If user is a spectator, show "{currentPlayerName}'s turn (Spectating)"
	// On a shared device "Your turn" would say nothing, so always use the name.
	const victim = isGameOver ? undefined : victimName(gameState, drawnCard);
	// Competitive: somebody has the target, so whoever plays now plays their last card.
	const lastRound = describeLastRound(gameState);
	const turnWord = lastRound ? "last turn" : "turn";
	const statusText = (isShared || isMulti) && isGameOver
		? "Game over"
		: isSpectator
			? `${turnName}’s turn (Spectating)`
			: amOut ? `You’re out. ${turnName}’s turn`
			: isUserTurn && !isShared
				? (victim ? `Stealing from ${victim}` : `Your ${turnWord}`)
				: victim ? `${turnName} is stealing from ${victim === mySeat?.name ? "you" : victim}`
				: `${turnName}’s ${turnWord}`;

	/**
	 * What a screen reader should hear about the next turn after a move: nothing
	 * in a game for one player, or when that move ended the game.
	 * @param newGameState - the game after the move, with the turn passed on
	 */
	const turnAnnouncement = (newGameState: GameState): string => {
		if (!isTeamGame(newGameState) || !userSession) return "";
		const result = getGameEndResult({
			gameState: newGameState, drawnCard: null, strikeCount: countMistakes(newGameState, null),
			playerSurrendered, player: userSession,
		});
		if (result) return "";
		const name = currentPlayerName(newGameState);
		const isLast = Boolean(describeLastRound(newGameState));
		return isShared ? describeTurn(name, isLast) : describeTurnElsewhere(name, isTurnOf(newGameState, userSession._id), isLast);
	};

	const handleDrawCard = async () => {
		console.log('handleDrawCard()', 'isUserTurn:', isUserTurn, 'isSpectator:', isSpectator)
		if (!isUserTurn || isSpectator) return;
		// Competitive: the last move is still on its way to the API, which decides
		// whose turn it is now.
		if (isCompetitive && isPaused) return;
		// Straight to your own timeline, where the card has to go, also when you were
		// looking at somebody else's.
		setLingeringView(null);
		setChosenView(null);

		setIsPaused(true);

		try {
			console.log('DRAWING ONE EVENT FROM API')
			const response = await gameFetch('/draw');
			// Not our game (any more): gameFetch opened the sign-in dialog.
			// 409: on several devices, the host passed us over just now.
			if (response.status === 403 || (isServerLed && !response.ok)) {
				setIsPaused(false);
				if (isServerLed) await reloadGame();
				return;
			}
			let data = await response.json();
			console.log('response', response, 'data', data, typeof data)

			if(response.ok) {
				if(typeof data === 'string' && data.length === 24) {
					// the api supplied only an event id. it must expect us to already have it cached.
					// stick it into itself
					data = {_id: data}
					console.log('new data ', data)
				}
				
				if (data.title) {
					// data is already the full event. cache it, and continue.
					// We have the full event, cache it directly
					cacheEvents(gameId, [data]);
					setDrawnCard(data);
					setGameState({
						...gameState,
						remainingEventCount: (gameState?.remainingEventCount || 1) - 1
					});
	
				} else if (data._id) {
					// Only have the ID, need to fetch the full event
					const fullEvent = await getEventById(data._id);
					if (fullEvent) {
						// Use the full event from the cache/API
						setDrawnCard(fullEvent);
						console.log('handle Drw card running getEventById')
						setGameState({
							...gameState,
							remainingEventCount: (gameState?.remainingEventCount || 1) - 1
						});
					}
				} else if (data.message) {
					if (data.message.indexOf('o events') !== -1) {
						throw new DevelopmentError();
					} else {
						throw new ApiError("Unexpected message from draw endpoint: " + data.message, response.status, response.statusText, response);
					}
				} else {
					throw new ApiError("Unexpected response from draw endpoint", response.status, response.statusText, response);
				}
	
			} else {
				if(data.message?.indexOf('current event first') !== 0) {
					throw new InvalidMoveError('We cannot draw a new event because there is already one in play, waiting for a player.')
				}
				throw new NetworkError('Trying to draw a new event but something went wrong')
			}



		} catch (err) {
			console.error('Error in handleDrawCard()…', err)
			setIsPaused(false);
			if (err instanceof ApiError) {
				// show error modal - try again etc.
				setErrorModal({
					title: "Ow! I hit my head!",
					message: 'oink',
					userMust: [],
					userMay: [{
						text: "Cancel, maybe try later",
						variant: 'cancel'
					}],
					close: () => setErrorModal(null)
				})

			} else if (err instanceof InvalidMoveError) {
				// show error modal - try again etc.
				setErrorModal({
					title: "Wait, what?",
					message: err.message + ' Try reloading the page?',
					userMay: [],
					userMust: [{
						text: "Cancel, maybe try later",
						variant: 'cancel'
					}],
					close: () => setErrorModal(null)
				})


			} else if (err instanceof NetworkError) {
				// show error modal - try again etc.
				setErrorModal(createNetworkErrorModal(
					err.message ? err.message : 'I could not complete a task.',
					[],
					[{
						text: "Cancel, maybe try later",
						variant: 'cancel'
					}, {
						text: "Try to Draw Again",
						method: handleDrawCard
					}],
					() => setErrorModal(null)
				));
			}
		}
	};

	// Helper function to report a move to the server
	// Used by both handleCorrectMove and handleIncorrectMove to avoid code duplication
	// @param eventId - The ID of the event that was placed
	// @param success - Whether the placement was correct
	// Note: Uses userSession._id to identify which user is making the move
	// a / b: ids of the events either side of the chosen gap; aDisplay / bDisplay:
	// their years as the player saw them. The API writes the years into the
	// strike's hint ("Must be after 559 BCE"), which survives a reload.
	// earlierEventId / laterEventId: the events either side of the gap, stored
	// with a miss so a later try can disable the gaps it rules out.
	// missGaps / missYears: how far off a miss was (usage stats; see missDistance).
	const reportMove = async (eventId: string, success: boolean, a?: string, b?: string, aDisplay?: string, bDisplay?: string, earlierEventId?: string, laterEventId?: string, missGaps?: number, missYears?: number): Promise<Response | null> => {
		if (!gameState || !userSession) return null;

		try {
			// Use the userSession._id to identify the user making the move
			// This ensures the correct player is credited with the move
			console.log('POSTING MOVE REPORT TO API')
			const response = await gameFetch(`/player/${userSession._id}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ eventId, success, a, b, aDisplay, bDisplay, earlierEventId, laterEventId, missGaps, missYears })
			});
			// Several devices: if it was refused, show what the others see.
			if (isServerLed && (!response.ok || !live.isConnected)) await reloadGame();
			return response;
		} catch (error) {
			console.error("Failed to report move:", error);
			if (isServerLed) await reloadGame();
			return null;
		}
	};

	/** A competitive game with something changed in this player's own seat. */
	const withMySeat = (change: (seat: Seat) => Partial<Seat>): GameState => ({
		...gameState,
		seats: gameState.seats?.map((seat, index) => (index === mySeatIndex ? { ...seat, ...change(seat) } : seat)),
	});

	/**
	 * Show this player's own move in a competitive game at once. Only the cards:
	 * whose turn it is, and whether somebody has won, comes from the API with the
	 * new game a moment later. Until then the page stays paused.
	 */
	const showMyMove = (newGame: GameState, setNew: typeof setNewlyPlacedId, eventId: string) => {
		setGameState(newGame);
		setDrawnCard(null);
		setNew(eventId);
		setTimeout(() => setNew(null), 6000);
	};

	const handleCorrectMove = async (placement: { a: string; b: string }) => {
		console.log("CORRECT YAY")
		// we don't do anything with the args, see the Incorrect process.

		// Spectators cannot make moves
		if (isSpectator || !isUserTurn) return;

		// Store the drawn card ID before clearing it, so we can use it below
		const drawnCardId = drawnCard._id;

		if (isCompetitive) {
			const newGame = withMySeat((seat) => ({ timeline: [...(seat.timeline ?? []), drawnCardId], score: (seat.score ?? 0) + 1 }));
			showMyMove(newGame, setNewlyPlacedId, drawnCardId);
			const result = describePoint(drawnCard, newGame.seats![mySeatIndex].score!, gameState.settings.targetScore);
			// On a shared device the next player reads it too (HandoverScreen).
			announce(isShared ? describeTheirMove(turnName, result) : result);
			await reportMove(drawnCardId, true);
			return;
		}

		// make our own gameState to set with setGameState but also to pass along to other fnctions so that they aren't out of date.
		const newGameState = {
			...gameState,
			state: {
				...gameState.state,
				timelineCollaborative: [...gameState.state.timelineCollaborative, drawnCardId],
				currentTurn: nextTurn(gameState),
			}
		};

		setGameState(newGameState);
		setDrawnCard(null);
		setIsPaused(false);
		setNewlyPlacedId(drawnCardId);
		setTimeout(() => setNewlyPlacedId(null), 6000);
		announce(describeCorrectMove(
			drawnCard,
			newGameState.state.timelineCollaborative.length,
			gameState.settings.targetScore,
		) + turnAnnouncement(newGameState));
		checkForGameEnd(newGameState, null);

		// Report the successful move to the server
		const response = await reportMove(drawnCardId, true);
		if (response?.ok) {
			// Success - event was recorded on the server
		}
	}

	const handleIncorrectMove = async (placement: { a: string; b: string, aDisplay: string, bDisplay: string, earlierEventId?: string, laterEventId?: string, missGaps?: number, missYears?: number }) => {
		console.log("WRONG BOOOO", isSpectator, isUserTurn, placement, 'drawnCard in memory here on api', drawnCard)
		const {a, b, aDisplay, bDisplay, earlierEventId, laterEventId, missGaps, missYears} = placement
		// Spectators cannot make moves
		if (isSpectator || !isUserTurn) return;

		if ( ! drawnCard) {
			console.error('no drawn card in memory but user is reporting incorrect move')
			return;
		}

		// Store the drawn card ID before clearing it, so we can use it below
		const drawnCardId = drawnCard._id;

		// Use userSession._id to track which user got this wrong
		// This ensures strikes are attributed to the correct player
		if (!userSession) return;

		const strike:Strike = {playerId: userSession._id};
		// Where it was tried, so gapStatuses() can rule out gaps on a later try.
		if (earlierEventId) strike.earlierEventId = earlierEventId;
		if (laterEventId) strike.laterEventId = laterEventId;
		if(a && b) {
			strike.rangeKnownBad = `Must be before ${aDisplay} or after ${bDisplay}`
		} else if (a) {
			strike.rangeKnownBad = `Must be before ${aDisplay}`
		} else if (b) {
			strike.rangeKnownBad = `Must be after ${bDisplay}`
		}

		if (drawnCard.strikes) {
			drawnCard.strikes.push(strike)
		} else {
			drawnCard.strikes = [strike];
		}

		if (isCompetitive) {
			const newGame = withMySeat((seat) => ({
				missed: [...(seat.missed ?? []), drawnCard],
				mistakes: (seat.mistakes ?? 0) + 1,
				heartsLost: (seat.heartsLost ?? 0) + 1,
			}));
			showMyMove(newGame, setNewlyIncorrectId, drawnCardId);
			announceMiss(gameOfSeat(newGame, mySeatIndex));
			await reportMove(drawnCardId, false, a, b, aDisplay, bDisplay, earlierEventId, laterEventId, missGaps, missYears);
			return;
		}

		const newGameState = {
			...gameState,
			state: {
				...gameState.state,
				incorrectCardStack: [...gameState.state.incorrectCardStack, drawnCard],
				// Mirrors the API, which adds one per wrong placement. Permanent
				// mode counts this, because strikes leave with a card once placed.
				mistakeCount: (gameState.state.mistakeCount ?? 0) + 1,
				currentTurn: nextTurn(gameState),
			}
		};

		setGameState(newGameState)

		setDrawnCard(null);
		setIsPaused(false);
		setNewlyIncorrectId(drawnCardId);
		setTimeout(() => setNewlyIncorrectId(null), 6000);
		announceMiss(newGameState, turnAnnouncement(newGameState));
		checkForGameEnd(newGameState, null);

		// Report the incorrect move to the server
		reportMove(drawnCardId, false, a, b, aDisplay, bDisplay, earlierEventId, laterEventId, missGaps, missYears);
	}

	/**
	 * Say that the card in hand was placed wrong, and explain the lost heart the
	 * first time.
	 * @param after - the game with the mistake in it
	 * @param andThen - what else to say, after that
	 */
	const announceMiss = (after: GameState, andThen = "") => {
		if (!drawnCard || !gameState) return;
		const livesLostNow = countMistakes(after, null);
		// "your" would be the wrong player on the next one's handover screen.
		let spoken = describeIncorrectMove(drawnCard, livesLostNow, gameState.settings.strikeLimit, isSharedRace ? "their" : "your");
		if (isSharedRace) spoken = describeTheirMove(turnName, spoken);

		// First mistake in this mode for this player (remembered in
		// localStorage): explain the lost heart once, by the hearts.
		const mode = mistakeModeOf(gameState);
		const livesLeft = Math.max(0, gameState.settings.strikeLimit - livesLostNow);
		// markMistakeGuideSeen is true only the first time (and only asked
		// while lives are left, so the last life's miss doesn't use it up).
		// On a shared device the next player would get to read it.
		if (!isSharedRace && livesLeft > 0 && markMistakeGuideSeen(mode)) {
			const guide = mistakeGuideText(mode);
			setMistakeGuide(guide);
			spoken = `${spoken} ${guide}`;
		}
		announce(spoken + andThen);
	};

	// Helper function to redraw a card from the incorrect stack
	// Called when user clicks on an incorrect card instead of a random draw
	// In a competitive game it can be anybody's: taking another player's is stealing.
	const handleRedrawCard = async (card: any) => {
		// Spectators can't draw
		if (!gameState || isSpectator || !isUserTurn) return;
		if (isCompetitive) {
			if (isPaused) return; // see handleDrawCard
			showView(null); // to your own timeline, where the card has to go
			// Whose it was, for the header ("Stealing from Sam")
			card = { ...card, fromSeat: gameState.seats?.findIndex((seat) => seat.missed?.some((other) => other._id === card._id)) };
		}
		setLingeringView(null);

		console.log('user wants this card again', card)
		setIsPaused(true);

		// Call API to redraw this specific event
		try {

			// Remove from incorrect stack
			if (isCompetitive) setGameState({
				...gameState,
				seats: gameState.seats?.map((seat) => ({ ...seat, missed: seat.missed?.filter((other) => other._id !== card._id) })),
			});
			const newIncorrectStack = gameState.state.incorrectCardStack.filter(
				(c: any) => c._id !== card._id
			);

			// Set as drawn card and update state
			if (!isCompetitive) setGameState({
				...gameState,
				state: {
					...gameState.state,
					incorrectCardStack: newIncorrectStack
				}
			});
			setDrawnCard(card);

			// console.log('POSTING TO UDPATE RE_DRAWN CARD. NO DATA, JUST THE ID ON THE URL', card._id)
			const response = await gameFetch(`/draw/${card._id}`, {
				method: 'POST'
			});
			if (isServerLed && (!response.ok || !live.isConnected)) await reloadGame();
		} catch (error) {
			console.error("Failed to redraw card:", error);
		}
	};

	/**
	 * Surrender the game: it ends with a loss. PlayHeader asks "are you sure?" first.
	 */
	const confirmSurrender = async () => {
		if (!gameId || !userSession || isSpectator || isGameOver) return;
		if (isServerLed) {
			// The API ends the game for everybody, or takes only this player out of a
			// competitive one, and tells us with the others.
			await gameFetch(`/player/${userSession._id}/surrender`, { method: "POST" })
				.catch((error) => console.error("Failed to surrender:", error));
			if (isSharedRace) announce(`${turnName} left the game.`);
			if (!live.isConnected) await reloadGame();
			return;
		}
		setPlayerSurrendered(true); // Effect will trigger checkForGameEnd
	};

	// What both draw panels get: the one beside the timeline on desktop, and the
	// row above it on mobile. CSS shows one of them.
	// Competitive: whose missed cards come first. The player whose turn it is; or
	// yours once it's over, and while a shared device still has to be passed on.
	const activeSeat = isGameOver ? Math.max(0, mySeatIndex) : isPassing ? mySeatIndex : gameState.state.currentTurn;
	const drawPanelProps = {
		onDraw: handleDrawCard,
		incorrectCards: isCompetitive ? gameOfSeat(gameState, activeSeat).state.incorrectCardStack : panelGame.state.incorrectCardStack,
		drawStackEmpty,
		isGameOver,
		onRedraw: handleRedrawCard,
		newlyIncorrectId,
		allExpanded,
		onExpandChange: handleExpandChange,
		guideClass,
		drawnCard,
		gameState,
		waitingFor: isWatching || isPassing ? turnName : undefined,
		// Competitive games: everybody's missed cards are here, the current
		// player's first and labelled.
		ownLabel: !isCompetitive ? undefined
			: !isGameOver && isUserTurn ? "…or try one of your mistakes again:"
			: activeSeat === mySeatIndex && !isShared ? "Your mistakes:" : `${gameState.seats?.[activeSeat]?.name}’s mistakes:`,
		others: !isCompetitive ? undefined : {
			piles: lootFor(gameState, activeSeat),
			nameOf: (seat: number) => (seat === mySeatIndex && !isShared ? "You" : gameState.seats?.[seat]?.name ?? "Somebody"),
			isMyTurn: isUserTurn,
			onPick: isUserTurn && !isGameOver ? handleRedrawCard : undefined,
			newlyIncorrectId,
			allExpanded,
			onExpandChange: handleExpandChange,
			gameState,
			isGameOver,
		},
	};

	// Competitive games: the current player's own timeline is where the card in
	// hand has to go, so only there are the card and the gaps.
	const isCurrentTimeline = view.seat === gameState.state.currentTurn;
	const isMyView = view.seat === mySeatIndex;
	const showsCard = !isCompetitive || isCurrentTimeline;
	const showView = (next: SeatView | null) => {
		// A tap on the cards that are on the screen already changes nothing, so it
		// doesn't stop following either.
		if (isWatching && followsMoves && next?.seat === view.seat) return;
		setLingeringView(null);
		setChosenView(next);
		if (isWatching) setFollowsMoves(next === null);
	};
	const follow = isWatching ? {
		isOn: followsMoves,
		onChange: (isOn: boolean) => {
			setFollowsMoves(isOn);
			// Competitive, off: stay with what's on the screen now. A shared timeline
			// is always on the screen, and only stops scrolling along.
			if (isCompetitive) setChosenView(isOn ? null : view);
			if (isOn) setLingeringView(null);
		},
	} : undefined;
	// The bar above the timeline. On your own only while you wait, for the switch.
	const seatBar = isCompetitive && gameState.seats && (!isMyView || isWatching) && (
		<SeatBar
			seat={gameState.seats[view.seat]}
			isMine={isMyView}
			// Not while it stays with the last card for a moment: the turn has passed on.
			looking={isWatching && followsMoves && !lingeringView ? describeLooking(gameState, mySeatIndex, view.seat) : undefined}
			onBack={mySeatIndex >= 0 && !isMyView ? () => showView({ seat: mySeatIndex }) : undefined}
			backTo={isShared ? gameState.seats[mySeatIndex]?.name : undefined}
			// Blue on your turn, but the arrow only with a card in hand: before that,
			// drawing is the next step, and it goes back by itself.
			guideClass={isUserTurn && !isGameOver ? (drawnCard ? guideClass : "guide-0") : undefined}
			follow={follow}
		/>
	);
	const result = isCompetitive && isGameOver ? raceResult(gameState, mySeatIndex) : undefined;

	// Signed out of a game that belongs to an account: the sign-in expired, or
	// the player signed out in another tab. Offer the way back.
	const wasMine = !isGameOver && mayPlay(gameState, accountAtStart?._id);
	// On several devices, a refusal can also mean that the host removed the player.
	const needsSignIn = !account && ((wasRefused && !isMulti) || (wasMine && accountAtStart !== null)) && !signInDismissed;

	// Mobile: the draw button and the missed cards in a row above the timeline.
	const mobileHand = (isUserTurn || isGameOver || isServerLed) && (
		// isolate: the draw button's high z-index counts only in here, so it stays under dialogs
		<section aria-labelledby="hand-heading-mobile" className={`isolate lg:hidden flex-shrink-0 border-b border-border ${isPaused && !isGameOver ? "opacity-50 pointer-events-none" : ""}`}>
			<h2 id="hand-heading-mobile" className="sr-only">Draw pile and missed cards</h2>
			<DrawPanelHorizontal {...drawPanelProps} />
		</section>
	);

	// console.log('errorModal before render', errorModal)
	return (
		<div className={`${isPaused ? "is-paused " : ""}h-full w-full flex flex-col overflow-hidden relative`}>
			{/* aria-live region: screen readers read out whatever text appears here.
			    "polite" waits until the reader finishes its current sentence. */}
			<div className="sr-only" aria-live="polite" aria-atomic="true">
				<span key={announcement.id}>{announcement.text}</span>
			</div>


			{errorModal && (
				<div>
					<ErrorModalDialog {...errorModal} />
				</div>
			)}

			<SignInAgainDialog isOpen={needsSignIn} gameId={gameId} onDismiss={() => setSignInDismissed(true)} />
			<SeatLostDialog isOpen={hasLostSeat} onDismiss={() => setSeatLostDismissed(true)} />

			<PlayHeader
				game={panelGame}
				drawnCard={drawnCard}
				statusText={statusText}
				// On a shared device the name tells people to pass it on, so it stands out more.
				isStatusStrong={isShared || (isMulti && isUserTurn && !isGameOver)}
				isSpectator={isSpectator}
				isGameOver={isGameOver}
				onShowResults={isGameOver && !showEndScreen ? () => setShowEndScreen(true) : undefined}
				again={again}
				mistakeGuide={mistakeGuide}
				onDismissMistakeGuide={() => setMistakeGuide(null)}
				allExpanded={allExpanded}
				onToggleAll={handleToggleAll}
				// On several devices, only the host can give up for everybody.
				// In a competitive game it's only about yourself.
				maySurrender={isCompetitive ? mySeatIndex >= 0 && !amOut && (!isShared || isUserTurn) : !isMulti || isHost(gameState, userSession?._id)}
				isOnlyMe={isCompetitive}
				quitter={isSharedRace ? turnName : undefined}
				onSurrender={confirmSurrender}
			/>

			{/* Why the game is about to end. role="status": screen readers hear it too. */}
			{isCompetitive && (
				<p role="status" className="flex-shrink-0 border-b border-border bg-guide px-4 py-1.5 text-center text-sm font-medium text-guide-foreground empty:hidden">
					{lastRound}
				</p>
			)}

			{/* Competitive: above the tabs, so that the open tab touches its timeline. */}
			{isCompetitive && mobileHand}

			{isMulti && (
				<PlayersBar
					game={gameState}
					playerId={userSession?._id}
					online={live.online}
					onChanged={(game) => handleLiveGame({ type: "game", game })}
					isEmojiMuted={emojiMuted}
					onEmojiMutedChange={changeEmojiMuted}
					shownSeat={isCompetitive ? view.seat : undefined}
					onShowSeat={(seat) => showView({ seat })}
					mistakeGuide={isCompetitive ? mistakeGuide : null}
					onDismissMistakeGuide={() => setMistakeGuide(null)}
				/>
			)}

			{isSharedRace && (
				// Everybody's points, in turn order. Nobody is "you" here, and nobody
				// can be offline: that's what the two empty props say.
				<section aria-label="Players" className={TAB_STRIP}>
					<PlayerTabs game={gameState} playerId={undefined} online={null} shownSeat={view.seat} onShowSeat={(seat) => showView({ seat })} />
				</section>
			)}

			{!isCompetitive && mobileHand}

			{/* Main game area */}
			<div className="flex-1 flex justify-center overflow-hidden relative">
				<div className="w-full max-w-[1200px] flex flex-col lg:flex-row overflow-hidden relative">
					{/* Desktop: right column - Draw + missed cards. It comes first in the DOM
					    so keyboard users reach Draw before every timeline card; lg:order-2
					    keeps it on the right on screen. */}
					{/* Mobile Waiting: Stacked section */}
					{/* h-[calc(100vh-120px)] */}
					{/* Once the game is over, spectators see the missed cards and their years too. */}
					{(isUserTurn || isGameOver || isServerLed) && (
						<section aria-labelledby="hand-heading" className={`hidden lg:block lg:max-w-[400px] lg:flex-shrink-0 lg:order-2 border-l border-border p-4 overflow-y-auto ${isPaused && !isGameOver ? "opacity-50 pointer-events-none" : ""}`}>
							<h2 id="hand-heading" className="sr-only">Draw pile and missed cards</h2>
							<DrawPanelVertical {...drawPanelProps} turnName={isShared ? turnName : undefined} />
						</section>
					)}

					<TimelineArea
						scrollMemory={scrollMemory.current}
						scrollKey={isCompetitive ? view.seat : 0}
						// The same order as the tabs, which on a shared device is the turn order
						place={isCompetitive ? tabOrder(gameState.seats!.length, isShared ? -1 : mySeatIndex).indexOf(view.seat) : 0}
						game={gameState}
						eventIds={shownGame.state.timelineCollaborative}
						drawnCard={showsCard ? drawnCard : null}
						bar={seatBar || (follow && (
							// One timeline for everybody: there's only the switch to show
							<div className="flex flex-shrink-0 items-center border-b border-border bg-background px-4 py-2">
								<FollowSwitch {...follow} />
							</div>
						))}
						isOthers={isCompetitive && !isMyView}
						hideGaps={!showsCard && !isMyView}
						isGameOver={isGameOver}
						onCorrectMove={handleCorrectMove}
						onIncorrectMove={handleIncorrectMove}
						newlyPlacedId={newlyPlacedId}
						allExpanded={allExpanded}
						onExpandChange={handleExpandChange}
						// The guide explains "your timeline", so it's only on that one.
						guideClass={isCompetitive && !isMyView ? "guide-0" : guideClass}
						watching={isWatching ? { name: turnName, gap: live.gap, isFollowed: followsMoves } : undefined}
						onConsider={isMulti && isUserTurn ? live.consider : undefined}
						waitingFor={isShared || isWatching ? turnName : undefined}
						lookingAt={lookingAt}
					/>

					{/* Looking around with a card in hand */}
					{isCompetitive && isUserTurn && drawnCard && !showsCard && (
						<CardStrip card={drawnCard} onBack={() => showView(null)} owner={isShared ? turnName : undefined} />
					)}

					{isMulti && (
						<EmojiLayer
							seats={gameState.seats ?? []}
							isMuted={emojiMuted}
							subscribe={live.onReaction}
							sendTo={isWatching && !isSpectator ? turnName : undefined}
							isConnected={live.isConnected}
							onReact={live.react}
						/>
					)}
				</div> {/* end 1200px container */}
			</div> {/* end main game area */}
			{isPassing && isHandover && (
				<HandoverScreen
					name={turnName}
					// What was announced last is how the move went.
					lastMove={holder === null ? undefined : announcement.text}
					onReady={() => {
						setNewlyPlacedId(null);
						setNewlyIncorrectId(null);
						setChosenView(null);
						setHolder(gameState.state.currentTurn);
					}}
				/>
			)}
			{isGameOver && showEndScreen && (
				<GameEndScreen
					// On a shared device the winner is there, so that's worth a celebration.
					isVictory={result ? result.isMine || isShared : isVictory}
					race={result && { title: result.title, seats: gameState.seats ?? [], mine: mySeatIndex }}
					seatNames={gameState.seats?.map((seat) => seat.name)}
					seatStats={gameState.seatStats}
					again={again}
					save={save}
					gameEndDescription={result?.description ?? gameEndDescription}
					timelineLenth={gameState.state.timelineCollaborative.length}
					// Every wrong guess, also on cards that were placed right later. Older
					// games have no count, so use the cards still in the missed pile.
					incorrectCount={gameState.state.mistakeCount ?? gameState.state.incorrectCardStack.length}
					remainingEvents={gameState.remainingEventCount ?? 0}
					onViewTimeline={() => setShowEndScreen(false)}
				/>
			)}
		</div>
	);
}