import { useState } from "react";
import { Flag } from "lucide-react";
import { AccountLink } from "../AccountLink";
import type { PlayAgainButton } from "../GameEndScreen";
import { HealthBar } from "../HealthBar";
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
	AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "../ui/popover";
import { countMistakes, mistakeModeOf } from "../../game/gameEnd";
import { isMultiDevice } from "../../game/turns";
import type { Event, GameState } from "../../types";

interface PlayHeaderProps {
	game: GameState;
	/** The card in hand, whose strikes count as lost hearts */
	drawnCard: Event | null;
	/** Whose turn it is, in words */
	statusText: string;
	/** Should that stand out? */
	isStatusStrong: boolean;
	isSpectator: boolean;
	isGameOver: boolean;
	/** Set while the results are hidden after a game: shows them again */
	onShowResults?: () => void;
	/** The button for another game with the same players, if this player may */
	again?: PlayAgainButton;
	/** The one-time explanation of a lost heart; null = hidden */
	mistakeGuide: string | null;
	onDismissMistakeGuide: () => void;
	/** Are all the cards' descriptions open? null = some are */
	allExpanded: boolean | null;
	onToggleAll: () => void;
	/** May this player give up? (Disabled, not hidden, for spectators.) */
	maySurrender: boolean;
	/** Competitive games: giving up takes out only this player */
	isOnlyMe?: boolean;
	/** ... and on a shared device, this is who gives up */
	quitter?: string;
	/** Called once they have confirmed it */
	onSurrender: () => void;
}

/**
 * PlayHeader: the play page's compact header, with the turn, the score, the
 * hearts and the buttons. Two rows on mobile, a single row on desktop.
 *
 * It only shows what it's given. PlayPage owns the game; the one thing kept
 * here is whether the "are you sure?" dialog is open, which nobody else needs.
 */
export function PlayHeader({
	game, drawnCard, statusText, isStatusStrong, isSpectator, isGameOver, onShowResults, again,
	mistakeGuide, onDismissMistakeGuide, allExpanded, onToggleAll, maySurrender, isOnlyMe = false, quitter, onSurrender,
}: PlayHeaderProps) {
	const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);
	const isMulti = isMultiDevice(game);

	return (
		<header className="flex-shrink-0 flex flex-col lg:flex-row lg:items-center lg:gap-3 px-4 py-2 border-b border-border">
			{/* Row 1: title + settings + account link. "lg:contents" makes this row's
			    box disappear on desktop, so its children sit directly in the header's
			    single row and lg:order-last can put the account link at the far right. */}
			<div className="flex items-center gap-3 lg:contents">
				<h1 className="text-lg font-bold text-muted-foreground whitespace-nowrap">
					Common Era
				</h1>
				<div className="flex items-center gap-1 empty:hidden">
					{onShowResults && (
						<Button variant="outline" size="sm" onClick={onShowResults}>
							Results
						</Button>
					)}
					{/* Looking at the timeline when another player starts the next game */}
					{onShowResults && again && game.nextGame && (
						<Button size="sm" disabled={again.isBusy} onClick={again.onClick}>{again.label}</Button>
					)}
				</div>
				{/* Signing in mid-game keeps the game (the account claims it) and comes back here. */}
				<AccountLink returnTo={`/play/${game._id}`} className="ml-auto lg:order-last" />
			</div>

			{/* Row 2 (mobile) / inline (desktop): status pill + spectator + stats */}
			<div className="flex items-center gap-3 flex-wrap">
				<span className={`text-sm bg-muted px-3 py-1 rounded-full whitespace-nowrap ${isStatusStrong ? "font-semibold" : "text-muted-foreground"}`}>
					{statusText}
				</span>
				{isSpectator && (
					<span className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded whitespace-nowrap">
						Spectating
					</span>
				)}

				<div className="flex items-center gap-3 text-xs text-muted-foreground">
					<span title="Timeline length">Score: {game.state.timelineCollaborative.length - 2}</span>
					{/* <span title="Remaining events">Remaining Events: {game.remainingEventCount ?? 0}</span> */}
					{/* Popover: the first-mistake guide balloon, anchored to the hearts.
					    onOpenAutoFocus is prevented so it doesn't pull keyboard focus away. */}
					<Popover open={!!mistakeGuide} onOpenChange={(open) => { if (!open) onDismissMistakeGuide(); }}>
						<PopoverAnchor asChild>
							<HealthBar
								limit={game.settings.strikeLimit}
								lost={countMistakes(game, drawnCard)}
								mode={mistakeModeOf(game)}
							/>
						</PopoverAnchor>
						<PopoverContent
							side="bottom"
							align="start"
							onOpenAutoFocus={(e) => e.preventDefault()}
							className="mistake-guide bg-guide text-guide-foreground border-0 text-sm"
						>
							<p>{mistakeGuide}</p>
							<Button size="sm" variant="outline" className="mt-3 bg-background text-foreground" onClick={onDismissMistakeGuide}>
								Got it
							</Button>
						</PopoverContent>
					</Popover>
					<Button variant="secondary" className="hover:bg-accent/50 cursor-pointer" onClick={onToggleAll}>{allExpanded ? 'Collapse All' : 'Expand All'}</Button>

					{/* On several devices, only the host can give up for everybody. */}
					{maySurrender && (
						<Button 
							variant="secondary" 
							onClick={() => setShowSurrenderConfirm(true)}
							disabled={isSpectator || isGameOver}
							className="gap-1 hover:bg-destructive/90 cursor-pointer"
						>
							<Flag className="h-3 w-3" />
							Surrender
						</Button>
					)}

					{/* Surrender Confirmation Dialog */}
					<AlertDialog open={showSurrenderConfirm} onOpenChange={setShowSurrenderConfirm}>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>{quitter ? `${quitter}, are` : "Are"} you sure you want to surrender?</AlertDialogTitle>
								<AlertDialogDescription>
									{isOnlyMe
										? "You stop playing, and the others play on. You can keep watching."
										: `This will immediately end the game in defeat${isMulti ? " for everybody" : ""}.`} You cannot undo this action.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<AlertDialogAction onClick={onSurrender}>
									Surrender
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			</div>
		</header>
	);
}
