/**
 * Tests for src/app/game/gameEnd.ts
 *
 * The game-end rules are a plain function, so each test builds a game state
 * describing one situation ("2 strikes, limit 3", "timeline reached the
 * target") and checks the answer. No React state or API calls involved.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { countStrikes, countMistakes, mistakeModeOf, getGameEndResult, GameEndInput } from './gameEnd';
import { Event, GameState } from '../types';

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

/** A card carrying `n` strikes (other Event fields aren't read here). */
function cardWithStrikes(n: number): Event {
	const strikes = Array.from({ length: n }, () => ({ playerId: 'p1' }));
	return { _id: `card-${Math.random()}`, strikes } as unknown as Event;
}

/** A card with no `strikes` field at all, as freshly drawn cards come from the API. */
function freshCard(): Event {
	return { _id: 'fresh' } as unknown as Event;
}

/**
 * A collaborative game in progress: target 10, strike limit 3, 5 cards
 * placed, 20 left to draw. Pass overrides for the parts a test cares about.
 */
function makeGameState(overrides: {
	gameMode?: GameState['gameMode'];
	targetScore?: number;
	strikeLimit?: number;
	timelineLength?: number;
	remainingEventCount?: number | undefined;
} = {}): GameState {
	const {
		gameMode = 'collaborative',
		targetScore = 10,
		strikeLimit = 3,
		timelineLength = 5,
	} = overrides;
	// `'remainingEventCount' in overrides` lets a test pass undefined on purpose
	const remainingEventCount = 'remainingEventCount' in overrides ? overrides.remainingEventCount : 20;

	return {
		gameMode,
		deviceMode: 'single',
		settings: { targetScore, strikeLimit, turnOrder: 'sequential' },
		state: {
			state: 'underway',
			timelineCollaborative: Array.from({ length: timelineLength }, (_, i) => `event-${i}`),
			currentTurn: 0,
			currentEventIndex: 0,
			agreedEvents: [],
			incorrectCardStack: [],
		},
		players: [{ _id: 'p1', username: 'Ada' }],
		remainingEventCount,
		viewData: {},
	};
}

const player = { _id: 'p1', username: 'Ada' };

/** Input for "nothing special happened": no surrender, no strikes, a card in hand. */
function makeInput(overrides: Partial<GameEndInput> = {}): GameEndInput {
	return {
		gameState: makeGameState(),
		drawnCard: freshCard(),
		strikeCount: 0,
		playerSurrendered: false,
		player,
		...overrides,
	};
}

// ---------------------------------------------------------------------------
// countStrikes
// ---------------------------------------------------------------------------
describe('countStrikes', () => {
	it('is 0 with no incorrect cards and no card in hand', () => {
		expect(countStrikes([], null)).toBe(0);
	});

	it('adds up the strikes on every card in the incorrect stack', () => {
		expect(countStrikes([cardWithStrikes(1), cardWithStrikes(2)], null)).toBe(3);
	});

	it('counts cards without a strikes field as 0', () => {
		expect(countStrikes([freshCard(), cardWithStrikes(1)], null)).toBe(1);
	});

	it('includes strikes on the drawn card (a card redrawn from the incorrect stack)', () => {
		expect(countStrikes([cardWithStrikes(1)], cardWithStrikes(2))).toBe(3);
	});

	it('ignores a drawn card with no strikes', () => {
		expect(countStrikes([cardWithStrikes(1)], freshCard())).toBe(1);
	});
});

