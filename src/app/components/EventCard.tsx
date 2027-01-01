import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
// Import feedback icons from lucide-react
// Heart = favorite, Flag = flag/report, MessageSquare = comment
import { Skull, X, ChevronDown, Heart, Flag, MessageSquare, Loader2 } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { Event, GameState } from "../types";
import { formatEventDateForDisplay } from "../utils";
import { useMyFeedback, recordFavorite, forgetFavorite, recordFlag, recordComment } from "../services/myFeedback";
import { sendFeedback, deleteFeedback } from "../services/feedbackApi";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

interface EventCardProps {
	variant: 'drawn' | 'timeline' | 'incorrect';
	event: Event;
	onClick?: () => void;
	/** Only a button with this text calls onClick, not the whole card: for a choice that can't be undone */
	clickLabel?: string;
	isNewlyPlaced?: boolean;
	badRangeTexts?: string[];
	strikeCount?: number;
	/**
	 * Global expanded state - when provided, overrides local state
	 * Used for "collapse/expand all" feature
	 */
	allExpanded?: boolean | null;
	/**
	 * Callback when expand state changes
	 * Used to sync with parent for global control
	 */
	onExpandChange?: (isExpanded: boolean, eventId: string) => void;
	/**
	 * Additional CSS classes for the root Card element
	 */
	className?: string;
	guideClass: 'guide-0';
	/**
	 * Complete game state - used to determine if game has ended
	 * When gameState.state.state === 'over', always show date regardless of variant
	 */
	gameState?: GameState;
	isGameOver: boolean;
	/** Games with several players: who has to place this card (drawn card only) */
	waitingFor?: string;
	/** ... and, on several devices, the gap they're looking at: "before 1920" */
	lookingAt?: string;
}

/**
 * EventCard - Unified component for displaying events in different contexts
 *
 * @param variant - Determines the display mode and styling:
 *   - 'drawn': Floating card with strike indicators and bad ranges (for active drawn card)
 *   - 'timeline': Standard timeline card showing the event date
 *   - 'incorrect': Incorrect stack card showing strike count and clickable to redraw
 * @param event - The event data to display
 * @param onClick - Optional click handler (used for incorrect cards to redraw)
 * @param isNewlyPlaced - Whether this card was just placed (adds glow effect)
 * @param badRangeTexts - Array of text showing known bad ranges (drawn card only)
 * @param waitingFor - Name of the player whose turn it is, shown as a badge (drawn card only)
 * @param lookingAt - The gap that player is looking at, shown in the badge instead of "Waiting for"
 * @param strikeCount - Number of strikes on this card (incorrect card only)
 */
