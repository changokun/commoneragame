/**
 * The emoji a waiting player can send to the player whose turn it is, in a
 * game on several devices. To change the set, change this list: nothing else
 * (the API included) knows which emoji there are.
 */
export interface Reaction {
	/** What's sent: lowercase letters only, or the API ignores it */
	id: string;
	emoji: string;
	/** What it means: the button's name and tooltip, and what screen readers say */
	label: string;
	/** It falls to the bottom edge instead of floating up from it */
	falls?: boolean;
}

export const REACTIONS: Reaction[] = [
	{ id: "agree", emoji: "👍", label: "I agree" },
	{ id: "unsure", emoji: "🤔", label: "Not sure about that" },
	// The oldest events are at the top of the timeline, on every screen size.
	{ id: "up", emoji: "⬆️", label: "Further up, earlier" },
	{ id: "down", emoji: "⬇️", label: "Further down, later", falls: true },
	{ id: "bravo", emoji: "👏", label: "Nice one" },
	{ id: "laugh", emoji: "😂", label: "Ha!" },
];
