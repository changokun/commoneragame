import { forwardRef } from "react";
import { Heart, Skull } from "lucide-react";
import type { MistakeMode } from "../types";

/**
 * Props for {@link HealthBar}.
 */
interface HealthBarProps {
	/** Lives the game started with (settings.strikeLimit) */
	limit: number;
	/** Lives lost so far, from countMistakes() in src/app/game/gameEnd.ts */
	lost: number;
	/** Decides what a lost life looks like: a skull (gone for good) or a ghost heart (can come back) */
	mode: MistakeMode;
}

/** How many hearts are left; never below zero. */
export const heartsLeft = (limit: number, lost: number): number => Math.max(0, limit - lost);

interface HeartsProps extends HealthBarProps {
	/** Smaller, for the tabs with the players */
	isSmall?: boolean;
	/** On the dark tab of whose turn it is, the usual red and grey are hard to see */
	isOnDark?: boolean;
}

/**
 * Only the pictures of {@link HealthBar}: one heart or skull for every life. They
 * say nothing to screen readers, so what's around them has to.
 */
export function Hearts({ limit, lost, mode, isSmall = false, isOnDark = false }: HeartsProps) {
	const left = heartsLeft(limit, lost);
	const size = isSmall ? "size-3" : "size-4";
	return (
		<span aria-hidden="true" className="flex items-center gap-0.5">
			{Array.from({ length: limit }, (_, index) => {
				const alive = index < left;
				const LostIcon = mode === "permanent" ? Skull : Heart;
				return (
					<span key={index} className={`relative inline-block ${size}`} data-alive={alive}>
						{/* The full heart: lives left */}
						<Heart
							aria-hidden="true"
							className={`absolute inset-0 ${size} ${isOnDark ? "text-red-400" : "text-miss-text"} fill-current transition-all duration-500 motion-reduce:transition-none ${alive ? "opacity-100 scale-100" : "opacity-0 scale-50"}`}
						/>
						{/* The lost life: skull (permanent) or hollow ghost heart (fixable) */}
						<LostIcon
							aria-hidden="true"
							className={`absolute inset-0 ${size} ${isOnDark ? "text-primary-foreground" : "text-muted-foreground"} transition-all duration-500 motion-reduce:transition-none ${alive ? "opacity-0 scale-150" : `${isOnDark ? "opacity-70" : "opacity-50"} scale-100`}`}
						/>
					</span>
				);
			})}
		</span>
	);
}

/**
 * The player's lives, shown as a row of hearts in the play header.
 *
 * Full hearts are lives left. Lives are lost from the right. A lost life is
 * drawn differently per mode, so the rules are visible without any text:
 * - permanent: a faint skull, because that life is gone for good;
 * - fixable: a faint, hollow "ghost" heart, because placing the missed card
 *   correctly brings it back.
 *
 * Each slot stacks both pictures and cross-fades between them (opacity and
 * scale), so losing or regaining a life is a small animated moment. Players
 * who ask for reduced motion get the swap without the animation.
 *
 * forwardRef: lets PlayPage anchor the first-mistake guide balloon to this
 * element (Radix Popover needs a DOM node to point at).
 */
export const HealthBar = forwardRef<HTMLDivElement, HealthBarProps>(function HealthBar({ limit, lost, mode }, ref) {
	const left = heartsLeft(limit, lost);
	// "hearts", not "lives": the same word the announcements and guide use.
	const summary = `${left} of ${limit} ${limit === 1 ? "heart" : "hearts"} left.`;
	const rule = mode === "permanent"
		? "Mistakes are permanent."
		: "Place a missed card correctly to win its hearts back.";

	return (
		// role="img" + aria-label: screen readers get one sentence instead of
		// a list of icons. The icons themselves are aria-hidden.
		<div
			ref={ref}
			role="img"
			aria-label={`${summary} ${rule}`}
			title={`${summary} ${rule}`}
			className="flex items-center gap-0.5"
			data-testid="health-bar"
		>
			<Hearts limit={limit} lost={lost} mode={mode} />
		</div>
	);
});
