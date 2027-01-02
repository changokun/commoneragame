import { Link } from "react-router";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "./ui/button";
import { Loader2, PlusCircle, RotateCcw, ScrollText } from "lucide-react";
import { PlayerStats } from "./PlayerStats";
import { SaveResult, type SaveResultState } from "./SaveResult";
import type { Player, SeatStats } from "../types";

/** The "Play again" button, as the page wants it. */
export interface PlayAgainButton {
	label: string;
	onClick: () => void;
	isBusy: boolean;
	/** Why it didn't work, if it didn't */
	error: string | null;
}

interface GameEndScreenProps {
  isVictory: boolean;
  gameMode: "collaborative" | "competitive";
  players: Player[];
	/** Games for several players: everybody who played, in turn order */
	seatNames?: string[];
	/** ... and what each of them did, once the API has worked it out */
	seatStats?: SeatStats[];
	/** ... and the button for another game with the same players, if this player may */
	again?: PlayAgainButton;
	/** Guests only: the offer to save this result, or how saving it went */
	save?: { state: SaveResultState; name: string; returnTo: string };
	gameEndDescription: string;
  timelineLenth: number;
  incorrectCount: number;
  remainingEvents: number;
  onViewTimeline: () => void;
}

/**
 * Full-screen results overlay shown when a game ends.
 *
 * Built on the Radix Dialog primitive (the same one behind ui/dialog.tsx), but
 * without that component's styling, because this screen draws its own
 * full-bleed background. Radix supplies the accessibility for free:
 * role="dialog" with its title and description, focus moved into the dialog and kept there,
 * and Escape to close (aria-modal, set below, hides the page behind from screen readers).
 * Closing (Escape) does the same as "View Timeline".
 */
export function GameEndScreen({
  isVictory,
  gameMode,
  players,
	seatNames = [],
	seatStats,
	again,
	save,
	gameEndDescription,
  timelineLenth,
  incorrectCount,
  remainingEvents,
  onViewTimeline,
}: GameEndScreenProps) {
  const sortedPlayers = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const winner = sortedPlayers[0];

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onViewTimeline(); }}>
    <DialogPrimitive.Portal>
    <DialogPrimitive.Content
      className={`game-end-screen ${isVictory ? "game-end-screen--victory" : "game-end-screen--defeat"}`}
      // The description below is the summary sentence; Radix links it with aria-describedby.
      // aria-modal: Radix traps focus, but in this version it doesn't mark the
      // page behind as hidden, so tell screen readers to ignore it ourselves.
      aria-modal="true"
    >
      {/* Backdrop, purely decorative (aria-hidden): a spinning gold burst for a
          win; for a defeat, drifting clouds and rain over the overcast sky that
          .game-end-screen--defeat paints. All of it is CSS (index.css). */}
      {isVictory ? (
        <div className="game-end-burst game-end-burst--victory" aria-hidden="true" />
      ) : (
        <>
          <div className="game-end-clouds" aria-hidden="true" />
          <div className="game-end-rain" aria-hidden="true" />
        </>
      )}

      {/* Content. On a defeat it "droops" in (game-end-content--defeat). */}
      <div className={`relative z-10 max-h-full overflow-y-auto py-6 flex flex-col items-center text-center px-6 max-w-md w-full gap-5 sm:gap-8 ${isVictory ? "" : "game-end-content--defeat"}`}>

        {/* Headline */}
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-widest opacity-60">
            {isVictory ? "Common Era" : "Common Era"}
          </p>
          {/* DialogPrimitive.Title / Description: the dialog's accessible name and
              description, read out when it opens. asChild keeps our own elements. */}
          <DialogPrimitive.Title asChild>
            <h2 className={`text-6xl font-bold tracking-tight ${isVictory ? "text-amber-700 dark:text-amber-400" : "text-red-800 dark:text-red-400"}`}>
              {isVictory ? "Victory" : "Defeated"}
            </h2>
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-muted-foreground text-base">
            {gameEndDescription
						? `${gameEndDescription}`
						:isVictory
              ? gameMode === "collaborative"
                ? "The team placed every event in its proper place."
                : `${winner?.username} takes the win.`
              : "The timeline could not be completed."}
          </DialogPrimitive.Description>
          {/* Intl.ListFormat is built into browsers: "Ada, Sam, and Jo" */}
          {seatNames.length > 0 && !seatStats && (/* the table below has the names too */
            <p className="text-sm">Played by {new Intl.ListFormat("en").format(seatNames)}</p>
          )}
        </div>

        {/* Stats */}
        <div className="w-full rounded-xl border border-border bg-background/70 backdrop-blur-sm divide-y divide-border">
          <div className="flex justify-between items-center px-5 py-3">
            <span className="text-sm text-muted-foreground">Events placed</span>
            <span className="font-semibold tabular-nums">{timelineLenth}</span>
          </div>
          <div className="flex justify-between items-center px-5 py-3">
            <span className="text-sm text-muted-foreground">Incorrect guesses</span>
            <span className="font-semibold tabular-nums">{incorrectCount}</span>
          </div>
          <div className="flex justify-between items-center px-5 py-3">
            <span className="text-sm text-muted-foreground">Events remaining</span>
            <span className="font-semibold tabular-nums">{remainingEvents}</span>
          </div>
        </div>

        {seatStats && <PlayerStats names={seatNames} stats={seatStats} />}

        {save && <SaveResult {...save} />}

        {/* Competitive scoreboard */}
        {gameMode === "competitive" && players.length > 1 && (
          <div className="w-full rounded-xl border border-border bg-background/70 backdrop-blur-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-border">
              <h3 className="text-sm font-semibold">Final Scores</h3>
            </div>
            {sortedPlayers.map((player, index) => (
              <div
                key={player._id || index}
                className={`flex justify-between items-center px-5 py-3 ${index < sortedPlayers.length - 1 ? "border-b border-border" : ""} ${index === 0 ? "bg-amber-50 dark:bg-amber-950/30" : ""}`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground w-4">{index + 1}</span>
                  <span className={`font-medium ${index === 0 ? "text-amber-700 dark:text-amber-400" : ""}`}>
                    {player.username}
                  </span>
                </div>
                <span className="font-semibold tabular-nums">{player.score ?? 0}</span>
              </div>
            ))}
          </div>
        )}

        {/* CTAs */}
        <div className="w-full flex flex-col gap-3">
          {again && (
            <>
              <Button size="lg" className="w-full gap-2" disabled={again.isBusy} onClick={again.onClick}>
                {again.isBusy ? <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> : <RotateCcw aria-hidden="true" className="h-5 w-5" />}
                {again.label}
              </Button>
              {again.error && <p role="alert" className="text-sm text-destructive">{again.error}</p>}
            </>
          )}
          <Button variant="outline" size="lg" className="w-full gap-2" onClick={onViewTimeline}>
            <ScrollText className="h-5 w-5" />
            View Timeline
          </Button>
          {/* One Ink button at a time: the other one is for a different game. */}
          <Button asChild size="lg" variant={again ? "outline" : "default"} className="w-full gap-2">
            <Link to="/new-game">
              <PlusCircle className="h-5 w-5" />
              {again ? "New game with other players" : "New Game"}
            </Link>
          </Button>
        </div>
      </div>
    </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
