import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { describeMaxRacers } from "../game/race";
import type { GameState } from "../types";

type GameMode = GameState["gameMode"];

interface GameModeChoiceProps {
	mode: GameMode;
	onModeChange: (mode: GameMode) => void;
	/** How many can play a competitive game with the settings so far; undefined = not known yet */
	maxPlayers?: number;
}

/** What each mode means, in the order they're offered. */
const MODES: { mode: GameMode; title: string; text: string }[] = [
	{ mode: "collaborative", title: "Together", text: "You build one timeline, and share the hearts." },
	{ mode: "competitive", title: "Against each other", text: "Everybody builds their own timeline, with their own hearts. Each card you place is a point, you can steal the cards others missed, and the most points win." },
];

/**
 * GameModeChoice: do friends on several devices play together or against each
 * other? A controlled component: the page owns the choice.
 */
export function GameModeChoice({ mode, onModeChange, maxPlayers }: GameModeChoiceProps) {
	return (
		<div className="space-y-3">
			<Label id="game-mode-label">How do you play?</Label>
			<RadioGroup aria-labelledby="game-mode-label" value={mode} onValueChange={(value) => onModeChange(value as GameMode)} className="gap-3">
				{MODES.map((option) => (
					// border-muted-foreground: the theme's --input border is transparent,
					// which would make an unchecked radio invisible.
					<div key={option.mode} className="flex items-start gap-2">
						<RadioGroupItem value={option.mode} id={`mode-${option.mode}`} className="mt-0.5 border-muted-foreground" />
						<Label htmlFor={`mode-${option.mode}`} className="block font-normal">
							<span className="font-medium">{option.title}</span>
							<span className="block text-sm leading-normal text-muted-foreground">{option.text}</span>
						</Label>
					</div>
				))}
			</RadioGroup>
			{/* aria-live: screen readers hear it when other settings change it. The
			    element must be there before its text is. */}
			<p aria-live="polite" className="text-sm empty:hidden">
				{mode === "competitive" && maxPlayers !== undefined && describeMaxRacers(maxPlayers)}
			</p>
		</div>
	);
}
