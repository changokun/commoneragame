import { Fragment } from "react";
import { difficultyRangeLabel, gameDates } from "../game/presets";
import type { GameState } from "../types";

interface GameSettingsListProps {
	game: GameState;
}

/**
 * GameSettingsList: what a game was set up with, and how it's won. In the waiting
 * list before a game, and behind "Review Game Settings" while playing.
 */
export function GameSettingsList({ game }: GameSettingsListProps) {
	const { stack, settings, preset } = game;
	const { from, to } = gameDates(game);
	const topics = stack?.tagNames ?? [];
	const isCompetitive = game.gameMode === "competitive";
	// Before the start, a game on several devices can still have one player.
	const isForSeveral = game.deviceMode === "multiple" || (game.seats?.length ?? 0) > 1;
	// The rows of the list. `false` ones are filtered out below.
	const rows = [
		isForSeveral && ["Players", isCompetitive ? "Against each other" : "Together, with one timeline"],
		preset && ["Game", preset],
		stack && ["Years", `${from} to ${to}`],
		topics.length > 0 && ["Topics", topics.join(", ")],
		stack?.difficultyMin && stack.difficultyMax && ["Difficulty", difficultyRangeLabel([stack.difficultyMin, stack.difficultyMax])],
		["To win", isCompetitive
			? `The longest timeline, once one is ${settings.targetScore} events long, including the two it starts with. The round is always finished, so everybody gets equally many turns. After a tie, you play another round.`
			: `${settings.targetScore} events in the timeline, including the two it starts with`],
		["Hearts", `${settings.strikeLimit}${isCompetitive ? " each" : isForSeveral ? ", shared" : ""}. ${settings.mistakeMode === "fixable" ? "Mistakes can be fixed." : "Mistakes are permanent."}`],
	].filter(Boolean) as [string, string][];

	return (
		// <dl>: a list of names and values. aria-live: screen readers hear a change.
		<dl aria-live="polite" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
			{rows.map(([label, value]) => (
				// Fragment with a key: two cells per row, without an element around them.
				<Fragment key={label}>
					<dt className="text-muted-foreground">{label}</dt>
					<dd>{value}</dd>
				</Fragment>
			))}
		</dl>
	);
}