export function EventCard({
	variant,
	event,
	onClick,
	clickLabel,
	isNewlyPlaced = false,
	badRangeTexts,
	strikeCount,
	allExpanded = null,
	onExpandChange,
	className,
	guideClass = 'guide-0',
	gameState,
	isGameOver,
	waitingFor,
	lookingAt
}: EventCardProps) {

	// Local expanded state for this card
	const [isExpanded, setIsExpanded] = useState<boolean | null>(true);
	// console.log(`at topof ${variant} comp allExpanded`, allExpanded, 'isExpanded', isExpanded)

	// Determine display state: use global if provided, else local
	const displayExpanded = isExpanded == null && allExpanded !== null ? allExpanded : isExpanded;

	// Sync local state when global changes
	useEffect(() => {
		if (allExpanded !== null) {
			setIsExpanded(allExpanded);
		}
	}, [allExpanded]);


	// ==========================================================================
	// FEEDBACK STATE - For favorite, flag, and comment actions
	// ==========================================================================
	// What this player has already given this event (hearted, flagged,
	// commented), remembered across visits by services/myFeedback.ts. The icons
	// are filled from this, so a heart stays filled every time the event comes up.
	// useMyFeedback re-renders this card when it changes, even if the change
	// happened in another card for the same event.
	const mine = useMyFeedback(event._id);

	// Per-action request state, only while talking to the API:
	// - 'idle': nothing in progress
	// - 'saving': API call in progress, show a spinner
	// - 'error': the last call failed (the notice says so)
	type FeedbackState = 'idle' | 'saving' | 'error';

	const [feedbackStates, setFeedbackStates] = useState<{
		favorite: FeedbackState;
		flag: FeedbackState;
		comment: FeedbackState;
	}>({
		favorite: 'idle',
		flag: 'idle',
		comment: 'idle',
	});

	// A short confirmation beside the icons ("Saved to your favourites"),
	// shown for a few seconds after an action. role="status" in the markup
	// makes screen readers announce it too.
	const [notice, setNotice] = useState<string | null>(null);

	// Track whether the comment input field is visible
	const [showCommentInput, setShowCommentInput] = useState(false);

	// Track the text the user types for a comment
	const [commentText, setCommentText] = useState('');

	// The timeout that hides the notice, kept in a ref so it can be replaced by
	// a newer notice and cleared if the card unmounts.
	const noticeTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	/** Show a notice for a few seconds. */
	const showNotice = useCallback((text: string) => {
		setNotice(text);
		if (noticeTimeout.current) clearTimeout(noticeTimeout.current);
		noticeTimeout.current = setTimeout(() => setNotice(null), 4000);
	}, []);

	// useEffect cleanup: clear the pending timeout when the card unmounts,
	// so it doesn't try to update a card that's gone.
	useEffect(() => {
		return () => {
			if (noticeTimeout.current) clearTimeout(noticeTimeout.current);
		};
	}, []);

	const handleToggleExpand = (e: React.MouseEvent) => {
		e.stopPropagation();
		// console.log('handleToggleExpand()', 'allExpanded', allExpanded, 'isExpanded', isExpanded)
		// When allExpanded is active, clicking a chevron should:
		// 1. Set this card's local state to the opposite of the global state
		// 2. Tell parent to clear the global override
		if (allExpanded !== null) {
			// console.log(`because allExpanded is ${allExpanded}, isExpanded will be ${!allExpanded}`)
			setIsExpanded(!allExpanded);
			onExpandChange?.(!allExpanded, event._id);
		} else {
			// Normal toggle - just flip local state
			setIsExpanded(prev => !prev);
			onExpandChange?.(!isExpanded, event._id);
		}
	};


	// ==========================================================================
	// FEEDBACK HANDLERS
	// ==========================================================================
	// Each one calls the API (services/feedbackApi.ts) and, once the server
	// has it, records it in the player's feedback (services/myFeedback.ts),
	// which fills the icon from then on.

	/**
	 * Heart button: hearts the event, or un-hearts it if this player already did.
	 */
	const handleFavoriteClick = useCallback(async (e: React.MouseEvent) => {
		e.stopPropagation(); // Prevent card click from firing
		setFeedbackStates(prev => ({ ...prev, favorite: 'saving' }));

		if (mine.favorite) {
			// Un-heart. Without a server id (an older API didn't return one) the
			// heart can only be forgotten here; it stays counted on the server.
			const { id, ownerKey } = mine.favorite;
			const result = id ? await deleteFeedback(event._id, id, ownerKey) : 'gone';
			if (result === 'failed') {
				setFeedbackStates(prev => ({ ...prev, favorite: 'error' }));
				showNotice("Couldn't remove the heart. Try again?");
				return;
			}
			forgetFavorite(event._id);
			setFeedbackStates(prev => ({ ...prev, favorite: 'idle' }));
			showNotice('Removed from your favourites');
			return;
		}

		const created = await sendFeedback(event._id, 'favorite');
		if (!created) {
			setFeedbackStates(prev => ({ ...prev, favorite: 'error' }));
			showNotice("Couldn't save the heart. Try again?");
			return;
		}
		recordFavorite(event._id, { ...created, at: new Date().toISOString() });
		setFeedbackStates(prev => ({ ...prev, favorite: 'idle' }));
		showNotice('Saved to your favourites');
	}, [event._id, mine.favorite, showNotice]);


	/**
	 * Flag menu: reports the event with a reason. Flags are for the admins to
	 * review, so the player can't take one back; they can add another reason.
	 */
	const handleFlagSelect = useCallback(async (reason: string) => {
		setFeedbackStates(prev => ({ ...prev, flag: 'saving' }));
		const lower = reason.toLowerCase();
		const created = await sendFeedback(event._id, 'flag', { reason: lower });
		if (!created) {
			setFeedbackStates(prev => ({ ...prev, flag: 'error' }));
			showNotice("Couldn't send the flag. Try again?");
			return;
		}
		recordFlag(event._id, { ...created, reason: lower, at: new Date().toISOString() });
		setFeedbackStates(prev => ({ ...prev, flag: 'idle' }));
		showNotice(`Flagged as ${lower}. Thanks, the admins will look at it.`);
	}, [event._id, showNotice]);


	/**
	 * Handle comment button click
	 * Shows the comment input field instead of immediately submitting
	 */
	const handleCommentClick = useCallback((e: React.MouseEvent) => {
		e.stopPropagation(); // Prevent card click from firing
		setShowCommentInput(true);
		setCommentText('');
	}, []);


	/**
	 * Handle comment submission
	 * Sends the comment, remembers that this player commented, hides the input.
	 */
	const handleCommentSubmit = useCallback(async (e: React.FormEvent) => {
		e.preventDefault();
		e.stopPropagation();

		if (!commentText.trim()) {
			// Don't submit empty comments
			setShowCommentInput(false);
			return;
		}

		setFeedbackStates(prev => ({ ...prev, comment: 'saving' }));
		const created = await sendFeedback(event._id, 'comment', { text: commentText });
		if (!created) {
			// Keep the input and text so the player can try again
			setFeedbackStates(prev => ({ ...prev, comment: 'error' }));
			showNotice("Couldn't send the comment. Try again?");
			return;
		}
		recordComment(event._id, { ...created, at: new Date().toISOString() });
		setFeedbackStates(prev => ({ ...prev, comment: 'idle' }));
		setShowCommentInput(false);
		setCommentText('');
		showNotice('Comment sent to the admins');
	}, [event._id, commentText, showNotice]);


	// Derived from the player's feedback, for the icons' names and tooltips:
	// the distinct flag reasons ("confusing, difficult") and how many comments.
	const flaggedReasons = [...new Set(mine.flags.map((f) => f.reason))].join(', ');
	const commentCount = mine.comments.length;


	/**
	 * Handle comment input cancel
	 * Hides the input field without submitting
	 */
	const handleCommentCancel = useCallback((e: React.MouseEvent) => {
		e.stopPropagation();
		setShowCommentInput(false);
		setCommentText('');
	}, []);


	// ==========================================================================
	// VARIANT-SPECIFIC RENDERING
	// ==========================================================================

	/**
	 * Date/Strike Indicator - Different for each variant:
	 * - drawn: Shows strike X's or empty space
	 * - timeline: Shows formatted date
	 * - incorrect: Shows X's for strike count
	 * When game has ended (isGameOver), always shows the date too, regardless of variant
	 */
	const renderIndicator = () => {
		// console.log('renderInd()', gameState.state.state)
		const marks = variant === 'timeline' ? '' : 'X'.repeat((variant === 'incorrect' ? strikeCount : 0) || event.strikes?.length || 0);

		// Colours come from the --year-chip tokens in theme.css (they have dark-mode
		// values). Strike marks use --miss-text. Both pass WCAG AA (4.5:1).
		// Strikes are always red, in the missed pile and when the card is drawn again.
		const classes = `year my-2 rounded-md bg-year-chip px-2 py-0 lg:px-3 lg:py-1 uppercase me-4 ${marks ? 'text-miss-text' : 'text-year-chip-foreground'}`;

		// Once the game is over, however it ended, every card shows its year, next
		// to its strikes if it has any. Until then only the timeline shows years.
		const year = variant === 'timeline' || isGameOver ? formatEventDateForDisplay(event) : '';
		// The spaces keep an empty chip wide enough to look like a year to fill in.
		const content = [marks, year].filter(Boolean).join(' ') || '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0';

		// What a screen reader should say instead of the chip. The chip itself is
		// aria-hidden: "XX" or a blank pill means nothing read aloud, and without
		// a separator the year runs straight into the title ("559 BCECyrus…").
		const strikes = (variant === 'incorrect' ? strikeCount : undefined) || event.strikes?.length || 0;
		let spoken: string;
		if (variant === 'timeline' || isGameOver) {
			spoken = `${formatEventDateForDisplay(event)}: `;
		} else if (strikes) {
			spoken = `${strikes} ${strikes === 1 ? 'strike' : 'strikes'}, year hidden: `;
		} else {
			spoken = 'Year hidden: ';
		}

		return (
			<>
				<span className={classes} aria-hidden="true">
					{content}
				</span>
				<span className="sr-only">{spoken}</span>
			</>
		);


	};

	/**
	 * Known Bad Ranges - Only shown for drawn variant
	 */
	const renderKnownBads = () => {
		if (variant !== 'drawn' || !badRangeTexts?.length) return null;
		return (
			<div className="flex flex-wrap gap-1 mt-2">
				{badRangeTexts.map((t) => (
					<span key={t} className="text-xs bg-destructive/10 text-destructive px-2 py-0.5 rounded-full whitespace-nowrap">
						{t}
					</span>
				))}
			</div>
		);
	};

	// ==========================================================================
	// CARD STYLING - Different for each variant
	// ==========================================================================

	/**
	 * Base card classes that all variants share
	 */
	const baseCardClasses = `event-card ${variant}`; // border-primary border-2
	const shadowClasses = variant === 'drawn' ? "shadow-2xl" : "shadow-lg";

	/**
	 * Variant-specific card classes
	 */
	const variantCardClasses = {
		drawn: `absolute z-30`,
		timeline: "w-full mb-4",
		incorrect: "w-full hover:bg-muted/50",
	};

	// Not after the game, or while another player has the turn
	if(onClick && !clickLabel) {
		variantCardClasses.incorrect += " cursor-pointer"
	}

	const cardClasses = `${baseCardClasses} ${shadowClasses} ${variantCardClasses[variant]} ${isNewlyPlaced ? "card-glow" : ""
		}${isNewlyPlaced && variant === 'incorrect' ? "-incorrect" : ""
		}`;

	// console.log(`cardClasses (${variant}, ${isNewlyPlaced})`, cardClasses)




	return (
		<Card className={`${cardClasses}${className ? ' ' + className : ''}`} onClick={clickLabel ? undefined : onClick}>
			<div className={`event-card-liner ${variant}-${guideClass} p-4 ${displayExpanded ? 'pb-8' : ''} relative`}>
				{/* ================================================================ */}
				{/* CHEVRON BUTTON - Upper right, large hitbox */}
				{/* ================================================================ */}
				<button
					onClick={handleToggleExpand}
					// Large hitbox: extends beyond card padding with negative margins
					className="collapser absolute top-0 right-0 p-4 rounded-md cursor-pointer text-muted-foreground transition-transform duration-200"
					aria-label={displayExpanded ? "Collapse description" : "Expand description"}
					aria-expanded={displayExpanded}
				>
					<ChevronDown className={`w-5 h-5 transition-transform duration-200 ${displayExpanded ? 'rotate-180' : ''}`} />
				</button>

				<h3 className="font-semibold">
					{renderIndicator()}
					{variant === 'incorrect' && onClick && !clickLabel ? (
						<button type="button" className="text-left cursor-pointer rounded-sm [font:inherit]">
							{event.title}
							<span className="sr-only"> (try this card again)</span>
						</button>
					) : (
						event.title
					)}
				</h3>

				{displayExpanded && (
					<>
						{renderKnownBads()}
						<p className="text-sm mt-2">{event.description}</p>
							{(isGameOver || variant === 'timeline') && event.sources?.length > 0 && (
								<details className="text-xs mt-2 text-muted-foreground">
									<summary className="cursor-pointer list-none">
										Sources…
									</summary>
									<div className="mt-1 space-y-1">
										{event.sources.map((source, index) => {
											const isUrl = /^https?:\/\//i.test(source);
											return isUrl ? (
												<a
													key={index}
													href={source}
													target="_blank"
													rel="noopener noreferrer"
													className="block underline hover:text-primary"
												>
													{source}
												</a>
											) : (
												<span key={index} className="block italic">
													{source}
												</span>
											);
										})}
									</div>
								</details>
						)}
					</>
				)}

				{clickLabel && onClick && (
					<Button size="sm" className="mt-3" onClick={onClick} aria-label={`${clickLabel} ${event.title}`}>{clickLabel}</Button>
				)}

				{/* ================================================================ */}
				{/* FEEDBACK ICONS */}
				{/* ================================================================ */}
				{(variant !== 'incorrect' && displayExpanded) && (
					< >
						<div className="feedback-actions absolute bottom-0 right-0 p-1 flex items-center gap-1">
							{/* A short confirmation after an action. role="status" (polite) makes
							    screen readers read it without interrupting. */}
							<span role="status" className="text-xs text-muted-foreground pe-1">{notice}</span>

							{/* Favorite/Heart button: a toggle. aria-pressed tells screen readers
							    whether it's on; the filled red heart shows it to everyone else. */}
							<button
								onClick={handleFavoriteClick}
								className="feedback-btn p-1 cursor-pointer transition-all duration-300"
								aria-label="Favorite this event"
								aria-pressed={Boolean(mine.favorite)}
								title={mine.favorite ? "You like this event. Click to remove the heart." : "Favorite this event"}
								disabled={feedbackStates.favorite === 'saving'}
							>
								{feedbackStates.favorite === 'saving' ? (
									<Loader2 className="w-4 h-4 text-red-500 animate-spin" />
								) : (
									<Heart
										className={`w-4 h-4 ${mine.favorite
											? 'text-red-500 fill-red-500'
											: 'text-muted-foreground opacity-60 hover:opacity-100'
											}`}
									/>
								)}
							</button>

							{/* Flag button: filled once this player has flagged the event, and
							    its name and tooltip say which reasons they gave. */}
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<button
										className="feedback-btn p-1 cursor-pointer transition-all duration-300"
										aria-label={flaggedReasons ? `Flag this event (you flagged it: ${flaggedReasons})` : "Flag this event"}
										title={flaggedReasons ? `You flagged this: ${flaggedReasons}` : "Flag this event"}
										disabled={feedbackStates.flag === 'saving'}
									>
										{feedbackStates.flag === 'saving' ? (
											<Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
										) : (
											<Flag
												className={`w-4 h-4 ${flaggedReasons
													? 'text-amber-500 fill-amber-500'
													: 'text-muted-foreground opacity-60 hover:opacity-100'
													}`}
											/>
										)}
									</button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem onSelect={() => handleFlagSelect('Offensive')}>
										Offensive
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => handleFlagSelect('Inaccurate')}>
										Inaccurate
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => handleFlagSelect('Confusing')}>
										Confusing
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => handleFlagSelect('Difficult')}>
										Difficult
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => handleFlagSelect('Duplicate')}>
										Duplicate
									</DropdownMenuItem>
									<DropdownMenuItem onSelect={() => handleFlagSelect('Other')}>
										Other (please also leave a comment)
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>

							{/* Comment button: filled once this player has commented. */}
							<button
								onClick={showCommentInput ? undefined : handleCommentClick}
								className="feedback-btn p-1 cursor-pointer transition-all duration-300"
								aria-label={commentCount ? `Comment on this event (you commented ${commentCount === 1 ? "once" : `${commentCount} times`})` : "Comment on this event"}
								title={commentCount ? `You commented on this${commentCount > 1 ? ` (${commentCount} times)` : ""}. Add another?` : "Comment on this event"}
							>
								{feedbackStates.comment === 'saving' ? (
									<Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
								) : (
									<MessageSquare
										className={`w-4 h-4 ${commentCount
											? 'text-blue-500 fill-blue-500'
											: 'text-muted-foreground opacity-60 hover:opacity-100'
											}`}
									/>
								)}
							</button>
						</div>
						{/* ================================================================ */}
						{/* COMMENT INPUT FIELD - Appears when comment button is clicked */}
						{/* ================================================================ */}
						{showCommentInput && (
							<form onSubmit={handleCommentSubmit} className="comment-input block pt-4 mt-4 border-t border-border">
								<p className="info mb-4 text-muted-foreground">Your comment will not be public, only the admins will see it.</p>
								<input
									type="text"
									value={commentText}
									onChange={(e) => setCommentText(e.target.value)}
									placeholder="Add a comment..."
									aria-label="Comment for the admins"
									className="flex-1 text-sm bg-background border border-muted-foreground/20 rounded px-3 py-2 focus:outline-none focus:border-primary w-full mb-2"
									autoFocus
									onClick={e => e.stopPropagation()}
								/>
								<button
									type="submit"
									disabled={!commentText.trim() || feedbackStates.comment === 'saving'}
									className="px-3 py-2 text-sm bg-primary text-primary-foreground rounded disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer max-w-42"
								>
									{feedbackStates.comment === 'saving' ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Post'}
								</button>
								<button
									type="button"
									onClick={handleCommentCancel}
									className="px-3 py-2 text-sm text-muted-foreground hover:text-foreground cursor-pointer"
								>
									Cancel
								</button>
							</form>
						)}
					</>
				)}

			</div>
			{/* Whose turn it is, on the card's bottom edge: the tutorial's question
			    sits on the top edge, and the feedback icons are bottom right. */}
			{variant === 'drawn' && waitingFor && !isGameOver && (
				<Badge className="absolute -bottom-3 left-4 rounded-full px-3">
					{/* On a phone the card can cover the gap itself, so the badge says it too. */}
					{lookingAt ? `${waitingFor}: ${lookingAt}?` : `Waiting for ${waitingFor}`}
				</Badge>
			)}
		</Card>
	);
}