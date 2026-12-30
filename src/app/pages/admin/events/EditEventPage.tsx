import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router";
import { Input } from "../../../components/ui/input";
import { Textarea } from "../../../components/ui/textarea";
import { Label } from "../../../components/ui/label";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { ArrowLeft, ArrowRight, Check, Loader2, X, Calendar, Heart, Flag, MessageSquare } from "lucide-react";
import { Event, Feedback } from "../../../types";
import { TagPicker, DatePicker, TimePicker } from 'rsuite';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { adminFetch, setContributorBlocked } from "../../../services/adminAuth";
import { DIFFICULTY_LABELS, STATUS_LABELS } from "../../../constants";
import { DuplicateNotice } from "./DuplicateNotice";
import { SourcesEditor } from "./SourcesEditor";
import { finishRollingEdit, readRollingEdit, recordRollingResult, rollingEditPath, type RollingResult } from "./rollingEdit";
import { wallClockToPickerDate, pickerDateToWallClock, formatEventDateLabel } from "../../../eventDates";


interface TagOption {
  label: string;
  value: string;
}

// Date precision options for the dropdown
const DATE_PRECISION_OPTIONS = [
	{ value: "minute", label: "Minute" },
	{ value: "hour", label: "Hour" },
	{ value: "day", label: "Day" },
	{ value: "month", label: "Month" },
	{ value: "year", label: "Year" },
	{ value: "decade", label: "Decade" },
	{ value: "century", label: "Century" },
	{ value: "millennium", label: "Millennium" },
	{ value: "million-years", label: "Million Years" },
	{ value: "exact", label: "Exact" }
];

/**
 * EditEventPage: the route's component. It only passes the id on, with `key`.
 *
 * Going from one event to the next keeps the same route, so React would keep
 * the same component, with the last event's fields on screen while the next
 * one loads. A new `key` makes React throw the old one away and start clean.
 */
export function EditEventPage() {
	const { id } = useParams<{ id: string }>();
	return <EventEditor key={id} id={id!} />;
}

/** Elements that use letter keys themselves, where shortcuts must not act. */
const TYPING_IN = 'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="dialog"], [role="alertdialog"], .rs-picker, .rs-picker-popup';

interface EventEditorProps {
	/** The event to edit */
	id: string;
}

/**
 * EventEditor - Admin page for editing a single event
 * 
 * This page allows editing of event fields:
 * - title
 * - description
 * - tags
 * - date precision
 * - date (CE)
 * - dateBCE
 * - sources (SourcesEditor)
 * An event flagged as a duplicate can also be deleted (DuplicateNotice).
 * 
 * Features:
 * - Fetches event data from API on mount
 * - Saves field changes on blur (PATCH to /events/:id)
 * - Shows save status with ProcessIndicator
 * - Navigates back to events list
 * - Displays and manages feedbacks for the event (toggle resolved state)
 * - In a rolling edit (?rolling, see rollingEdit.ts), a status change goes on
 *   to the next event, with Previous and Skip buttons and shortcut keys
 */
