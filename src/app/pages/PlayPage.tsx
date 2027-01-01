import { useParams, useNavigate, useLocation, Link, Navigate } from "react-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import { Settings, PlusCircle, Users, Flag } from "lucide-react";
import { Button } from "../components/ui/button";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { Card } from "../components/ui/card";
import { Timeline } from "../components/Timeline";
import { StrikePlaceholderCard } from "../components/StrikePlaceholderCard";
import { GameEndScreen } from "../components/GameEndScreen";
// All local storage (event cache, saved game, one-time guides) goes through
// services/storage.ts, which survives deploys and never throws on bad data.
import { readEventCache, cacheEvents, getSavedGameId, saveGameId, forgetGame, forgetSavedGameId, clearEventCaches, markMistakeGuideSeen } from "../services/storage";
import { Player, GameState, UserSession, Event, Strike, MistakeMode } from "../types";
import { createNetworkErrorModal, ApiError, NetworkError, ErrorModalConfig, DevelopmentError, InvalidMoveError } from "../errors";
import { ErrorModalDialog } from "../errors/ErrorModalDialog";
import { AccountLink } from "../components/AccountLink";
import { EventCard } from "../components/EventCard";
import { DrawPanelHorizontal } from "../components/DrawPanelHorizontal";
import { DrawPanelVertical } from "../components/DrawPanelVertical";
import { ensureVerifiedAuth, playerFetch } from "../services/auth";
import { getStoredAccount, useAccount } from "../services/account";
import { getApiUrl } from "../config";
import { countMistakes, mistakeModeOf, getGameEndResult } from "../game/gameEnd";
import { HealthBar } from "../components/HealthBar";
import { Popover, PopoverAnchor, PopoverContent } from "../components/ui/popover";
import { describeDraw, describeCorrectMove, describeIncorrectMove, describeTurn } from "../game/announcements";
import { currentPlayerName, isHotSeat, mayPlay, nextTurn } from "../game/turns";
import { gapStatuses, sortEventsByDate } from "../game/placement";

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
	return gapStatuses(sortEventsByDate(timeline), drawnCard).filter((status) => status !== "open").length;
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

	return <GameScreen gameId={gameId} />;
}

