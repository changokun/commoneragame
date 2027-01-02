import { useState } from "react";
import { Link } from "react-router";
import { Flag, Loader2, PlusCircle, RotateCcw, SlidersHorizontal } from "lucide-react";
import { AccountLink } from "../AccountLink";
import type { PlayAgainButton } from "../GameEndScreen";
import { GameSettingsList } from "../GameSettingsList";
import { HealthBar } from "../HealthBar";
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
	AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { MistakeGuide } from "./MistakeGuide";
import { countMistakes, mistakeModeOf } from "../../game/gameEnd";
import { isRace } from "../../game/race";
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
	/** Set while the results are hidden after a game: shows them again. The buttons for the next game are here then too */
	onShowResults?: () => void;
	/** The button for another game with the same players, if this player may */
	again?: PlayAgainButton;
	/** The one-time explanation of a lost heart (see MistakeGuide); null = hidden */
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
 * PlayHeader: the play page's compact header, with the turn, the buttons,
 * and the timeline's length and the hearts unless those are in the players' tabs. Two rows on mobile, a single row on desktop.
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
				</div>
				{/* Only the icon on a phone. lg:order-1: after the other buttons, which
				    are in the next row's box. */}
				<Dialog>
					<DialogTrigger asChild>
						<Button variant="ghost" size="sm" aria-label="Review Game Settings" title="Review Game Settings" className="ml-auto text-muted-foreground lg:order-1 lg:ml-0">
							<SlidersHorizontal aria-hidden="true" />
							<span className="hidden sm:inline">Review Game Settings</span>
						</Button>
					</DialogTrigger>
					{/* aria-describedby undefined: the list is the content, so there's no
					    separate description for Radix to ask for. */}
					<DialogContent aria-describedby={undefined} className="z-[1000] max-h-[calc(100%-2rem)] overflow-y-auto">
						<DialogHeader>
							<DialogTitle>Game settings</DialogTitle>
						</DialogHeader>
						<GameSettingsList game={game} />
					</DialogContent>
				</Dialog>
				{/* Signing in mid-game keeps the game (the account claims it) and comes back here. */}
				<AccountLink returnTo={`/play/${game._id}`} className="lg:ml-auto lg:order-last" />
			</div>

			{/* Row 2 (mobile) / inline (desktop): status pill + spectator + stats */}
			<div className="flex items-center gap-x-3 gap-y-2 flex-wrap">
				<span className={`text-sm bg-muted px-3 py-1 rounded-full whitespace-nowrap ${isStatusStrong ? "font-semibold" : "text-muted-foreground"}`}>
					{statusText}
				</span>
				{isSpectator && (
					<span className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded whitespace-nowrap">
						Spectating
					</span>
				)}

				{/* contents: after a game this box disappears too, so that on a phone its
				    buttons fill the rows better. The ones for the next game stay together. */}
				<div className={`${onShowResults ? "contents" : "flex items-center gap-3"} text-xs text-muted-foreground`}>
					{/* In a competitive game everybody's are in the tabs */}
					{!isRace(game) && (
						<>
							<span>Timeline: {game.state.timelineCollaborative.length} of {game.settings.targetScore} events</span>
							<MistakeGuide text={mistakeGuide} onDismiss={onDismissMistakeGuide}>
								<HealthBar
									limit={game.settings.strikeLimit}
									lost={countMistakes(game, drawnCard)}
									mode={mistakeModeOf(game)}
								/>
							</MistakeGuide>
						</>
					)}
					<Button variant="secondary" className="hover:bg-accent/50 cursor-pointer" onClick={onToggleAll}>{allExpanded ? 'Collapse All' : 'Expand All'}</Button>

					{/* After the game: what the results screen offers, for who closed it to
					    look at the cards. Shorter words, because there's less room; the
					    title and screen readers have the results screen's. */}
					{onShowResults && (
						<div className="flex flex-wrap items-center gap-3">
							{again && (
								<Button disabled={again.isBusy} aria-label={again.label} title={again.label} onClick={again.onClick}>
									{again.isBusy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />}
									{again.shortLabel}
								</Button>
							)}
							<Button asChild variant={again ? "outline" : "default"}>
								<Link to="/new-game" className={again ? "text-foreground" : ""}><PlusCircle aria-hidden="true" />New game</Link>
							</Button>
							{again?.error && <p role="alert" className="text-destructive">{again.error}</p>}
						</div>
					)}

					{/* On several devices, only the host can give up for everybody. */}
					{maySurrender && !isGameOver && (
						<Button 
							variant="secondary" 
							onClick={() => setShowSurrenderConfirm(true)}
							disabled={isSpectator}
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
