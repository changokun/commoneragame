import { FloatingReactions } from "../FloatingReactions";
import { ReactionBar } from "../ReactionBar";
import type { GameState } from "../../types";

interface EmojiLayerProps {
	seats: NonNullable<GameState["seats"]>;
	/** Hide the emoji that other players send? */
	isMuted: boolean;
	/** From useLiveGame: hear about emoji that arrive */
	subscribe: React.ComponentProps<typeof FloatingReactions>["subscribe"];
	/** The player to send emoji to, while this one waits; undefined = no buttons */
	sendTo?: string;
	isConnected: boolean;
	onReact: React.ComponentProps<typeof ReactionBar>["onReact"];
}

/**
 * EmojiLayer: emoji over the timeline's bottom edge, on several devices. It
 * covers the timeline (all of its parent, minus the draw panel on desktop) and
 * lets clicks through, except on the buttons.
 */
export function EmojiLayer({ seats, isMuted, subscribe, sendTo, isConnected, onReact }: EmojiLayerProps) {
	return (
		<div className="absolute inset-0 lg:right-[400px] z-30 pointer-events-none">
			{!isMuted && (
				<FloatingReactions
					subscribe={subscribe}
					nameOf={(id) => seats.find((seat) => seat.player === id)?.name ?? "Somebody"}
				/>
			)}
			{sendTo && (
				<div className="absolute inset-x-0 bottom-3 flex justify-center *:pointer-events-auto">
					<ReactionBar to={sendTo} disabled={!isConnected} onReact={onReact} />
				</div>
			)}
		</div>
	);
}