/** The game itself: owns the game's state and every move the player makes. */
function GameScreen({ gameId }: GameScreenProps) {
	const navigate = useNavigate();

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
		const response = await playerFetch(`${getApiUrl()}/games/${gameId}${path}`, init);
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
	const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);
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

				// Transform any ID-only items in incorrectCardStack to full objects
				if (data.state?.incorrectCardStack?.length > 0) {
					data.state.incorrectCardStack = await Promise.all(
						data.state.incorrectCardStack.map(async (cardOrId) => {
							// console.log('transform cardOrId', typeof cardOrId, cardOrId)
							if (typeof cardOrId === 'string') {
								return await getEventById(cardOrId);
							} else if (cardOrId.title) {
								return cardOrId;
							} else if (cardOrId._id) {
								// console.log('cardOrId', cardOrId)
								const event = await getEventById(cardOrId._id)
								// console.log('event', event)
								if (!event) return null; // event no longer available: dropped below
								event.strikes = cardOrId.strikes ? cardOrId.strikes : [];
								// console.log('event', event)
								return event;
							} else {
								console.error('oh fuck')
							}
						})
					);
					// Filter out cards whose event couldn't be loaded, so one missing
					// event can't break the whole page
					data.state.incorrectCardStack = data.state.incorrectCardStack.filter(Boolean);
				}
				setGameState(data);
				// "Resume" shouldn't offer a finished game. An unfinished one is
				// remembered below, once we know this isn't a spectator.
				if (data.state?.state === 'complete') forgetSavedGameId(id);
				// Only the game being looked at needs its events cached: dropping
				// the other games' caches keeps storage from filling up over time.
				clearEventCaches(id);
				console.log('just got this gamestate data', data)
				// Check if there's a limbo event (drawn but not yet guessed)
				if (data.state?.limbo) {
					// Set the limbo event as the drawn card if we found it
					// data.state.limbo should be a prototype with an _id. expand that and then attach whatever else is in data.state.limbo
					const expandedLimbo = await getEventById(data.state.limbo._id);
					setDrawnCard({...expandedLimbo, ...data.state.limbo});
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
		if (isPlayer && gameState.state.state !== 'complete') saveGameId(gameState._id);

		// Check if it's the user's turn
		// In a hot-seat game it's always "this device's" turn: somebody here plays.
		setIsUserTurn(isHotSeat(gameState)
			? isPlayer
			: gameState.players[gameState.state.currentTurn]?._id === userSession._id);

	}, [gameState, userSession]);


	const guideLevel = gameState?.state ? Math.max(0, 7 - gameState.state.timelineCollaborative.length) : 5;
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
	const gameEndDescription = gameState?.viewData?.gameEndDescription || "Game Over, Man!"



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


	// useEffect: announce each newly drawn card to screen readers. Watching
	// drawnCard covers all three ways a card arrives (draw, draw by id, redraw
	// from the missed pile). Keyed on the id so expanding or collapsing the
	// card (which replaces the object) doesn't announce it again.
	useEffect(() => {
		if (drawnCard?.title) announce(describeDraw(drawnCard, countRuledOutGaps(gameId, gameState?.state.timelineCollaborative ?? [], drawnCard)));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [drawnCard?._id, announce]);

	// useEffect: say once, out loud, that an empty draw pile doesn't end the
	// game while missed cards remain. (The panels show the same rule as text.)
	const missedLeft = gameState?.state.incorrectCardStack.length ?? 0;
	const pileEmpty = gameState ? (gameState.remainingEventCount ?? 0) <= 0 : false;
	useEffect(() => {
		if (pileEmpty && missedLeft > 0 && !drawnCard && gameState?.state.state === 'underway') {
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

	const isCollaborative = gameState.gameMode === "collaborative";

	const isShared = isHotSeat(gameState);
	const turnName = currentPlayerName(gameState);

	// Determine what to show in the status pill
	// If user is a participant and it's their turn, show "Your turn"
	// If user is a participant but not their turn, show "{currentPlayerName}'s turn (Watching)"
	// If user is a spectator, show "{currentPlayerName}'s turn (Spectating)"
	// On a shared device "Your turn" would say nothing, so always use the name.
	const statusText = isShared && isGameOver
		? "Game over"
		: isSpectator
			? `${turnName}’s turn (Spectating)`
			: isUserTurn && !isShared
				? "Your turn"
				: `${turnName}’s turn`;

	/**
	 * What a screen reader should hear about the next turn after a move: nothing
	 * in a game for one player, or when that move ended the game.
	 * @param newGameState - the game after the move, with the turn passed on
	 */
	const turnAnnouncement = (newGameState: GameState): string => {
		if (!isShared || !userSession) return "";
		const result = getGameEndResult({
			gameState: newGameState, drawnCard: null, strikeCount: countMistakes(newGameState, null),
			playerSurrendered, player: userSession,
		});
		return result ? "" : describeTurn(currentPlayerName(newGameState));
	};

	const handleDrawCard = async () => {
		console.log('handleDrawCard()', 'isUserTurn:', isUserTurn, 'isSpectator:', isSpectator)
		if (!isUserTurn || isSpectator) return;

		setIsPaused(true);

		try {
			console.log('DRAWING ONE EVENT FROM API')
			const response = await gameFetch('/draw');
			// Not our game (any more): gameFetch opened the sign-in dialog.
			if (response.status === 403) {
				setIsPaused(false);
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
			return response;
		} catch (error) {
			console.error("Failed to report move:", error);
			return null;
		}
	};

	const handleCorrectMove = async (placement: { a: string; b: string }) => {
		console.log("CORRECT YAY")
		// we don't do anything with the args, see the Incorrect process.

		// Spectators cannot make moves
		if (isSpectator || !isUserTurn) return;

		// Store the drawn card ID before clearing it, so we can use it below
		const drawnCardId = drawnCard._id;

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
		const livesLostNow = countMistakes(newGameState, null);
		let spoken = describeIncorrectMove(drawnCard, livesLostNow, gameState.settings.strikeLimit);

		// First mistake in this mode for this player (remembered in
		// localStorage): explain the lost heart once, by the hearts.
		const mode = mistakeModeOf(gameState);
		const livesLeft = Math.max(0, gameState.settings.strikeLimit - livesLostNow);
		// markMistakeGuideSeen is true only the first time (and only asked
		// while lives are left, so the last life's miss doesn't use it up).
		if (livesLeft > 0 && markMistakeGuideSeen(mode)) {
			const guide = mistakeGuideText(mode);
			setMistakeGuide(guide);
			spoken = `${spoken} ${guide}`;
		}
		announce(spoken + turnAnnouncement(newGameState));
		checkForGameEnd(newGameState, null);

		// Report the incorrect move to the server
		reportMove(drawnCardId, false, a, b, aDisplay, bDisplay, earlierEventId, laterEventId, missGaps, missYears);
	}

	// Helper function to redraw a card from the incorrect stack
	// Called when user clicks on an incorrect card instead of a random draw
	const handleRedrawCard = async (card: any) => {
		// Spectators can't draw
		if (!gameState || isSpectator || !isUserTurn) return;

		console.log('user wants this card again', card)
		setIsPaused(true);

		// Call API to redraw this specific event
		try {

			// Remove from incorrect stack
			const newIncorrectStack = gameState.state.incorrectCardStack.filter(
				(c: any) => c._id !== card._id
			);

			// Set as drawn card and update state
			setGameState({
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
			if (response.status === 201) {

			}
		} catch (error) {
			console.error("Failed to redraw card:", error);
		}
	};

	/**
	 * Surrender the game - immediately puts the game in defeat state
	 * This will end the game with a loss for the current player
	 */
	const handleSurrender = async () => {
		// Show confirmation dialog instead of surrendering immediately
		setShowSurrenderConfirm(true);
	};

	/**
	 * Confirmed surrender - actually executes the surrender after user confirmation
	 */
	const confirmSurrender = async () => {
		setShowSurrenderConfirm(false);
		if (!gameId || !userSession || isSpectator || isGameOver) return;
		setPlayerSurrendered(true); // Effect will trigger checkForGameEnd
	};


	// console.log('drawnCard before render', drawnCard)
	let badRangeTexts:string[] = []
	if(drawnCard?.strikes?.length) {
		drawnCard.strikes.forEach(strike => {
			if(strike.rangeKnownBad) {
				badRangeTexts.push(strike.rangeKnownBad)
			}
		})
	}

	// Signed out of a game that belongs to an account: the sign-in expired, or
	// the player signed out in another tab. Offer the way back.
	const wasMine = !isGameOver && mayPlay(gameState, accountAtStart?._id);
	const needsSignIn = !account && (wasRefused || wasMine) && !signInDismissed;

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

		{/* onOpenChange(false) comes from "Just watch" and the Escape key. A move the
		    API refused isn't lost: its card is still drawn when the game reloads. */}
		<AlertDialog open={needsSignIn} onOpenChange={(open) => { if (!open) setSignInDismissed(true); }}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Sign in to keep playing</AlertDialogTitle>
					<AlertDialogDescription>
						This game belongs to an account, and you’re signed out. Sign in to carry on where you left off.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Just watch</AlertDialogCancel>
					<AlertDialogAction onClick={() => navigate(`/sign-in?next=/play/${gameId}`)}>Sign in</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>




			{/* Compact header: two rows on mobile, single row on desktop */}
			<header className="flex-shrink-0 flex flex-col lg:flex-row lg:items-center lg:gap-3 px-4 py-2 border-b border-border">
				{/* Row 1: title + settings + account link. "lg:contents" makes this row's
				    box disappear on desktop, so its children sit directly in the header's
				    single row and lg:order-last can put the account link at the far right. */}
				<div className="flex items-center gap-3 lg:contents">
					<h1 className="text-lg font-bold text-muted-foreground whitespace-nowrap">
						Common Era
					</h1>
					<div className="flex items-center gap-1 empty:hidden">
						{isGameOver && !showEndScreen && (
							<Button variant="outline" size="sm" onClick={() => setShowEndScreen(true)}>
								Results
							</Button>
						)}
						{/* <Button variant="ghost" size="icon">
							<Settings className="h-4 w-4" />
						</Button> */}
					</div>
					{/* Signing in mid-game keeps the game (the account claims it) and comes back here. */}
					<AccountLink returnTo={`/play/${gameId}`} className="ml-auto lg:order-last" />
				</div>

				{/* Row 2 (mobile) / inline (desktop): status pill + spectator + stats */}
				<div className="flex items-center gap-3 flex-wrap">
					{/* On a shared device the name tells people to pass it on, so it stands out more. */}
					<span className={`text-sm bg-muted px-3 py-1 rounded-full whitespace-nowrap ${isShared ? "font-semibold" : "text-muted-foreground"}`}>
						{statusText}
					</span>
					{isSpectator && (
						<span className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded whitespace-nowrap">
							Spectating
						</span>
					)}

					<div className="flex items-center gap-3 text-xs text-muted-foreground">
						{isCollaborative ? (
							<>
								<span title="Timeline length">Score: {gameState.state.timelineCollaborative.length - 2}</span>
								{/* <span title="Remaining events">Remaining Events: {gameState.remainingEventCount ?? 0}</span> */}
								{/* Popover: the first-mistake guide balloon, anchored to the hearts.
								    onOpenAutoFocus is prevented so it doesn't pull keyboard focus away. */}
								<Popover open={!!mistakeGuide} onOpenChange={(open) => { if (!open) setMistakeGuide(null); }}>
									<PopoverAnchor asChild>
										<HealthBar
											limit={gameState.settings.strikeLimit}
											lost={countMistakes(gameState, drawnCard)}
											mode={mistakeModeOf(gameState)}
										/>
									</PopoverAnchor>
									<PopoverContent
										side="bottom"
										align="start"
										onOpenAutoFocus={(e) => e.preventDefault()}
										className="mistake-guide bg-guide text-guide-foreground border-0 text-sm"
									>
										<p>{mistakeGuide}</p>
										<Button size="sm" variant="outline" className="mt-3 bg-background text-foreground" onClick={() => setMistakeGuide(null)}>
											Got it
										</Button>
									</PopoverContent>
								</Popover>
							</>
						) : (
							gameState.players.map((player, index) => (
								<span
									key={player._id || index}
									className={`px-2 py-0.5 rounded ${index === gameState.state.currentTurn ? "bg-primary/20 font-semibold" : ""}`}
								>
									{player.username}: {player.score ?? 0}
								</span>
							))
						)}
						<Button variant="secondary" className="hover:bg-accent/50 cursor-pointer" onClick={handleToggleAll}>{allExpanded ? 'Collapse All' : 'Expand All'}</Button>
						
						<Button 
							variant="secondary" 
							onClick={() => setShowSurrenderConfirm(true)}
							disabled={isSpectator || isGameOver}
							className="gap-1 hover:bg-destructive/90 cursor-pointer"
						>
							<Flag className="h-3 w-3" />
							Surrender
						</Button>

							{/* Surrender Confirmation Dialog */}
							<AlertDialog open={showSurrenderConfirm} onOpenChange={setShowSurrenderConfirm}>
								<AlertDialogContent>
									<AlertDialogHeader>
										<AlertDialogTitle>Are you sure you want to surrender?</AlertDialogTitle>
										<AlertDialogDescription>
											This will immediately end the game in defeat. You cannot undo this action.
										</AlertDialogDescription>
									</AlertDialogHeader>
									<AlertDialogFooter>
										<AlertDialogCancel>Cancel</AlertDialogCancel>
										<AlertDialogAction onClick={confirmSurrender}>
											Surrender
										</AlertDialogAction>
									</AlertDialogFooter>
								</AlertDialogContent>
							</AlertDialog>


						
					</div>
				</div>
			</header>

			{/* Mobile: Draw + Incorrect Stack Row - shown below header on small screens */}
			{(isUserTurn || isGameOver) && (
				<section aria-labelledby="hand-heading-mobile" className={`lg:hidden flex-shrink-0 border-b border-border ${isPaused && !isGameOver ? "opacity-50 pointer-events-none" : ""}`}>
					<h2 id="hand-heading-mobile" className="sr-only">Draw pile and missed cards</h2>
					<DrawPanelHorizontal
						onDraw={handleDrawCard}
						incorrectCards={gameState.state.incorrectCardStack}
						drawStackEmpty={drawStackEmpty}
						isGameOver={isGameOver}
						onRedraw={handleRedrawCard}
						newlyIncorrectId={newlyIncorrectId}
						allExpanded={allExpanded}
						onExpandChange={handleExpandChange}
						guideClass={guideClass}
						drawnCard={drawnCard}
						gameState={gameState}
					/>
				</section>
			)}

			{/* Main game area */}
			<div className="flex-1 flex justify-center overflow-hidden relative">
				<div className="w-full max-w-[1200px] flex flex-col lg:flex-row overflow-hidden relative">
					{/* Desktop: right column - Draw + missed cards. It comes first in the DOM
					    so keyboard users reach Draw before every timeline card; lg:order-2
					    keeps it on the right on screen. */}
					{/* Mobile Waiting: Stacked section */}
					{/* h-[calc(100vh-120px)] */}
					{/* Once the game is over, spectators see the missed cards and their years too. */}
					{(isUserTurn || isGameOver) && (
						<section aria-labelledby="hand-heading" className={`hidden lg:block lg:max-w-[400px] lg:flex-shrink-0 lg:order-2 border-l border-border p-4 overflow-y-auto ${isPaused && !isGameOver ? "opacity-50 pointer-events-none" : ""}`}>
								<h2 id="hand-heading" className="sr-only">Draw pile and missed cards</h2>
								<DrawPanelVertical
									onDraw={handleDrawCard}
									incorrectCards={gameState.state.incorrectCardStack}
									drawStackEmpty={drawStackEmpty}
									isGameOver={isGameOver}
									onRedraw={handleRedrawCard}
									newlyIncorrectId={newlyIncorrectId}
									allExpanded={allExpanded}
									onExpandChange={handleExpandChange}
									guideClass={guideClass}
									drawnCard={drawnCard}
									gameState={gameState}
									turnName={isShared ? turnName : undefined}
								/>
							</section>
					)}

					{/* Desktop: Left Column - Timeline */}
					{/* Mobile Waiting: Stacked section */}
					<section aria-labelledby="timeline-heading" className={`flex flex-col h-[calc(100vh-89px-49px)] lg:h-[calc(100vh-53px)] lg:max-w-[800px] lg:flex-1 lg:order-1 relative z-20 overflow-y-auto`}>
						<h2 id="timeline-heading" className="sr-only">Timeline</h2>


						{/* Timeline Cards - scrollable container */}
						{/* <div className="flex-1 p-4 pt-0"> */}
							<Timeline
								events={gameState.state.timelineCollaborative}
								gameId={gameId}
								// Giving up with a card in hand: it can't be placed any more
								drawnCard={isGameOver ? null : drawnCard}
								handleCorrectMove={handleCorrectMove}
								handleIncorrectMove={handleIncorrectMove}
								newlyPlacedId={newlyPlacedId}
								allExpanded={allExpanded}
								onExpandChange={handleExpandChange}
								guideClass={guideClass}
								gameState={gameState}
							/>
						{/* </div> */}

						{/* Drawn Card - absolutely positioned over right middle of timeline */}
						{drawnCard && (
							<EventCard
								variant="drawn"
								event={drawnCard}
								badRangeTexts={badRangeTexts}
								allExpanded={allExpanded}
								onExpandChange={handleExpandChange}
								isNewlyPlaced={false}
								// guide-0: no "Where does this event go?" after the game
								guideClass={isGameOver ? 'guide-0' : guideClass}
								gameState={gameState}
								isGameOver={isGameOver}
								waitingFor={isShared ? turnName : undefined}
							/>
						)}
					</section>




				</div> {/* end 1200px container */}
			</div> {/* end main game area */}
			{isGameOver && showEndScreen && (
				<GameEndScreen
					isVictory={isVictory}
					gameMode={gameState.gameMode}
					players={gameState.players}
					seatNames={gameState.seats?.map((seat) => seat.name)}
					gameEndDescription={gameEndDescription}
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