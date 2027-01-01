import { REACTIONS } from "../game/reactions";

interface ReactionBarProps {
	/** Who gets them: the player whose turn it is */
	to: string;
	/** Without a live connection nothing can be sent */
	disabled: boolean;
	onReact: (id: string) => void;
}

/**
 * ReactionBar: emoji for a waiting player to send to the player whose turn it
 * is. Every click sends one, as fast as you like.
 */
export function ReactionBar({ to, disabled, onReact }: ReactionBarProps) {
	return (
		// role="group" with a name: screen readers say what the buttons are for.
		<div role="group" aria-label={`Send ${to} an emoji`} className="flex rounded-full border border-border bg-background p-1">
			{REACTIONS.map(({ id, emoji, label }) => (
				<button
					key={id}
					type="button"
					title={label}
					aria-label={label}
					disabled={disabled}
					onClick={() => onReact(id)}
					// active: it gives way under your finger, so you feel each click count.
					// touch-manipulation: no zooming in on fast taps.
					className="size-11 cursor-pointer touch-manipulation select-none rounded-full text-2xl leading-none transition-transform hover:bg-accent active:scale-75 disabled:cursor-default disabled:opacity-40"
				>
					{emoji}
				</button>
			))}
		</div>
	);
}
