/**
 * Game Service - Provides game creation and management utilities
 * This module contains functions for creating games with predefined settings
 */

import { playerFetch } from "./auth";
import { getApiUrl } from "../config";
import { DEFAULT_MISTAKE_MODE } from "../types";
import { gameTrackingFields } from "./tracking";

/**
 * Default settings for a simple/beginner game
 * Uses collaborative mode, single player, medium difficulty, and broad historical range
 */
export const SIMPLE_GAME_SETTINGS = {
	gameMode: "collaborative" as const,
	deviceMode: "single" as const,
	playerNames: [] as string[],
	strikeLimit: 3,
	mistakeMode: DEFAULT_MISTAKE_MODE,
	targetScore: 10,
	beginningFrom: "2000 BCE",
	upThrough: `${new Date().getFullYear()} CE`,
	filterTags: [] as string[],
	difficultyMin: 2,
	difficultyMax: 3,
};

/** The name the quick-start game is recorded under in the usage stats. */
export const SIMPLE_GAME_PRESET = "Show me how to play";

/**
 * Creates a new game with beginner-friendly default settings
 * This is used for the "Show me how to play" quick start option
 * 
 * @returns Promise resolving to the created game data with _id
 * @throws Error if game creation fails
 */
export async function createSimpleGame() {
	// todo revise the SIMPLE_GAME_SETTINGS into something appropriate for the user's expected education: based on language, and possibly ip

	const baseUrl = getApiUrl();

	// playerFetch gets (or creates) the player's token and adds it. The body is
	// built from the player id, so a retry after a rejected token names the
	// NEW player (see services/auth.ts).
	const response = await playerFetch(`${baseUrl}/games`, (playerId) => ({
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			playerId,
			...SIMPLE_GAME_SETTINGS,
			// Usage tracking: timezone, admin-browser flag, and which start this was
			...gameTrackingFields(SIMPLE_GAME_PRESET),
		}),
	}));

	const data = await response.json();

	if (!response.ok) {
		throw new Error(data.error || "Failed to create game. Please try again.");
	}

	return data;
}

