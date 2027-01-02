import { ArrowLeft } from "lucide-react";
import { Button } from "../ui/button";
import { FollowSwitch, type FollowSwitchProps } from "./FollowSwitch";
import { outText, type Seat } from "../../game/race";

interface SeatBarProps {
	/** Whose cards are on the screen */
	seat: Seat;
	isMine: boolean;
	/** While following: a sentence about what the current player looks at, instead of whose timeline this is */
	looking?: string;
	/** Go to this player's own timeline; left out when they're there, or have none */
	onBack?: () => void;
	/** On a shared device "mine" says nothing, so this is whose turn it is */
	backTo?: string;
	/** On your own turn: the guide level's class (guide-0 to guide-5). The way back is then the thing to press, so it's blue like the draw button */
	guideClass?: string;
	/** While waiting: does this screen show what the current player sees? Left out on your own turn */
	follow?: FollowSwitchProps;
}

/**
 * SeatBar: says whose timeline is on the screen in a competitive game, above
 * it, so nobody takes another player's for their own. It also leads back, and has
 * the "Follow their moves" switch while you wait.
 */
export function SeatBar({ seat, isMine, looking, onBack, backTo, guideClass, follow }: SeatBarProps) {
	const out = outText(seat);

	return (
		<div className="flex flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border bg-background px-4 py-2 text-sm">
			{/* On a phone with the switch, a row of its own (basis-full), also for the
			    short text, so the timeline doesn't jump when the text changes. */}
			<h3 className={`min-w-0 text-sm font-semibold ${follow ? "basis-full sm:basis-auto" : ""}`}>
				{looking ?? `${isMine ? "Your" : `${seat.name}’s`} timeline`}
			</h3>
			{/* Their hearts are in the tab; the words say more than a struck-through name */}
			{out && !isMine && <span className="whitespace-nowrap text-xs text-muted-foreground">{out}</span>}
			{follow && <FollowSwitch {...follow} />}
			{onBack && (
				<Button
					variant={guideClass ? "default" : "outline"} size="sm"
					className={`ml-auto h-7 text-xs ${guideClass ? `back-to-mine ${guideClass}` : ""}`}
					onClick={onBack}
				>
					{/* Not on the blue one: the guide's arrow points at it from the other side */}
					{!guideClass && <ArrowLeft aria-hidden="true" className="size-3.5" />}
					Back to {backTo ? `${backTo}’s` : "mine"}
				</Button>
			)}
		</div>
	);
}
