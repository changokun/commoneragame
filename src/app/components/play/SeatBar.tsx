import { ArrowLeft, Heart } from "lucide-react";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import { outText, type Seat, type SeatView } from "../../game/race";

interface SeatBarProps {
	/** Whose cards are on the screen */
	seat: Seat;
	isMine: boolean;
	pane: SeatView["pane"];
	onPaneChange: (pane: SeatView["pane"]) => void;
	/** Hearts the game started with */
	heartLimit: number;
	/** Go to this player's own timeline; left out when they're there, or have none */
	onBack?: () => void;
	/** On a shared device "mine" says nothing, so this is whose turn it is */
	backTo?: string;
	/** While waiting: does this screen show what the current player sees? Left out on your own turn */
	follow?: { isOn: boolean; onChange: (isOn: boolean) => void };
}

/**
 * SeatBar: says whose timeline is on the screen in a competitive game, above
 * it, so nobody takes another player's for their own. It also switches between
 * that player's timeline and missed cards, leads back, and has the "Follow their
 * moves" switch while you wait.
 */
export function SeatBar({ seat, isMine, pane, onPaneChange, heartLimit, onBack, backTo, follow }: SeatBarProps) {
	const missedCount = seat.missed?.length ?? 0;
	const heartsLeft = Math.max(0, heartLimit - (seat.heartsLost ?? 0));
	const out = outText(seat);
	// Inside a <label>, so that a click on the words works too.
	const followSwitch = follow && (
		<label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium">
			<Switch checked={follow.isOn} onCheckedChange={follow.onChange} />
			Follow their moves
		</label>
	);

	return (
		// flex-wrap: on a phone the switches go to a second row
		<div className="flex flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-background px-4 py-2 text-sm">
			<h3 className="min-w-0 truncate text-sm font-semibold">{isMine ? "Your" : `${seat.name}’s`} {pane === "missed" ? "missed cards" : "timeline"}</h3>
			{!isMine && (
				<span className="flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
					{out ?? (
						<>
							<Heart aria-hidden="true" className="size-3.5 fill-current text-miss-text" />
							<span aria-label={`${heartsLeft} of ${heartLimit} hearts left`}>{heartsLeft}</span>
						</>
					)}
				</span>
			)}
			{!isMine && (
				<div className="order-last flex w-full items-center gap-3 sm:order-none sm:w-auto">
					{/* aria-pressed: screen readers say which of the two is on */}
					<div role="group" aria-label={`What to see of ${seat.name}`} className="flex flex-1 rounded-md bg-muted p-0.5">
						{(["timeline", "missed"] as const).map((option) => (
							<button
								key={option}
								type="button"
								aria-pressed={pane === option}
								onClick={() => onPaneChange(option)}
								className={`flex-1 cursor-pointer whitespace-nowrap rounded px-2 py-1 sm:px-3 text-xs font-medium ${pane === option ? "bg-background" : "text-muted-foreground"}`}
							>
								{option === "timeline" ? "Timeline" : `Missed cards (${missedCount})`}
							</button>
						))}
					</div>
					{followSwitch}
				</div>
			)}
			<div className="ml-auto flex items-center gap-2">
				{isMine && followSwitch}
				{onBack && (
					<Button variant="outline" size="sm" className="h-7 text-xs" onClick={onBack}>
						<ArrowLeft aria-hidden="true" className="size-3.5" />
						Back to {backTo ? `${backTo}’s` : "mine"}
					</Button>
				)}
			</div>
		</div>
	);
}