function EventEditor({ id }: EventEditorProps) {
	const navigate = useNavigate();

	// The rolling edit this event is part of, if any. useState with a function:
	// read once, when the event opens.
	const [searchParams] = useSearchParams();
	const [rolling] = useState(() => {
		const current = searchParams.has('rolling') ? readRollingEdit() : null;
		return current?.ids.includes(id) ? current : null;
	});
	const rollingIndex = rolling ? rolling.ids.indexOf(id) : -1;
	// True from a click until the next event opens, to turn the buttons off.
	// The ref says the same at once, where state waits for the next render, so
	// two quick key presses can't both get through.
	const [isMoving, setIsMoving] = useState(false);
	const isMovingRef = useRef(false);
	// Saves still on their way. A field saves when it loses focus, so clicking
	// Publish straight after typing starts two saves; both must work before
	// the page moves on. A ref, as changing it needs no re-render.
	const pendingSaves = useRef(new Set<Promise<boolean>>());
	
	// Event data state
	const [event, setEvent] = useState<Event | null>(null);
	// The player who submitted this event through /contribute (null when an
	// admin added it), and the state of the block button beside their name.
	const [submitter, setSubmitter] = useState<NonNullable<Event['submitter']> | null>(null);
	const [blockBusy, setBlockBusy] = useState(false);
	const [blockError, setBlockError] = useState<string | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	
	// Save status for each field
	const [saveStatus, setSaveStatus] = useState<{
		title: 'idle' | 'saving' | 'success' | 'error';
		description: 'idle' | 'saving' | 'success' | 'error';
		tags: 'idle' | 'saving' | 'success' | 'error';
		datePrecision: 'idle' | 'saving' | 'success' | 'error';
		date: 'idle' | 'saving' | 'success' | 'error';
		dateBCE: 'idle' | 'saving' | 'success' | 'error';
		difficulty: 'idle' | 'saving' | 'success' | 'error';
		status: 'idle' | 'saving' | 'success' | 'error';
		sources: 'idle' | 'saving' | 'success' | 'error';
	}>({
		title: 'idle',
		description: 'idle',
		tags: 'idle',
		datePrecision: 'idle',
		date: 'idle',
		dateBCE: 'idle',
		difficulty: 'idle',
		status: 'idle',
		sources: 'idle',
	});
	
	// Original values for change detection
	const [originalValues, setOriginalValues] = useState<{
		title: string;
		description: string;
		tags: string[];
		datePrecision: string;
		// The API's wall-clock ISO string, kept as a string on purpose:
		// turning it into a Date would shift it by the browser's timezone.
		// It is converted only at the picker (see ../../../eventDates.ts).
		date: string | null;
		dateBCE: number;
		difficulty: number;
		status: string;
		sources: string[];
	}>({
		title: '',
		description: '',
		tags: [],
		datePrecision: 'year',
		date: null,
		dateBCE: 0,
		difficulty: 3,
		status: '',
		sources: []
	});

	// State for rsuite TagPicker
	const [tagOptions, setTagOptions] = useState<TagOption[]>([]);

	// Load rsuite CSS dynamically for the date and tag pickers. The no-reset
	// version: the other one restyles every button on the site (no borders,
	// square corners), which beats Tailwind's classes.
	useEffect(() => {
		import('rsuite/dist/rsuite-no-reset.min.css');
	}, []);

	// useEffect: start each event at the top of the page.
	useEffect(() => {
		window.scrollTo(0, 0);
	}, []);

	// Fetch event data on mount
	useEffect(() => {
		const fetchEvent = async () => {
			try {
				const response = await adminFetch(`/events/${id}/edit`);
				if (!response.ok) {
					throw new Error('Event not found');
				}
				let data = await response.json();

				// Leave data.event.date as the API's string (see originalValues above)
				console.log('event from API', data)

				setSubmitter(data.submitter ?? null);
				data.event.feedbacks = data.feedbacks; // the api/db treats them as separate elements, but on this side, i'm putting feedbacks as a subobject.
				
				// Normalize tags to array of strings (data.event.tags may contain objects with _id)
				const normalizedTags = Array.isArray(data.event.tags)
					? data.event.tags.map(tag => (typeof tag === 'string' ? tag : tag._id)).filter(Boolean)
					: [];
				
				// Set event with normalized tags
				setEvent({ ...data.event, tags: normalizedTags });
				
				setOriginalValues({
					title: data.event.title || '',
					description: data.event.description || '',
					tags: normalizedTags,
					datePrecision: data.event.datePrecision || 'year',
					date: data.event.date || null,
					dateBCE: data.event.dateBCE || 0,
					difficulty: data.event.difficulty || 3,
					status: data.event.status || '',
					sources: data.event.sources ?? [],
				});
				
				// Pre-populate tagOptions with proper label/value pairs
				if (data.event.tags?.length > 0) {
					const initialOptions = data.event.tags.map((tag) => {
						const tagId = typeof tag === 'string' ? tag : tag._id;
						const tagName = typeof tag === 'string' ? tag : tag.name || tagId;
						return { value: tagId, label: tagName };
					}).filter(Boolean);
					setTagOptions(initialOptions);
				}
			} catch (err) {
				alert('Failed to load event: ' + (err instanceof Error ? err.message : String(err)));
				navigate('/admin/events');
			} finally {
				setIsLoading(false);
			}
		};
		fetchEvent();
	}, [id, navigate]);


	/**
	 * Save a single field to the API via PATCH
	 * Only updates if the value has changed from the original
	 * @returns true if it's saved (or there was nothing to save)
	 */
	const saveField = (...args: Parameters<typeof patchField>): Promise<boolean> => {
		const save = patchField(...args);
		pendingSaves.current.add(save);
		save.finally(() => pendingSaves.current.delete(save));
		return save;
	};

	/** The request behind saveField, which also keeps track of it. */
	const patchField = async (field: 'title' | 'description' | 'tags' | 'datePrecision' | 'date' | 'dateBCE' | 'difficulty' | 'status' | 'sources', value: string | string[] | number | Date): Promise<boolean> => {
		// Check if value actually changed (use JSON.stringify for array comparison)
		const originalValue = originalValues[field];
		const stringifiedValue = JSON.stringify(value);
		const stringifiedOriginal = JSON.stringify(originalValue);
		
		if (stringifiedValue === stringifiedOriginal) {
			return true;
		}
		
		setSaveStatus(prev => ({ ...prev, [field]: 'saving' }));
		
		try {
			const payload: Record<string, any> = {
				[field]: value
			};
			
			const response = await adminFetch(`/events/${id}`, {
				method: 'PATCH',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(payload),
			});
			
			if (!response.ok) {
				throw new Error(await response.text());
			}
			
			// Update original values and event state on success
			setOriginalValues(prev => ({ ...prev, [field]: value }));
			setEvent(prev => ({ ...prev!, [field]: value }));
			setSaveStatus(prev => ({ ...prev, [field]: 'success' }));
			
			// Clear success status after 8 seconds
			setTimeout(() => {
				setSaveStatus(prev => ({ ...prev, [field]: 'idle' }));
			}, 8000);
			return true;
		} catch (err) {
			setSaveStatus(prev => ({ ...prev, [field]: 'error' }));
			alert('Failed to save: ' + (err instanceof Error ? err.message : String(err)));
			return false;
		}
	};


	const handleTitleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
		saveField('title', e.target.value);
	};

	const handleDescriptionBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
		saveField('description', e.target.value);
	};

	const handleDifficultyBlur = () => {
		if (event) {
			saveField('difficulty', event.difficulty);
		}
	};

	/**
	 * Handle status change - instantly saves the new status to API
	 * Called when user clicks a status button
	 * In a rolling edit, opens the next event once it's saved
	 */
	const handleStatusChange = (newStatus: 'rejected' | 'pending' | 'published') => {
		if (!event || event.status === newStatus) return;
		if (rolling) {
			moveOn(() => saveField('status', newStatus), newStatus);
		} else {
			saveField('status', newStatus);
		}
	};

	// ==========================================================================
	// ROLLING EDIT
	// ==========================================================================

	/** Open another event of the rolling edit; past the last one, finish. */
	const openRolling = (index: number) => {
		if (rolling && index < rolling.ids.length) {
			navigate(rollingEditPath(rolling.ids[index]));
		} else {
			stopRolling();
		}
	};

	/** Back to the events list, which shows what was done. */
	const stopRolling = () => navigate('/admin/events', { state: { message: finishRollingEdit() } });

	/**
	 * Do something, wait for every save to finish, then leave this event. If
	 * a save failed (saveField has said so), stay here so nothing is lost.
	 *
	 * @param action - what to do first; resolves to false if it failed
	 * @param result - what to note for the summary, if anything
	 * @param leave - where to go; the next event unless given
	 */
	const moveOn = async (
		action: () => Promise<boolean>,
		result: RollingResult | null,
		leave: () => void = () => openRolling(rollingIndex + 1),
	) => {
		if (isMovingRef.current) return;
		isMovingRef.current = true;
		setIsMoving(true);
		const earlierSaves = [...pendingSaves.current];
		const saved = await Promise.all([action(), ...earlierSaves]);
		if (saved.every(Boolean)) {
			if (result) recordRollingResult(id, result);
			leave();
		} else {
			isMovingRef.current = false;
			setIsMoving(false);
		}
	};

	const nothing = async () => true;
	const skip = () => moveOn(nothing, 'skipped');
	// Previous passes over events deleted along the way: they can't be opened.
	// -1 = there's none to go back to.
	const previousIndex = rolling ? rolling.ids.findLastIndex((other, index) => index < rollingIndex && rolling.results[other] !== 'deleted') : -1;
	const goToPrevious = () => moveOn(nothing, null, () => openRolling(previousIndex));

	/** After deleting this event as a duplicate: on to the next one, or back to the list. */
	const handleDeleted = () => {
		if (rolling) {
			recordRollingResult(id, 'deleted');
			openRolling(rollingIndex + 1);
		} else {
			navigate('/admin/events', { state: { message: `“${originalValues.title}” was deleted.` } });
		}
	};

	// useEffect: shortcut keys, during a rolling edit only. There's no
	// dependency list, so this runs after every render and the listener always
	// has the current functions; the cleanup removes the one before.
	useEffect(() => {
		if (!rolling || !event) return;
		const onKeyDown = (e: KeyboardEvent) => {
			// Leave Cmd+R, Cmd+S and the like to the browser, and ignore a key
			// held down, which would run through event after event.
			if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.defaultPrevented) return;
			if (e.target instanceof Element && e.target.closest(TYPING_IN)) return;
			const action = { p: () => handleStatusChange('published'), r: () => handleStatusChange('rejected'), s: skip }[e.key.toLowerCase()];
			if (!action) return;
			e.preventDefault();
			action();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	});

	const handleDatePrecisionChange = (newValue: string) => {
		saveField('datePrecision', newValue);
	};

	/**
	 * Handle date picker change - called when user selects a date or time.
	 * The picker returns a Date in the browser's timezone; convert it back to
	 * the API's wall-clock string so the numbers the admin picked are the
	 * numbers stored, wherever the admin is.
	 */
	const handleDateChange = (newDate: Date | null) => {
		if (newDate) {
			saveField('date', pickerDateToWallClock(newDate));
		}
	};

	/**
	 * Handle BCE date input change
	 * Accepts positive or negative numbers, but always stores as negative (abs(x) * -1)
	 */
	const handleDateBCEChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const rawValue = e.target.value;
		// Only allow digits and optional leading minus sign
		const sanitized = rawValue.replace(/[^\d-]/g, '');
		// Ensure it's a valid number or empty
		const finalValue = sanitized === '-' ? '' : sanitized;
		
		// Always store as negative: abs(x) * -1
		// User can type positive or negative, but we store as negative internally
		const numericValue = finalValue === '' ? 0 : Math.abs(parseInt(finalValue, 10)) * -1;
		
		// Update local state immediately for responsiveness
		setEvent(prev => prev ? { ...prev, dateBCE: numericValue } : null);
		
		// Save to API on blur (handled by handleDateBCEBlur)
	};

	const handleDateBCEBlur = () => {
		if (event) {
			saveField('dateBCE', event.dateBCE);
		}
	};

	/**
	 * Load tag options from API based on search query
	 * Called by TagPicker when user types in the search box
	 * Merges search results with currently selected tags to preserve their labels
	 */
	const loadTagOptions = async (searchQuery: string) => {
		if (searchQuery.length < 3) return;
		
		try {
			const response = await adminFetch(`/tags?q=${encodeURIComponent(searchQuery)}`);
			if (response.ok) {
				const tags = await response.json();
				const searchOptions = tags.map((tag: { _id: string; name: string }) => ({
					label: tag.name,
					value: tag._id
				}));
				
				// Merge with currently selected tags to preserve their labels
				const selectedTagIds = event?.tags || [];
				const existingOptions = tagOptions.filter(opt =>
					selectedTagIds.includes(opt.value)
				);
				
				// Combine existing selected + new search results, then deduplicate
				const mergedOptions = [...existingOptions, ...searchOptions];
				const uniqueOptions = Array.from(
					new Map(mergedOptions.map(opt => [opt.value, opt])).values()
				);
				setTagOptions(uniqueOptions);
			}
		} catch (err) {
			console.error('Failed to load tag options:', err);
		}
	};

	/**
	 * Handle change in tag selection
	 * Called by TagPicker when user selects/deselects tags
	 */
	const handleTagsChange = (newTagIds: string[]) => {
		// Save tags on change (TagPicker triggers onChange on selection)
		saveField('tags', newTagIds);
	};

	// ==========================================================================
	// FEEDBACK HELPER FUNCTIONS
	// ==========================================================================

	/**
	 * Extract player name from feedback object safely
	 * Handles multiple possible formats: player.username, playerName, or player as string
	 * Falls back to 'Unknown' if no name can be determined
	 */
	const getPlayerName = (feedback: Feedback): string => {
		// Try player object with username first
		if (typeof feedback.player === 'object' && feedback.player?.username) {
			return feedback.player.username;
		}
		// Try direct playerName field
		if (feedback.playerName) {
			return feedback.playerName;
		}
		// Try player as string ID
		if (typeof feedback.player === 'string') {
			return feedback.player;
		}
		// Fallback
		return 'Unknown';
	};

	/**
	 * Format ISO date string with date and time for display
	 * Example: "Sep 4, 2026, 3:42 PM"
	 */
	const formatDateWithTime = (isoString: string): string => {
		try {
			const date = new Date(isoString);
			return date.toLocaleString('en-US', {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
			});
		} catch {
			// If date parsing fails, return the raw string
			return isoString;
		}
	};

	/**
	 * Get user-friendly label for feedback type
	 * Converts lowercase type strings to capitalized display names
	 */
	const getFeedbackTypeLabel = (type: string): string => {
		switch (type) {
			case 'flag': return 'Flag';
			case 'favorite': return 'Favorite';
			case 'comment': return 'Comment';
			default: return type.charAt(0).toUpperCase() + type.slice(1);
		}
	};

	/**
	 * Get the appropriate Lucide icon for a feedback type
	 * Returns the icon component for display
	 */
	const getFeedbackIcon = (type: string) => {
		switch (type) {
			case 'favorite': return Heart;
			case 'flag': return Flag;
			case 'comment': return MessageSquare;
			default: return MessageSquare;
		}
	};

	/**
	 * Get sorted feedbacks for display
	 * Sort order: unresolved first, then by player name, then by createdAt (oldest first)
	 */
	const getSortedFeedbacks = (): Feedback[] => {
		if (!event?.feedbacks) return [];
		
		return [...event.feedbacks].sort((a, b) => {
			// Sort by isResolved: unresolved (false) comes before resolved (true)
			if (a.isResolved !== b.isResolved) {
				return a.isResolved ? 1 : -1;
			}
			// Then by player name
			const nameA = getPlayerName(a);
			const nameB = getPlayerName(b);
			if (nameA < nameB) return -1;
			if (nameA > nameB) return 1;
			// Then by createdAt chronologically (oldest first)
			return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
		});
	};

	/**
	 * Get information about favorite feedbacks for this event
	 * Returns count and alphabetized list of player names
	 */
	const getFavoriteInfo = (): { count: number; players: string[] } => {
		const favorites = (event?.feedbacks || []).filter(f => f.type === 'favorite');
		// Use Set to ensure unique player names, then sort alphabetically
		const players = [...new Set(favorites.map(f => getPlayerName(f)))].sort();
		return { count: favorites.length, players };
	};
	
	/**
	 * Get sorted feedbacks excluding favorites
	 */
	const getNonFavoriteFeedbacks = (): Feedback[] => {
		return getSortedFeedbacks().filter(f => f.type !== 'favorite');
	};

	/**
	 * Toggle the resolved state of a feedback
	 * Sends PATCH request to /feedbacks/:id with new isResolved value
	 * Updates local state on success
	 */
	const toggleFeedbackResolved = async (feedback: Feedback) => {
		try {
			const newResolvedState = !feedback.isResolved;
			
			const response = await adminFetch(`/feedbacks/${feedback._id}`, {
				method: 'PATCH',
				headers: {
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ isResolved: newResolvedState }),
			});
			
			if (response.status === 404) {
				throw new Error('Feedback not found');
			}
			if (!response.ok && response.status !== 204) {
				throw new Error('Failed to update feedback');
			}
			
			// Update local state: toggle the isResolved for this feedback
			setEvent(prev => {
				if (!prev) return prev;
				const updatedFeedbacks = (prev.feedbacks || []).map(f =>
					f._id === feedback._id ? { ...f, isResolved: newResolvedState } : f
				);
				return { ...prev, feedbacks: updatedFeedbacks };
			});
		} catch (err) {
			alert('Failed to update feedback: ' + (err instanceof Error ? err.message : String(err)));
		}
	};


	/**
	 * ProcessIndicator - Shows save status at top-right of page
	 * Displays spinner when saving, checkmark on success, X on error
	 */
	function ProcessIndicator({ status }: { status: 'idle' | 'saving' | 'success' | 'error' }) {
		if (status === 'idle') return null;
		
		return (
			<div className="absolute top-8 right-4">
				{status === 'saving' && (
					<Loader2 className="h-5 w-5 animate-spin text-primary" />
				)}
				{status === 'success' && (
					<Check className="h-5 w-5 text-green-500" />
				)}
				{status === 'error' && (
					<X className="h-5 w-5 text-red-500" />
				)}
			</div>
		);
	}


	// Show loading state
	if (isLoading) {
		return (
			<div className="p-8">
				<Loader2 className="h-8 w-8 animate-spin mx-auto" />
			</div>
		);
	}

	// Show error state if event not found
	if (!event) {
		return <div className="p-8">Event not found</div>;
	}

	const duplicateFlags = (event.feedbacks ?? []).filter((f) => f.type === 'flag' && f.reason === 'duplicate' && !f.isResolved);

	// The status buttons, shown above and below the form. Every class is
	// written out in full, because Tailwind only finds whole class names.
	const isUndecided = !event.status || event.status === 'pending';
	const statusButtons = (
		<div className="flex flex-wrap gap-2">
			<Button
				variant="outline"
				onClick={() => handleStatusChange('rejected')}
				disabled={isMoving || event.status === 'rejected'}
				className={`border-2 border-red-500 rounded-md ${isUndecided ? 'animate-pulse' : ''} ${event.status === 'rejected' ? 'bg-red-500 text-white' : 'hover:bg-red-500 hover:text-white'}`}
			>
				{event.status === 'rejected' ? 'Rejected' : 'Reject'}
			</Button>
			<Button
				variant="outline"
				onClick={() => handleStatusChange('pending')}
				disabled={isMoving || event.status === 'pending'}
				className={`border-2 border-amber-500 rounded-md ${event.status === 'pending' ? 'bg-amber-500 text-white' : 'hover:bg-amber-500 hover:text-white'}`}
			>
				Pending
			</Button>
			<Button
				variant="outline"
				onClick={() => handleStatusChange('published')}
				disabled={isMoving || event.status === 'published'}
				className={`border-2 border-green-500 rounded-md ${isUndecided ? 'animate-pulse' : ''} ${event.status === 'published' ? 'bg-green-500 text-white' : 'hover:bg-green-500 hover:text-white'}`}
			>
				{event.status === 'published' ? 'Published' : 'Publish'}
			</Button>
			{rolling && (
				// ml-auto pushes these two to the right, away from the status buttons
				<div className="ml-auto flex gap-2">
					<Button variant="outline" onClick={goToPrevious} disabled={isMoving || previousIndex === -1}>
						<ArrowLeft aria-hidden="true" />
						Previous
					</Button>
					<Button variant="outline" onClick={skip} disabled={isMoving}>
						Skip
						<ArrowRight aria-hidden="true" />
					</Button>
				</div>
			)}
		</div>
	);

	return (
		<div className="max-w-2xl mx-auto p-2 space-y-6 relative">
			{/* Process indicators - show if any field is not idle */}
			{Object.values(saveStatus).some(s => s !== 'idle') && (
				<ProcessIndicator 
					status={Object.values(saveStatus).find(s => s !== 'idle') || 'idle'} 
				/>
			)}
			
			{/* Back button */}
			<Button variant="ghost" onClick={() => (rolling ? moveOn(nothing, null, stopRolling) : navigate('/admin/events'))} disabled={isMoving} className="gap-2">
				<ArrowLeft className="h-4 w-4" />
				{rolling ? 'Stop and go back to Events' : 'Back to Events'}
			</Button>
			
			{/* Title */}
			<h1 className="text-3xl font-bold">Edit Event</h1>

			{rolling && (
				<p className="text-sm text-muted-foreground">
					<span className="font-medium text-foreground">Rolling edit: {rollingIndex + 1} of {rolling.ids.length}.</span>{' '}
					A status button saves and opens the next event. Keys: P to publish, R to reject, S to skip.
				</p>
			)}

			{/* Who submitted it, and blocking them from submitting more.
			    A blocked player can still play and read their events. */}
			{submitter && (
				<div className="flex flex-wrap items-center gap-3 text-sm">
					<span>
						Submitted by <span className="font-medium">{submitter.username}</span>
						{submitter.contributorBlocked && <span className="text-muted-foreground"> (blocked from contributing)</span>}
					</span>
					<Button
						variant="outline"
						size="sm"
						disabled={blockBusy}
						onClick={async () => {
							setBlockBusy(true);
							setBlockError(null);
							try {
								const blocked = await setContributorBlocked(submitter._id, !submitter.contributorBlocked);
								setSubmitter({ ...submitter, contributorBlocked: blocked });
							} catch (err) {
								setBlockError(err instanceof Error ? err.message : 'That didn’t work.');
							} finally {
								setBlockBusy(false);
							}
						}}
					>
						{submitter.contributorBlocked ? `Unblock ${submitter.username}` : `Block ${submitter.username} from contributing`}
					</Button>
					{blockError && <span role="alert" className="text-destructive">{blockError}</span>}
				</div>
			)}
			
			{statusButtons}

			{/* Only duplicates can be deleted; everything else is rejected */}
			{duplicateFlags.length > 0 && (
				<DuplicateNotice eventId={id} title={originalValues.title} flags={duplicateFlags} disabled={isMoving} onDeleted={handleDeleted} />
			)}

			{/* Form Card */}
			<Card className="p-6 space-y-4">

				{/* Date fields - BCE input and CE date picker side by side */}
				<div className="space-y-2">
					<Label>Date</Label>
					<div className="flex items-center gap-4">
						{/* BCE Date Input - left side, digits only (negative numbers) */}
						{/* Shown for events that are BCE (as saved), so the input stays on screen
						    while its value is cleared and retyped. `? :` instead of `&&`,
						    because `0 && ...` renders a literal "0" in React. */}
						{originalValues.dateBCE ? (

							<div className="flex-1">
							<Label className="text-sm font-normal text-muted-foreground">BCE (integer)</Label>
							<Input
								type="text"
								value={event.dateBCE && event.dateBCE !== 0 ? String(event.dateBCE) : ''}
								onChange={handleDateBCEChange}
								onBlur={handleDateBCEBlur}
								placeholder="Year BCE"
								className="mt-1"
								/>
							</div>
						) : null}
						
						{/* CE Date Picker - right side, calendar picker */}
						<div className="flex-1">
						<Label className="text-sm font-normal text-muted-foreground">
							{/* formatEventDateLabel prints the stored wall-clock parts in UTC, so the
							    label never shifts with the admin's timezone. BCE events show their
							    dateBCE year instead of the meaningless year inside `date`. */}
							{event.date ? formatEventDateLabel(event.date, event.datePrecision, event.dateBCE) : 'CE'}
						</Label>
							{['hour', 'minute', 'exact'].includes(event.datePrecision) ? (
								<div className="flex gap-2">
									<DatePicker
										value={event.date ? wallClockToPickerDate(event.date) : null}
										onChange={handleDateChange}
										format="yyyy-MM-dd"
										className="mt-1"
									/>
									<TimePicker
										value={event.date ? wallClockToPickerDate(event.date) : null}
										onChange={handleDateChange}
										format="HH:mm"
										className="mt-1"
									/>
								</div>
							) : (
								<DatePicker
									value={event.date ? wallClockToPickerDate(event.date) : null}
									onChange={handleDateChange}
									format="yyyy-MM-dd"
									className="mt-1 w-full"
									placeholder="Select CE date"
								/>
							)}
						</div>
					</div>
				</div>


				{/* Title Field */}
				<div className="space-y-2">
					<Label>Title</Label>
					<Input
						type="text"
						value={event.title || ''}
						onChange={(e) => setEvent({ ...event, title: e.target.value })}
						onBlur={handleTitleBlur}
						placeholder="Event title"
						onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
					/>
				</div>
				
				{/* Description Field */}
				<div className="space-y-2">
					<Label>Description</Label>
					<Textarea
						value={event.description || ''}
						onChange={(e) => setEvent({ ...event, description: e.target.value })}
						onBlur={handleDescriptionBlur}
						placeholder="Event description (optional)"
						rows={5}
					/>
				</div>
				
				{/* Tags Field - rsuite TagPicker for selecting multiple tags */}
				<div className="space-y-2">
					<Label>Tags (optional)</Label>
					<TagPicker
						data={tagOptions}
						// value is an array of tag IDs
						value={event.tags?.map(tag => typeof tag === 'string' ? tag : tag._id) || []}
						onSearch={loadTagOptions}
						onChange={handleTagsChange}
						placeholder="Start typing to add tags..."
						multiple
					/>
				</div>

				{/* Difficulty Field */}
				<div className="space-y-2">
					<Label>Difficulty (for someone educated in COUNTRY_TAG)</Label>
					<Select
						value={String(event.difficulty || 3)}
						onValueChange={(value) => setEvent({ ...event!, difficulty: parseInt(value, 10) })}
					>
						<SelectTrigger className="w-full" onBlur={handleDifficultyBlur}>
							<SelectValue placeholder="Select difficulty" />
						</SelectTrigger>
						<SelectContent>
							{Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				
				{/* Date Precision Field - dropdown for selecting precision level */}
				<div className="space-y-2">
					<Label>Date Precision</Label>
					<Select
						value={event.datePrecision || 'year'}
						onValueChange={handleDatePrecisionChange}
					>
						<SelectTrigger className="w-full">
							<SelectValue placeholder="Select precision" />
						</SelectTrigger>
						<SelectContent>
							{DATE_PRECISION_OPTIONS.map((option) => (
								<SelectItem key={option.value} value={option.value}>
									{option.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>


				{/* Its rows start from event.sources and are its own from then on */}
				<SourcesEditor sources={event.sources ?? []} onSave={(sources) => saveField('sources', sources)} status={saveStatus.sources} />

			</Card>

			{/* Status buttons again, repeated for convenience */}
			{statusButtons}

			{/* ======================================================================== */}
			{/* FEEDBACK SECTION - Display all feedbacks for this event */}
			{/* ======================================================================== */}
			<Card className="p-6 space-y-4 relative">
				<h2 className="text-xl font-semibold">Feedback</h2>

				{/* Favorite count badge at top right */}
				{getFavoriteInfo().count > 0 && (
					<div className="absolute top-8 right-6 flex items-center gap-1 text-pink-500" title={getFavoriteInfo().players.join(', ')}>
						<Heart className="h-5 w-5" />
						<span>
							{getFavoriteInfo().count}
						</span>
					</div>
				)}
				
				{/* Filtered feedback list - excludes favorites */}
				{getNonFavoriteFeedbacks().length === 0 ? (
					<p className="text-muted-foreground text-center py-4">
						{getFavoriteInfo().count > 0 ? 'No non-favorite feedbacks for this event.' : 'No feedbacks for this event.'}
					</p>
				) : (
					<div className="space-y-3">
						{getNonFavoriteFeedbacks().map((feedback) => {
							const Icon = getFeedbackIcon(feedback.type);
							const typeLabel = getFeedbackTypeLabel(feedback.type);
							const playerName = getPlayerName(feedback);
							const displayDate = formatDateWithTime(feedback.createdAt);
							
							return (
								<div 
									key={feedback._id} 
									className={`p-4 rounded-lg border ${
										feedback.isResolved 
											? 'bg-muted/50 border-muted-foreground/20 opacity-60' 
											: 'bg-background border-border'
									}`}
								>
									<div className="flex justify-between items-start">
										<div className="flex-1">
											{/* Header row: Icon, type, player name, date */}
											<div className="flex items-center gap-2 mb-1 flex-wrap">
												<Icon className="w-4 h-4 text-muted-foreground" />
												<span className="font-medium">{typeLabel}</span>
												<span className="text-muted-foreground">from {playerName}</span>
												<span className="text-muted-foreground text-sm">{displayDate}</span>
											</div>
											
											{/* Reason - always displayed when it exists */}
											{feedback.reason && (
												<div className="text-sm mt-1">
													<span className="text-muted-foreground">Reason: </span>
													{feedback.reason}
												</div>
											)}
											
											{/* Comment - displayed if it exists */}
											{feedback.text && (
												<div className="text-sm mt-1">
													<span className="text-muted-foreground">Comment: </span>
													{feedback.text}
												</div>
											)}
										</div>
										
										{/* Resolved toggle button */}
										<Button
											variant="outline"
											size="sm"
											onClick={() => toggleFeedbackResolved(feedback)}
											className="ml-4 whitespace-nowrap shrink-0"
										>
											{feedback.isResolved ? 'Mark Unresolved' : 'Mark Resolved'}
										</Button>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</Card>
		</div>
	);
}
