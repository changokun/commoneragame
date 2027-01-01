interface OnlineDotProps {
	/** Does the player have the game open? */
	isOnline: boolean;
}

/**
 * OnlineDot: a filled dot for a player who is there, a hollow one for a player
 * who isn't. The shape says it, not only the colour, and screen readers get words.
 * It takes the colour of the text around it (currentColor).
 */
export function OnlineDot({ isOnline }: OnlineDotProps) {
	return (
		<>
			<span aria-hidden="true" className={`size-2 shrink-0 rounded-full border border-current ${isOnline ? "bg-current" : ""}`} />
			<span className="sr-only">{isOnline ? "Online:" : "Offline:"}</span>
		</>
	);
}
