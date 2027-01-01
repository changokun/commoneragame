import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Alert, AlertDescription } from "../components/ui/alert";
import { ArrowLeft, ChevronUp, HelpCircle, Loader2, RotateCcw } from "lucide-react";
import { Label } from "../components/ui/label";
import { Slider } from "../components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "../components/ui/tooltip";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { playerFetch } from "../services/auth";
import { createSimpleGame } from "../services/game";
import { gameTrackingFields } from "../services/tracking";
import { loadTopicGroups, type TopicGroup } from "../services/topics";
import { CURRENT_GAME_KEY, DIFFICULTY_LABELS } from "../constants";
// The games-created counter lives with the rest of local storage (services/storage.ts)
import { getGamesCreatedCount, incrementGamesCreatedCount } from "../services/storage";
import { ResumeGameButton } from "../components/ResumeGameButton";
import { Preset, MistakeMode, DEFAULT_MISTAKE_MODE, type GameState } from "../types";
import { getApiUrl } from "../config";
import { changedFromPreset, DEFAULT_DIFFICULTY_RANGE, difficultyRangeLabel, MIN_EVENTS_TO_PLAY, openDates, settingsFromGame, settingsFromPreset } from "../game/presets";
import { describeMaxRacers, maxRacers } from "../game/race";
import { GameModeChoice } from "../components/GameModeChoice";
import { CompositeDateInput } from "../components/CompositeDateInput";
import { PlayersSetup, type PlayersMode } from "../components/PlayersSetup";
import { filledSeats, newSeat, seatProblem, seatsForApi, withHost, type SeatDraft, type SeatProblem } from "../game/seats";
import { useAccount } from "../services/account";
import { getGuestName } from "../services/auth";
import { becomeGuest, changeSettings } from "../services/multiplayer";


type GameMode = "competitive" | "collaborative" | null;
type DeviceMode = "single" | "multiple" | null;
type PlayerType = "justMe" | "multiple" | null;

interface FormData {
	gameMode: GameMode;
	playerType: PlayerType;
	deviceMode: DeviceMode;
	// maxEvents: number;
	strikeLimit: number;
	mistakeMode: MistakeMode;
	targetScore: number;
	beginningFrom: string;
	beginningFromNumber: string;
	beginningFromSuffix: string;
	upThrough: string;
	upThroughNumber: string;
	upThroughSuffix: string;
	filterTags: string[];
	difficultyRange: [number, number];
}


/**
 * The form before any preset is applied. The settings that presets don't
 * touch (lives, target) go back to these values whenever a
 * preset is picked or the player resets to it.
 */
const INITIAL_FORM_DATA: FormData = {
		gameMode: 'collaborative',
		playerType: 'justMe',
		deviceMode: 'single',
		// maxEvents: 30,
		strikeLimit: 3,
		mistakeMode: DEFAULT_MISTAKE_MODE,
		targetScore: 10,
		beginningFrom: "2000 BCE",
		beginningFromNumber: "2000",
		beginningFromSuffix: "BCE",
		upThrough: `${new Date().getFullYear()} CE`,
		upThroughNumber: String(new Date().getFullYear()),
		upThroughSuffix: "CE",
		filterTags: [],
		difficultyRange: DEFAULT_DIFFICULTY_RANGE,
};

/**
 * The game settings a preset produces: the defaults, plus what the preset
 * fills in (dates, difficulty, topics, and a mistake mode if it pins one).
 */
function presetFormData(preset: Preset): Pick<FormData, "strikeLimit" | "targetScore" | "difficultyRange" | "beginningFromNumber" | "beginningFromSuffix" | "upThroughNumber" | "upThroughSuffix" | "filterTags" | "mistakeMode"> {
	return {
		strikeLimit: INITIAL_FORM_DATA.strikeLimit,
		targetScore: INITIAL_FORM_DATA.targetScore,
		...settingsFromPreset(preset),
	};
}

