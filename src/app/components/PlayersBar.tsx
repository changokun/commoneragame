import { useState } from "react";
import { MessageCircle, MessageCircleOff, SkipForward, UserX } from "lucide-react";
import { Button } from "./ui/button";
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
	AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "./ui/alert-dialog";
import { PlayerTabs, TAB_STRIP } from "./play/PlayerTabs";
import { isRace } from "../game/race";
import { currentPlayerName, isHost } from "../game/turns";
import { MultiplayerError, removePlayer, skipPlayer } from "../services/multiplayer";
import type { GameState } from "../types";

interface PlayersBarProps {
	game: GameState;
	/** The player on this device (who may only be watching) */
	playerId: string | undefined;
	/** Ids of the players who have the game open; null while we don't know */
	online: string[] | null;
	/** Called with the new game after skipping or removing somebody */
	onChanged: (game: GameState) => void;
	/** Are the other players' emoji hidden on this device? */
	isEmojiMuted: boolean;
	onEmojiMutedChange: (isMuted: boolean) => void;
	/** Competitive games: whose cards are on the screen, and how to change that (see PlayerTabs) */
	shownSeat?: number;
	onShowSeat?: (seat: number) => void;
	/** ... and the explanation of a first lost heart, in this player's tab */
	mistakeGuide?: string | null;
	onDismissMistakeGuide?: () => void;
}

/**
 * PlayersBar: who's in a game on several devices, whose turn it is, and who is
 * there. When the current player has gone away, it offers to pass over them: to
 * the host always, and to the others once that player is offline.
 */
export function PlayersBar({ game, playerId, online, onChanged, isEmojiMuted, onEmojiMutedChange, shownSeat, onShowSeat, mistakeGuide, onDismissMistakeGuide }: PlayersBarProps) {
	const [isBusy, setIsBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isRemoving, setIsRemoving] = useState(false); // the "are you sure?" dialog

	const seats = game.seats ?? [];
	const current = seats[game.state.currentTurn];
	const name = currentPlayerName(game);
	const isPlaying = game.state.state === "underway";
	const isOnline = (id: string | null) => online === null || (id !== null && online.includes(id));
	const isMine = current?.player === playerId;
	const amHost = isHost(game, playerId);
	const amPlayer = seats.some((seat) => seat.player === playerId);
	const canSkip = isPlaying && !isMine && amPlayer && current?.player && (amHost || !isOnline(current.player));
	const canRemove = canSkip && amHost && !isOnline(current.player);

	/** Run one of the two actions, and show what went wrong, if anything. */
	const run = async (action: typeof skipPlayer) => {
		setIsBusy(true);
		setError(null);
		try {
			onChanged(await action(game._id, current!.player!));
		} catch (err) {
			// TURN_PASSED: they played after all, or somebody else was faster.
			if (!(err instanceof MultiplayerError && err.code === "TURN_PASSED")) setError((err as Error).message);
		} finally {
			setIsBusy(false);
		}
	};

	return (
		<section aria-label="Players" className={isRace(game) ? TAB_STRIP : "h-[41px] flex-shrink-0 flex items-center gap-3 overflow-x-auto border-b border-border px-4 text-xs"}>
			<PlayerTabs game={game} playerId={playerId} online={online} shownSeat={shownSeat} onShowSeat={onShowSeat} mistakeGuide={mistakeGuide} onDismissMistakeGuide={onDismissMistakeGuide} />
			{canSkip && (
				<div className="flex items-center gap-1.5">
					<Button variant="outline" size="sm" className="h-7 text-xs" disabled={isBusy} onClick={() => run(skipPlayer)}>
						<SkipForward aria-hidden="true" className="size-3.5" />
						Skip {name}
					</Button>
					{canRemove && seats.length > 1 && (
						<Button variant="outline" size="sm" className="h-7 text-xs" disabled={isBusy} onClick={() => setIsRemoving(true)}>
							<UserX aria-hidden="true" className="size-3.5" />
							Remove {name}
						</Button>
					)}
				</div>
			)}
			{error && <p role="alert" className="text-destructive whitespace-nowrap">{error}</p>}
			{/* A setting of this device. aria-pressed: screen readers say whether it's
			    on, so its name stays the same. sticky: it stays at the right edge when
			    a long list of players scrolls underneath. */}
			{isPlaying && amPlayer && (
				<Button
					variant="ghost" size="sm" aria-label="Mute emoji chatter" title="Mute emoji chatter" aria-pressed={isEmojiMuted}
					className={`sticky right-0 ml-auto text-xs text-muted-foreground ${isRace(game) ? "h-[40px] self-start rounded-none bg-muted" : "h-7 bg-background"}`}
					onClick={() => onEmojiMutedChange(!isEmojiMuted)}
				>
					{isEmojiMuted ? <MessageCircleOff aria-hidden="true" className="size-3.5" /> : <MessageCircle aria-hidden="true" className="size-3.5" />}
					{/* Only the icon on a phone: the tabs need the room */}
					<span className="hidden sm:inline">{isEmojiMuted ? "Emoji muted" : "Mute emoji chatter"}</span>
				</Button>
			)}

			<AlertDialog open={isRemoving} onOpenChange={setIsRemoving}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Remove {name} from the game?</AlertDialogTitle>
						<AlertDialogDescription>
							{isRace(game)
								? "They stop playing, and their timeline stays for the others to see."
								: "They can’t join this game again, only watch it."}{" "}
							If they may come back, skip their turn instead.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction onClick={() => run(removePlayer)}>Remove</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}
