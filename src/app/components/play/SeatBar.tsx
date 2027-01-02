import { ArrowLeft, Heart } from "lucide-react";
import { Button } from "../ui/button";
import { FollowSwitch, type FollowSwitchProps } from "./FollowSwitch";
import { outText, type Seat } from "../../game/race";

interface SeatBarProps {
	/** Whose cards are on the screen */
	seat: Seat;
	isMine: boolean;
	/** Hearts the game started with */
	heartLimit: number;
	/** Go to this player's own timeline; left out when they're there, or have none */
	onBack?: () => void;
	/** On a shared device "mine" says nothing, so this is whose turn it is */
	backTo?: string;
	/** While waiting: does this screen show what the current player sees? Left out on your own turn */
	follow?: FollowSwitchProps;
}

/**
 * SeatBar: says whose timeline is on the screen in a competitive game, above
 * it, so nobody takes another player's for their own. It also leads back, and has
 * the "Follow their moves" switch while you wait.
 */
export function SeatBar({ seat, isMine, heartLimit, onBack, backTo, follow }: SeatBarProps) {
	const heartsLeft = Math.max(0, heartLimit - (seat.heartsLost ?? 0));
	const out = outText(seat);
	const backText = `Back to ${backTo ? `${backTo}’s` : "mine"}`;

	return (
		<div className="flex flex-shrink-0 items-center gap-3 border-b border-border bg-background px-4 py-2 text-sm">
			<h3 className="min-w-0 truncate text-sm font-semibold">{isMine ? "Your" : `${seat.name}’s`} timeline</h3>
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
			{follow && <FollowSwitch {...follow} />}
			{onBack && (
				// aria-label: on a phone, next to the switch, only the arrow fits
				<Button variant="outline" size="sm" className="ml-auto h-7 text-xs" onClick={onBack} aria-label={backText}>
					<ArrowLeft aria-hidden="true" className="size-3.5" />
					<span className={follow && "hidden sm:inline"}>{backText}</span>
				</Button>
			)}
		</div>
	);
}