// ---------------------------------------------------------------------------
// getGameEndResult
// ---------------------------------------------------------------------------
describe('getGameEndResult', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('returns null while play continues', () => {
		expect(getGameEndResult(makeInput())).toBeNull();
	});

	describe('surrender', () => {
		it('ends the game as a loss', () => {
			expect(getGameEndResult(makeInput({ playerSurrendered: true }))).toEqual({
				state: 'complete',
				victor: '',
				description: 'Ada gave up!',
				endReason: 'surrender',
			});
		});

		it('takes priority over reaching the target score', () => {
			const input = makeInput({
				playerSurrendered: true,
				gameState: makeGameState({ timelineLength: 10, targetScore: 10 }),
			});
			expect(getGameEndResult(input)?.description).toBe('Ada gave up!');
		});
	});

	it('blames and praises the team, not one player, when several share the device', () => {
		const team = (over = {}) => {
			const gameState = makeGameState({ timelineLength: 10, targetScore: 10 });
			gameState.seats = [{ name: 'Sam', player: null }, { name: 'Ada', player: 'p1' }];
			return getGameEndResult(makeInput({ gameState, ...over }))?.description;
		};
		expect(team()).toBe('Together you arranged 10 events in your timeline!');
		expect(team({ playerSurrendered: true })).toBe('The team gave up!');
		expect(team({ strikeCount: 3 })).toBe('The team made too many mistakes');
	});

	describe('strike limit', () => {
		it('keeps playing below the limit', () => {
			expect(getGameEndResult(makeInput({ strikeCount: 2 }))).toBeNull();
		});

		it('ends the game as a loss when strikes reach the limit', () => {
			expect(getGameEndResult(makeInput({ strikeCount: 3 }))).toEqual({
				state: 'complete',
				victor: '',
				description: 'Ada made too many mistakes',
				endReason: 'outOfHearts',
			});
		});

		it('also ends the game when strikes are over the limit', () => {
			expect(getGameEndResult(makeInput({ strikeCount: 5 }))?.victor).toBe('');
		});
	});

	describe('target score', () => {
		it('keeps playing one card short of the target', () => {
			const input = makeInput({ gameState: makeGameState({ timelineLength: 9, targetScore: 10 }) });
			expect(getGameEndResult(input)).toBeNull();
		});

		it('ends the game as a win when the timeline reaches the target', () => {
			const input = makeInput({ gameState: makeGameState({ timelineLength: 10, targetScore: 10 }) });
			expect(getGameEndResult(input)).toEqual({
				state: 'complete',
				victor: 'p1',
				description: 'Ada successfully arranged 10 events in their timeline!',
				endReason: 'target',
			});
		});
	});

	describe('empty draw pile', () => {
		it('keeps playing while a card is still in hand', () => {
			const input = makeInput({ gameState: makeGameState({ remainingEventCount: 0 }), drawnCard: freshCard() });
			expect(getGameEndResult(input)).toBeNull();
		});

		// Decided 2026-12-15: an empty draw pile is a win only once every
		// missed card has also been placed correctly.
		it('wins when nothing is in hand, nothing is left to draw and the missed pile is empty', () => {
			const input = makeInput({ gameState: makeGameState({ remainingEventCount: 0 }), drawnCard: null });
			expect(getGameEndResult(input)).toEqual({
				state: 'complete',
				victor: 'p1',
				description: 'Every event is in its place, missed cards included!',
				endReason: 'allPlaced',
			});
		});

		it('keeps playing while missed cards still need placing', () => {
			const gameState = makeGameState({ remainingEventCount: 0 });
			gameState.state.incorrectCardStack = [cardWithStrikes(1)];
			expect(getGameEndResult(makeInput({ gameState, drawnCard: null, strikeCount: 1 }))).toBeNull();
		});

		it('treats a missing remainingEventCount as an empty pile', () => {
			const input = makeInput({ gameState: makeGameState({ remainingEventCount: undefined }), drawnCard: null });
			expect(getGameEndResult(input)?.description).toBe('Every event is in its place, missed cards included!');
		});

		it('keeps playing with nothing in hand if cards are left to draw', () => {
			const input = makeInput({ gameState: makeGameState({ remainingEventCount: 1 }), drawnCard: null });
			expect(getGameEndResult(input)).toBeNull();
		});
	});

	it('returns null for competitive games (not built yet) and logs a warning', () => {
		// vi.spyOn replaces console.warn for this test, so we can check it was
		// called without printing to the test output.
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const input = makeInput({ playerSurrendered: true, gameState: makeGameState({ gameMode: 'competitive' }) });
		expect(getGameEndResult(input)).toBeNull();
		expect(warn).toHaveBeenCalled();
	});
});


describe('mistake modes', () => {
	/** A game in the given mode with some strikes on the board. */
	function gameWith(mode: 'permanent' | 'fixable' | undefined, mistakeCount: number | undefined, pile: Event[]): GameState {
		const gameState = makeGameState();
		gameState.settings.mistakeMode = mode;
		gameState.state.mistakeCount = mistakeCount;
		gameState.state.incorrectCardStack = pile;
		return gameState;
	}

	it('defaults to permanent when the game has no mode', () => {
		expect(mistakeModeOf(gameWith(undefined, 0, []))).toBe('permanent');
	});

	describe('permanent', () => {
		it('counts every mistake ever made, even after the missed card was placed', () => {
			// Two mistakes were made, then the card was placed correctly: the pile is empty.
			expect(countMistakes(gameWith('permanent', 2, []), null)).toBe(2);
		});

		it('falls back to the strikes in play for games without a mistakeCount', () => {
			expect(countMistakes(gameWith('permanent', undefined, [cardWithStrikes(2)]), cardWithStrikes(1))).toBe(3);
		});
	});

	describe('fixable', () => {
		it('counts only the strikes on cards still in play', () => {
			expect(countMistakes(gameWith('fixable', 5, [cardWithStrikes(2)]), cardWithStrikes(1))).toBe(3);
		});

		it('wins every life back once the missed cards are placed', () => {
			expect(countMistakes(gameWith('fixable', 5, []), null)).toBe(0);
		});
	});
});