/**
 * The players of the last shared game, offered again for the next one, so a
 * group can play several games without new codes. A module variable, not
 * localStorage: it holds other players' sign-in tokens, which mustn't stay
 * behind on this device. Reloading or closing the page forgets them.
 */
let lastSeats: SeatDraft[] | null = null;

interface NewGamePageProps {
	/**
	 * A game in its waiting list, to change its settings (GameSettingsPage).
	 * Left out on /new-game. The form is filled from it once, at the start.
	 */
	editing?: GameState;
}

/** The form as it opens for a game that exists already. */
function gameFormData(game: GameState): FormData {
	return { ...INITIAL_FORM_DATA, playerType: "multiple", deviceMode: "multiple", gameMode: game.gameMode, ...settingsFromGame(game) };
}

/**
 * NewGamePage (/new-game): who plays, and the settings of the game. With
 * `editing`, only the settings, saved to that game.
 */
export function NewGamePage({ editing }: NewGamePageProps) {
	const navigate = useNavigate();
	// The function form of useState: it runs only for the first render.
	const [formData, setFormData] = useState<FormData>(() =>
		editing ? gameFormData(editing)
		: lastSeats ? { ...INITIAL_FORM_DATA, playerType: "multiple" } : INITIAL_FORM_DATA,
	);

	// The players of a shared game. `seats` is derived from what's in state, so
	// the signed-in player's row follows their account (rename, sign-out).
	const account = useAccount();
	const [seatDrafts, setSeatDrafts] = useState<SeatDraft[]>(lastSeats ?? []);
	const seats = withHost(seatDrafts, account);
	// A guest keeps the name they used last.
	const [guestName, setGuestName] = useState(() => getGuestName() ?? "");
	const [playersProblem, setPlayersProblem] = useState<SeatProblem | null>(null);

	const [isSubmitting, setIsSubmitting] = useState(false);
	const [selectedPreset, setSelectedPreset] = useState<string>();
	const [error, setError] = useState<string | null>(null);
	const [availableEvents, setAvailableEvents] = useState<number | null>(null);
	// How many different years those have: what a competitive game can use.
	const [availableYears, setAvailableYears] = useState<number | null>(null);
	const [isFetchingEvents, setIsFetchingEvents] = useState(false);
	const [tags, setTags] = useState<TopicGroup[] | null>(null);

	const [presets, setPresets] = useState<Preset[]>([]);
	const [isLoadingPresets, setIsLoadingPresets] = useState(true);

	// Track how many games the user has created to simplify experience for new users
	const [gamesCreatedCount, setGamesCreatedCount] = useState<number>(0);

	// Controls whether new users see the full form or the simple intro
	const [showFullForm, setShowFullForm] = useState<boolean>(Boolean(editing));

	// useEffect: load the games-created count once, on mount
	useEffect(() => {
		setGamesCreatedCount(getGamesCreatedCount());
	}, []);

	useEffect(() => {
		const fetchPresets = async () => {
			try {
				setIsLoadingPresets(true)
				const apiUrl = getApiUrl();
				const response = await fetch(`${apiUrl}/presets`);
				// openDates: an empty date means no limit; the form needs real ones.
				const data: Preset[] = (await response.json()).map((preset: Preset) => ({ ...preset, ...openDates(preset) }));
				// console.log('data', data)
				setPresets(data);
				if (editing) {
					// The form already has the game's own settings; only say which
					// preset they came from, if any.
					setSelectedPreset(data.find((p) => p.name === editing.preset)?.name);
					return;
				}
				// todo look at browser language, ip location, or just ask? then make the default preset match their continent?
				// Admins choose the default on /admin/presets.
				const defaultPreset = data.find(p => p.isDefault) ?? data[0];
				if (defaultPreset) {
					setSelectedPreset(defaultPreset.name);
	
					// Functional update (prev => ...): this runs after an await, so the
					// formData captured when the effect started may be stale.
					setFormData(prev => ({ ...prev, ...presetFormData(defaultPreset) }));
				}
			} catch (err) {
				console.error('Failed to fetch presets:', err);
			} finally {
				setIsLoadingPresets(false)
			}
		};
		fetchPresets();
	}, []);

	// Combine number and suffix into full date strings for API submission
	// This useEffect automatically updates beginningFrom and upThrough whenever
	// their number or suffix components change
	useEffect(() => {
		// Combine beginningFrom number and suffix
		const newBeginningFrom = `${formData.beginningFromNumber} ${formData.beginningFromSuffix}`.trim()

		// Combine upThrough number and suffix
		const newUpThrough = `${formData.upThroughNumber} ${formData.upThroughSuffix}`.trim()

		// Only update if the combined values have changed
		if (newBeginningFrom !== formData.beginningFrom || newUpThrough !== formData.upThrough) {
			setFormData((prev) => ({
				...prev,
				beginningFrom: newBeginningFrom,
				upThrough: newUpThrough,
			}));
		}
	}, [
		formData.beginningFromNumber,
		formData.beginningFromSuffix,
		formData.upThroughNumber,
		formData.upThroughSuffix,
		formData.beginningFrom,
		formData.upThrough,
	]);

	// useEffect: load the topic buttons once, on mount. Topics without any
	// published events are already left out (see services/topics.ts).
	useEffect(() => {
		loadTopicGroups()
			.then(setTags)
			.catch((err) => console.error('Failed to fetch tags:', err));
	}, []);

	const playersMode: PlayersMode = formData.playerType !== "multiple" ? "alone"
		: formData.deviceMode === "multiple" ? "devices" : "shared";

	// Nobody to play against? The choice itself stays in the form, for when they
	// switch back.
	const gameMode = playersMode !== "alone" ? formData.gameMode : "collaborative";
	const isCompetitive = gameMode === "competitive";
	const maxPlayers = isCompetitive && availableYears !== null ? maxRacers(availableYears, formData) : undefined;
	const canStart = !isSubmitting && (availableEvents ?? 0) >= MIN_EVENTS_TO_PLAY && !(maxPlayers !== undefined && maxPlayers < 2);
	const modeChoice = (
		<GameModeChoice
			mode={gameMode ?? "collaborative"}
			onModeChange={(mode) => setFormData({ ...formData, gameMode: mode })}
			maxPlayers={maxPlayers}
		/>
	);

	/** "Just me", several players on this device, or each on their own. */
	const handlePlayersModeChange = (mode: PlayersMode) => {
		setFormData({
			...formData,
			playerType: mode === "alone" ? "justMe" : "multiple",
			deviceMode: mode === "devices" ? "multiple" : "single",
		});
		// The first time: the signed-in player, if any, and room for a friend.
		// Switching to "Just me" and back keeps the names.
		if (mode === "shared" && seats.length === 0) {
			setSeatDrafts([newSeat(account ? { isHost: true, name: account.username } : {}), newSeat()]);
		}
		setPlayersProblem(null);
		setError(null);
	};

	const handleSeatsChange = (newSeats: SeatDraft[]) => {
		setSeatDrafts(newSeats);
		setPlayersProblem(null); // it was about the list as it was
	};

	const handlePresetSelect = (presetName: string) => {
		const preset = presets.find((p) => p.name === presetName);
		if (preset) {
			setSelectedPreset(presetName)
			// Picking a preset is "start from this": every game setting goes back
			// to what the preset produces, edits included. The start button then
			// reads the preset's name again, so the player can see it happened.
			setFormData({ ...formData, ...presetFormData(preset) });
		} else {
			console.error('I don’t know a preset named ' + preset)
		}
	};

	// useMemo: the settings the selected preset produces, recomputed only when
	// the preset (or the preset list) changes. null until presets load.
	const presetSetup = useMemo(() => {
		const preset = presets.find((p) => p.name === selectedPreset);
		return preset ? presetFormData(preset) : null;
	}, [presets, selectedPreset]);

	// Derived value, not state: true when the player changed any setting away
	// from the preset's. It decides the start button's label, so the label
	// always says what will actually be played.
	const isChangedFromPreset = presetSetup ? changedFromPreset(formData, presetSetup) : false;

	/** Put the selected preset's settings back, dropping the player's edits. */
	const resetToPreset = () => {
		if (presetSetup) setFormData({ ...formData, ...presetSetup });
	};

	/**
	 * Close Detailed Start. Edits are dropped, because hidden settings that
	 * still applied would make the next game look broken.
	 */
	const hideDetails = () => {
		resetToPreset();
		setShowFullForm(false);
	};

	// The one start button's label: the preset's name while nothing changed.
	// On several devices the game doesn't start yet, so the button names what comes next.
	const inviteLabel = playersMode === "devices" ? "Get the invite link" : null;
	const lobbyAddress = `/join-game/${editing?.inviteHash}`; // only used while editing
	const startLabel = editing ? "Save settings" : inviteLabel ?? (isChangedFromPreset || !selectedPreset ? "Play custom game" : `Play ${selectedPreset}`);

	const toggleTag = (tagId: string) => {
		const newFilterTags = formData.filterTags.includes(tagId)
			? formData.filterTags.filter(id => id !== tagId)  // Remove if exists
			: [...formData.filterTags, tagId];                // Add if not exists
		setFormData({ ...formData, filterTags: newFilterTags });
	};

	// Fetch available events when history settings change
	useEffect(() => {
		const fetchAvailableEvents = async () => {
			setIsFetchingEvents(true);
			try {
				const apiUrl = getApiUrl();

				const response = await fetch(`${apiUrl}/stack`, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						from: formData.beginningFrom,
						to: formData.upThrough,
						filterTags: formData.filterTags,
						difficultyMin: formData.difficultyRange[0],
						difficultyMax: formData.difficultyRange[1],
						includeYears: true
					}),
				});
				const data = await response.json();

				if (response.ok) {
					setAvailableEvents(data.count || 0);
					setAvailableYears(data.years ?? null);
				}
			} catch (err) {
				console.error("Failed to fetch available events:", err);
			} finally {
				setIsFetchingEvents(false);
			}
		};

		// Debounce the API call
		const timeoutId = setTimeout(fetchAvailableEvents, 500);
		return () => clearTimeout(timeoutId);
	}, [
		formData.beginningFrom,
		formData.upThrough,
		formData.filterTags,
		formData.difficultyRange
	]);

	/**
	 * startSimpleGame - Creates a new game with beginner-friendly default settings
	 * Uses the game service to handle the API call, then updates local state and navigates
	 * This provides the "Show me how to play" quick start option for new users
	 */
	const startSimpleGame = async () => {
		setIsSubmitting(true);
		setError(null);

		try {
			// Use the game service to create a simple game with default settings
			const data = await createSimpleGame();

			// Store game ID in localStorage
			// UNNEC localStorage.setItem(CURRENT_GAME_KEY, data._id);

			// Increment and store games created count
			const newCount = incrementGamesCreatedCount();
			setGamesCreatedCount(newCount);

			navigate(`/play/${data._id}`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Server is not available. Please try again later.");
			setIsSubmitting(false);
		}
	};

	const handleSubmit = async () => {
		if (!formData.gameMode || !formData.playerType) {
			setError("Please complete all questions");
			return;
		}

		if (formData.playerType === "multiple" && !formData.deviceMode) {
			setError("Please complete all questions");
			return;
		}

		// The settings as the API takes them, for a new game and for a changed one.
		const settings = {
			strikeLimit: formData.strikeLimit,
			mistakeMode: formData.mistakeMode,
			targetScore: formData.targetScore,
			beginningFrom: formData.beginningFrom,
			upThrough: formData.upThrough,
			filterTags: formData.filterTags,
			difficultyMin: formData.difficultyRange[0],
			difficultyMax: formData.difficultyRange[1],
			// Usage tracking: timezone, admin-browser flag, and the preset's
			// name only if the game is exactly that preset (not edited)
			...gameTrackingFields(isChangedFromPreset ? undefined : selectedPreset),
		};

		if (editing) {
			setIsSubmitting(true);
			setError(null);
			try {
				await changeSettings(editing._id, { ...settings, gameMode });
				navigate(lobbyAddress);
			} catch (err) {
				setError((err as Error).message);
				setIsSubmitting(false);
			}
			return;
		}

		const isShared = playersMode === "shared";
		const isOnDevices = playersMode === "devices";
		let problem = isShared ? seatProblem(seats) : null;
		// On their own devices, the waiting list keeps too many players out.
		if (isShared && !problem && maxPlayers !== undefined && filledSeats(seats).length > maxPlayers) {
			problem = { message: `${describeMaxRacers(maxPlayers)} You have ${filledSeats(seats).length}.` };
		}
		if (isOnDevices && !account && guestName.trim().length < 2) problem = { message: "Please type a name of at least 2 characters." };
		setPlayersProblem(problem);
		if (problem) return;

		setIsSubmitting(true);
		setError(null);

		try {
			const apiUrl = getApiUrl();

			// playerFetch gets (or creates) the player's token and adds it. The
			// body is built from the player id, so a retry after a rejected token
			// names the NEW player (see services/auth.ts).
			const response = await playerFetch(`${apiUrl}/games`, (playerId) => ({
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					playerId,
					gameMode,
					deviceMode: formData.deviceMode,
					// undefined (one player) is left out of the JSON
					seats: isShared ? seatsForApi(seats) : undefined,
					hostName: isOnDevices && !account ? guestName.trim() : undefined,
					// maxEvents: formData.maxEvents,
					...settings,
				}),
			}));

			const data = await response.json();

			if (!response.ok) {
				const message = data.message || data.error || "Failed to create game. Please try again.";
				// `seat` says which player it's about, counted in the list we sent.
				if (data.seat !== undefined) setPlayersProblem({ message, seatId: filledSeats(seats)[data.seat]?.id });
				else if (data.code === "PLAYERS_PROBLEM") setPlayersProblem({ message });
				else setError(message);
				setIsSubmitting(false);
				return;
			}

			lastSeats = isShared ? filledSeats(seats) : null;

			// Increment games created counter after successful game creation
			// This tracks user experience to simplify UI for new users
			setGamesCreatedCount(incrementGamesCreatedCount());

			if (isOnDevices) {
				becomeGuest(data.you); // without an account, the API made a guest of us
				navigate(`/join-game/${data.inviteHash}`);
				return;
			}
			navigate(`/play/${data._id}`);
		} catch (err) {
			setError("Server is not available. Please try again later.");
			setIsSubmitting(false);
		}
	};

	const allQuestionsAnswered =
		formData.gameMode &&
		formData.playerType &&
		formData.deviceMode;

	const difficultyLabel = difficultyRangeLabel(formData.difficultyRange);


					// console.log('formDataformDataformDataformData', formData.filterTags)
					// console.log('tagstagstgas', tags)
					// console.log('formData', formData)

	return (
		<TooltipProvider>
			<div className="max-w-2xl mx-auto w-full space-y-6">

				<div className="space-y-2">
					<h1 className="text-3xl font-bold">{editing ? "Change the game settings" : "Create New Game"}</h1>
					{editing && <p className="text-muted-foreground">The invite link and the players stay the same.</p>}
				</div>

				{/* Everything about starting another game, or who plays it, is left out
				    while editing. <>...</> groups elements without adding one. */}
				{!editing && <>

				{/* Show me how to play button - always visible */}
				<Button onClick={startSimpleGame} size="lg" disabled={isSubmitting} className="w-full sm:w-auto">
					{isSubmitting ? (
						<>
							<Loader2 className="mr-2 h-4 w-4 animate-spin" />
							Starting...
						</>
					) : (
						"Show me how to play"
					)}
				</Button>

				{/* Resume Game Button - appears if user has a game in progress */}
				<ResumeGameButton />
				</>}

				{/* Quick start section with preset selector */}
				<Card className="p-6 space-y-4">

					{!editing && <PlayersSetup
						mode={playersMode}
						onModeChange={handlePlayersModeChange}
						guestName={guestName}
						onGuestNameChange={(name) => { setGuestName(name); setPlayersProblem(null); }}
						seats={seats}
						onSeatsChange={handleSeatsChange}
						account={account}
						problem={playersProblem}
						modeChoice={modeChoice}
					/>}
					{editing && modeChoice}

					<div className="space-y-2">
						<Label className="text-lg font-semibold">{editing ? "Ready-made game" : "Quick Start"}</Label>
						{/* flex-wrap: on a phone, a long button goes below the list instead of off the card */}
						<div className="flex flex-wrap gap-2">
							{/* ?? "": tells Select that nothing is chosen, so it shows the placeholder */}
							<Select value={selectedPreset ?? ""} onValueChange={handlePresetSelect}>
								<SelectTrigger className="flex-1 min-w-48">
									<SelectValue placeholder={isLoadingPresets ? "Loading Topics…" : editing ? "Custom game" : "Select a topic"} />
								</SelectTrigger>
								<SelectContent>
									{presets.map((preset) => (
										<SelectItem key={preset.name} value={preset.name}>
											{preset.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{ ! showFullForm && (
								<Button
									onClick={handleSubmit}
									disabled={!canStart}
									size="lg"
								>
									{isSubmitting ? (
										<>
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
											Loading...
										</>
									) : (
										inviteLabel ?? (selectedPreset ? `Play ${selectedPreset}` : "Play")
									)}
								</Button>
							)}
						</div>
					</div>

					{/* With the details open, it's shown next to the start button there. */}
					{!showFullForm && error && (
						<Alert variant="destructive">
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					)}

					{/* While editing, the settings are always open. */}
					{!editing && <div className="space-y-2">
						<div className="flex items-center justify-between gap-2">
							<Label className="text-lg font-semibold">Detailed Start</Label>
							{/* aria-expanded / aria-controls: tell screen readers this
							    button shows and hides the setup form below. */}
							{showFullForm && (
								<Button variant="ghost" size="sm" onClick={hideDetails} aria-expanded="true" aria-controls="detailed-start">
									<ChevronUp aria-hidden="true" />
									{isChangedFromPreset ? "Discard changes and hide details" : "Hide details"}
								</Button>
							)}
						</div>
						{!showFullForm && (
							<Button variant="outline" onClick={() => setShowFullForm(true)} size="lg" className="block" aria-expanded="false" aria-controls="detailed-start">
								I want to explore the game setup
							</Button>
						)}
					</div>}

					{showFullForm && (
					<div id="detailed-start" className="space-y-6">
						{formData.playerType && (
							<>

								<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
									{/* Target Score Slider - Play until score is reached */}
									<div className="space-y-2">
										<Label className="flex items-center gap-1">
											{isCompetitive ? `Play until somebody has ${formData.targetScore} points` : `Play until ${formData.targetScore} events in a timeline`}
											<Tooltip>
												<TooltipTrigger asChild>
													<button type="button" aria-label="Help" className="inline-flex p-1 -m-1 rounded-sm cursor-help">
														<HelpCircle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
													</button>
												</TooltipTrigger>
												<TooltipContent>
													{isCompetitive
														? `Every card you place is a point. When somebody has ${formData.targetScore}, the round is finished, so everybody gets equally many turns.`
														: `The game is won when the timeline has ${formData.targetScore} events.`}
												</TooltipContent>
											</Tooltip>
										</Label>
										<Slider
											min={5}
											max={25}
											step={5}
											value={[formData.targetScore]}
											onValueChange={(value) =>
												setFormData({ ...formData, targetScore: value[0] })
											}
										/>
									</div>

									{/* Difficulty Range Slider */}
									<div className="space-y-2">
										<Label className="flex items-center gap-1">
											Event Difficulty: {difficultyLabel}
											<Tooltip>
												<TooltipTrigger asChild>
													<button type="button" aria-label="Help" className="inline-flex p-1 -m-1 rounded-sm cursor-help">
														<HelpCircle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
													</button>
												</TooltipTrigger>
												<TooltipContent>
													Filter events by difficulty level. Only events within this range will be included.
												</TooltipContent>
											</Tooltip>
										</Label>
										<Slider
											min={1}
											max={5}
											step={1}
											value={formData.difficultyRange}
											onValueChange={(value) =>
												setFormData({ ...formData, difficultyRange: value as [number, number] })
											}
										/>
										<div className="flex justify-between text-xs text-muted-foreground px-1">
											{Array.from({ length: 5 }, (_, i) => (
												<span key={i} className={formData.difficultyRange[0] <= i + 1 && i + 1 <= formData.difficultyRange[1] ? "font-bold text-primary" : ""}>
													{DIFFICULTY_LABELS[i + 1 as keyof typeof DIFFICULTY_LABELS]}
												</span>
											))}
										</div>
									</div>

									{/* Event Count Slider
								<div className="space-y-2">
									<Label>{formData.maxEvents} Events in the draw pile
										<Tooltip>
											<TooltipTrigger asChild>
												<button type="button" aria-label="Help" className="inline-flex p-1 -m-1 rounded-sm cursor-help">
													<HelpCircle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
												</button>
											</TooltipTrigger>
											<TooltipContent>
												The game will end in defeat for all players if the draw pile is exhausted.
											</TooltipContent>
										</Tooltip>
									</Label>
									<Slider
										min={10}
										max={100}
										step={5}
										value={[formData.maxEvents]}
										onValueChange={(value) =>
											setFormData({ ...formData, maxEvents: value[0] })
										}
									/>
								</div> */}

									{/* Error Limit */}
									<div className="space-y-2">
										<Label>Lives
											<Tooltip>
												<TooltipTrigger asChild>
													<button type="button" aria-label="Help" className="inline-flex p-1 -m-1 rounded-sm cursor-help">
														<HelpCircle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
													</button>
												</TooltipTrigger>
												<TooltipContent>
													{isCompetitive ? "How many mistakes take a player out of the game." : "How many mistakes end the game."} Shown as hearts while you play.
												</TooltipContent>
											</Tooltip>
										</Label>
										<Select
											value={formData.strikeLimit.toString()}
											onValueChange={(value) =>
												setFormData({ ...formData, strikeLimit: parseInt(value) })
											}
										>
											<SelectTrigger>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="1">1 (Any mistake {isCompetitive ? "and you’re out" : "ends the game"})</SelectItem>
												<SelectItem value="2">2</SelectItem>
												<SelectItem value="3">3</SelectItem>
												<SelectItem value="5">5</SelectItem>
												<SelectItem value="8">8</SelectItem>
												<SelectItem value="13">13</SelectItem>
											</SelectContent>
										</Select>
									</div>

									{/* Mistakes: permanent (default) or fixable. RadioGroup is the Radix
									    radio primitive: arrow keys move between options, and each
									    option is a labelled radio for screen readers. */}
									<div className="space-y-2">
										<Label id="mistake-mode-label">Mistakes</Label>
										<RadioGroup
											aria-labelledby="mistake-mode-label"
											value={formData.mistakeMode}
											onValueChange={(value) => setFormData({ ...formData, mistakeMode: value as MistakeMode })}
											className="gap-3"
										>
											{/* border-muted-foreground on each item: the theme's --input border is
											    transparent, which would make an unchecked radio invisible. */}
											<div className="flex items-start gap-2">
												<RadioGroupItem value="permanent" id="mistakes-permanent" className="mt-0.5 border-muted-foreground" />
												<Label htmlFor="mistakes-permanent" className="block font-normal">
													<span className="font-medium">Permanent</span>
													<span className="block text-sm text-muted-foreground">Every mistake costs a heart for good.</span>
												</Label>
											</div>
											<div className="flex items-start gap-2">
												<RadioGroupItem value="fixable" id="mistakes-fixable" className="mt-0.5 border-muted-foreground" />
												<Label htmlFor="mistakes-fixable" className="block font-normal">
													<span className="font-medium">Can be fixed</span>
													<span className="block text-sm text-muted-foreground">Place a missed card correctly later to win its hearts back.</span>
												</Label>
											</div>
										</RadioGroup>
									</div>

									{/* Beginning From - Composite input with number and suffix */}
									<div className="space-y-2">
										<Label>Beginning from</Label>
										<CompositeDateInput
											label="Beginning from"
											numberValue={formData.beginningFromNumber || ""}
											suffixValue={formData.beginningFromSuffix || ""}
											onNumberChange={(value) =>
												setFormData({ ...formData, beginningFromNumber: value })
											}
											onSuffixChange={(value) =>
												setFormData({ ...formData, beginningFromSuffix: value })
											}
											placeholder="4000"
										/>
									</div>

									{/* Up Through - Composite input with number and suffix */}
									<div className="space-y-2">
										<Label>Up through</Label>
										<CompositeDateInput
											label="Up through"
											numberValue={formData.upThroughNumber || ""}
											suffixValue={formData.upThroughSuffix || ""}
											onNumberChange={(value) =>
												setFormData({ ...formData, upThroughNumber: value })
											}
											onSuffixChange={(value) =>
												setFormData({ ...formData, upThroughSuffix: value })
											}
											placeholder="1254"
										/>
									</div>


								</div>

								{/* Tag Filters - Dynamic rendering from API, only topics that have events */}
								{tags && tags.map((tag) => (
									<div key={tag._id} className="space-y-2">
										<Label>{tag.name}</Label>
										<div className="flex flex-wrap gap-2">
											{tag.children?.map((childTag) => (
												// Badge asChild renders the chip's styles on a real <button>, so
												// topics can be reached by keyboard; aria-pressed tells screen
												// readers whether each one is selected.
												<Badge
													key={childTag._id}
													asChild
													variant={
														formData.filterTags?.includes(childTag._id)
															? "default"
															: "outline"
													}
													className="cursor-pointer"
												>
													<button
														type="button"
														aria-pressed={formData.filterTags?.includes(childTag._id) ?? false}
														onClick={() => toggleTag(childTag._id)}
													>
														{childTag.name}
													</button>
												</Badge>
											))}
										</div>
									</div>
								))}

								{/* Available Events Info */}
								<div className="bg-muted p-3 rounded-lg">
									<p className="text-sm font-medium">
										{isFetchingEvents ? (
											"Checking available events..."
										) : availableEvents !== null ? (
											`Available events with these filters: ${availableEvents}`
										) : (
											"Enter filter criteria to see available events"
										)}
										{availableEvents != null && availableEvents < MIN_EVENTS_TO_PLAY && (
											<span className="ml-2 text-red-800">Not enough. Try adding Topics, expanding difficulty, or the time range</span>
										)}
									</p>
									{/* Also here, because these settings decide it. */}
									{maxPlayers !== undefined && <p className="mt-1 text-sm">{describeMaxRacers(maxPlayers)}</p>}
								</div>

								
							</>
						)}

						{error && (
							<Alert variant="destructive">
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}

						{allQuestionsAnswered && (
							<div className="flex flex-wrap items-center justify-end gap-2">
								{editing && <Button asChild variant="ghost"><Link to={lobbyAddress}>Back without saving</Link></Button>}
								{/* Only offered once something changed: puts the preset's
								    settings back, so the button reads the preset's name again. */}
								{isChangedFromPreset && (
									<Button variant="link" onClick={resetToPreset}>
										<RotateCcw aria-hidden="true" />
										Reset to {selectedPreset}
									</Button>
								)}
								<Button
									onClick={handleSubmit}
									disabled={!canStart}
									size="lg"
								>
									{isSubmitting ? (
										<>
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
											{editing ? "Saving..." : "Creating..."}
										</>
									) : (
										startLabel
									)}
								</Button>
							</div>
						)}
					</div>
				)}


				</Card>


			</div>
		</TooltipProvider>
	);
}
