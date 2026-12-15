import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Alert, AlertDescription } from "../components/ui/alert";
import { ArrowLeft, ChevronUp, HelpCircle, Loader2, RotateCcw, X } from "lucide-react";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Slider } from "../components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "../components/ui/tooltip";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { ensureAuth, getToken } from "../services/auth";
import { createSimpleGame, incrementGamesCreatedCount } from "../services/game";
import { gameTrackingFields } from "../services/tracking";
import { GAMES_CREATED_COUNT_KEY, CURRENT_GAME_KEY, DIFFICULTY_LABELS } from "../constants";
import { ResumeGameButton } from "../components/ResumeGameButton";
import { Preset, MistakeMode, DEFAULT_MISTAKE_MODE } from "../types";
import { getApiUrl } from "../config";
import { changedFromPreset, settingsFromPreset } from "../game/presets";


type GameMode = "competitive" | "collaborative" | null;
type DeviceMode = "single" | "multiple" | null;
type PlayerType = "justMe" | "multiple" | null;

interface FormData {
	gameMode: GameMode;
	playerType: PlayerType;
	deviceMode: DeviceMode;
	playerNames: string[];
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


// Time suffix options for composite date inputs
const TIME_SUFFIX_OPTIONS = [
	"billion years ago",
	"million years ago",
	"thousand years ago",
	"years ago",
	"BCE",
	"CE",
];

/**
 * CompositeDateInput - A component that combines a numeric input with a time suffix dropdown
 * This allows users to enter dates like "42 million years ago" as separate number and suffix
 * which are then combined into a single string value for API submission
 * 
 * @param numberValue - The numeric part of the date (e.g., "42")
 * @param suffixValue - The suffix part of the date (e.g., "million years ago")
 * @param onNumberChange - Callback when the number input changes
 * @param onSuffixChange - Callback when the suffix dropdown changes
 * @param placeholder - Placeholder text for the number input
 */
function CompositeDateInput({
	numberValue,
	suffixValue,
	onNumberChange,
	onSuffixChange,
	placeholder,
}: {
	numberValue: string;
	suffixValue: string;
	onNumberChange: (value: string) => void;
	onSuffixChange: (value: string) => void;
	placeholder?: string;
}) {
	return (
		<div className="flex gap-2">
			{/* Numeric input - only allows digits */}
			<Input
				type="text"
				value={numberValue}
				onChange={(e) => {
					// Only allow numeric input - remove all non-digit characters
					const value = e.target.value.replace(/\D/g, '');
					onNumberChange(value);
				}}
				placeholder={placeholder}
				className="flex-1"
			/>
			{/* Suffix dropdown */}
			<Select value={suffixValue} onValueChange={onSuffixChange}>
				<SelectTrigger className="w-48">
					<SelectValue placeholder="Select suffix" />
				</SelectTrigger>
				<SelectContent>
					{TIME_SUFFIX_OPTIONS.map((suffix) => (
						<SelectItem key={suffix} value={suffix}>
							{suffix}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

/**
 * The form before any preset is applied. The settings that presets don't
 * touch (lives, target, difficulty) go back to these values whenever a
 * preset is picked or the player resets to it.
 */
const INITIAL_FORM_DATA: FormData = {
		gameMode: 'collaborative',
		playerType: 'justMe',
		deviceMode: 'single',
		playerNames: [""],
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
		difficultyRange: [2, 3],
};

/**
 * The game settings a preset produces: the defaults, plus what the preset
 * fills in (dates, topics, and a mistake mode if it pins one).
 */
function presetFormData(preset: Preset): Pick<FormData, "strikeLimit" | "targetScore" | "difficultyRange" | "beginningFromNumber" | "beginningFromSuffix" | "upThroughNumber" | "upThroughSuffix" | "filterTags" | "mistakeMode"> {
	return {
		strikeLimit: INITIAL_FORM_DATA.strikeLimit,
		targetScore: INITIAL_FORM_DATA.targetScore,
		difficultyRange: INITIAL_FORM_DATA.difficultyRange,
		...settingsFromPreset(preset),
	};
}

export function NewGamePage() {
	const navigate = useNavigate();
	const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);

	const [isSubmitting, setIsSubmitting] = useState(false);
	const [selectedPreset, setSelectedPreset] = useState<string>();
	const [error, setError] = useState<string | null>(null);
	const [availableEvents, setAvailableEvents] = useState<number | null>(null);
	const [isFetchingEvents, setIsFetchingEvents] = useState(false);
	const [tags, setTags] = useState<object | null>(null);

	const [presets, setPresets] = useState<Preset[]>([]);
	const [isLoadingPresets, setIsLoadingPresets] = useState(true);

	// Track how many games the user has created to simplify experience for new users
	const [gamesCreatedCount, setGamesCreatedCount] = useState<number>(0);

	// Controls whether new users see the full form or the simple intro
	const [showFullForm, setShowFullForm] = useState<boolean>(false);

	// Load games created count from localStorage on component mount
	useEffect(() => {
		const savedCount = localStorage.getItem(GAMES_CREATED_COUNT_KEY);
		if (savedCount !== null) {
			setGamesCreatedCount(parseInt(savedCount, 10));
		}
	}, []);

	useEffect(() => {
		const fetchPresets = async () => {
			try {
				setIsLoadingPresets(true)
				const apiUrl = getApiUrl();
				const response = await fetch(`${apiUrl}/presets`);
				const data = await response.json();
				// if upThrough is empty, that means up thru today, so fill that in live now for best win
				data.map(preset => {preset.upThrough = preset.upThrough || String(new Date().getFullYear()) + ' CE'})
				// if beginningFrom is empty, that means from before the universe. Filling it in here because the other one is done here, and it could be argued to be a view-layer thing.
				data.map(preset => {preset.beginningFrom = preset.beginningFrom || '13.8 billion years ago'})
				// console.log('data', data)
				setPresets(data);
				// todo look at browser language, ip location, or just ask? then make the default preset match their continent?
				const defaultPreset = data.find(p => p.name === 'European History');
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

	useEffect(() => {
		const fetchTags = async () => {
			try {
				const apiUrl = getApiUrl();

				// Fetch top-level tags
				const response = await fetch(`${apiUrl}/tags`);
				const data = await response.json();
				// console.log('API tags data:', data);

				// Fetch children for each tag in parallel
				const tagsWithChildren = await Promise.all(
					data.map(async (tag) => {
						const childrenResponse = await fetch(`${apiUrl}/tags/${tag._id}/children`);
						const children = await childrenResponse.json();
						return { ...tag, children };
					})
				);

				// console.log('Tags with children:', tagsWithChildren);
				setTags(tagsWithChildren);
			} catch (err) {
				console.error('Failed to fetch tags:', err);
			}
		};
		fetchTags();
	}, []);

	const handleGameModeSelect = (mode: GameMode) => {
		setFormData({ ...formData, gameMode: mode });
		setError(null);
	};

	const handlePlayerTypeSelect = (playerType: PlayerType) => {
		if (playerType === 'justMe') {
			setFormData({ ...formData, playerType, deviceMode: 'single', playerNames: [""] });
		} else {
			setFormData({ ...formData, playerType, deviceMode: null, playerNames: [""] });
		}
		setError(null);
	};

	const handleDeviceModeSelect = (mode: DeviceMode) => {
		setFormData({ ...formData, deviceMode: mode });
		setError(null);
	};

	const handlePlayerNameChange = (index: number, value: string) => {
		const newPlayerNames = [...formData.playerNames];
		newPlayerNames[index] = value;

		if (index === newPlayerNames.length - 1 && value.trim() && newPlayerNames.length < 20) {
			newPlayerNames.push("");
		}

		setFormData({ ...formData, playerNames: newPlayerNames });
	};

	const handleRemovePlayer = (index: number) => {
		const newPlayerNames = formData.playerNames.filter((_, i) => i !== index);
		if (newPlayerNames.length === 0) {
			newPlayerNames.push("");
		}
		setFormData({ ...formData, playerNames: newPlayerNames });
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
	const startLabel = isChangedFromPreset || !selectedPreset ? "Play custom game" : `Play ${selectedPreset}`;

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
						difficultyMax: formData.difficultyRange[1]
					}),
				});
				const data = await response.json();

				if (response.ok) {
					setAvailableEvents(data.count || 0);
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

		// Validate player names for single device with multiple players
		if (formData.playerType === "multiple" && formData.deviceMode === "single") {
			const filledNames = formData.playerNames.filter(name => name.trim());
			if (filledNames.length < 2) {
				setError("Please enter at least 2 player names");
				return;
			}
		}

		setIsSubmitting(true);
		setError(null);

		try {
			// Ensure we have authentication credentials (get or create anonymous token)
			const playerId = await ensureAuth();

			const apiUrl = getApiUrl();

			const playerNames = formData.playerType === "justMe"
				? []
				: formData.playerNames.filter(name => name.trim());

			const response = await fetch(`${apiUrl}/games`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"Authorization": `Bearer ${getToken()}`,
				},
				body: JSON.stringify({
					playerId,
					gameMode: formData.gameMode,
					deviceMode: formData.deviceMode,
					playerNames,
					// maxEvents: formData.maxEvents,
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
				}),
			});

			const data = await response.json();

			if (!response.ok) {
				setError(data.error || "Failed to create game. Please try again.");
				setIsSubmitting(false);
				return;
			}

			// Store game ID in localStorage
			// UNNEC localStorage.setItem(CURRENT_GAME_KEY, data._id);

			// Increment games created counter after successful game creation
			// This tracks user experience to simplify UI for new users
			const currentCount = parseInt(localStorage.getItem(GAMES_CREATED_COUNT_KEY) || "0", 10);
			const newCount = currentCount + 1;
			setGamesCreatedCount(newCount);
			localStorage.setItem(GAMES_CREATED_COUNT_KEY, newCount.toString());

			navigate(`/play/${data._id}`);
		} catch (err) {
			setError("Server is not available. Please try again later.");
			setIsSubmitting(false);
		}
	};

	const allQuestionsAnswered =
		formData.gameMode &&
		formData.playerType &&
		// (availableEvents && availableEvents >= 9) &&
		(formData.playerType === "justMe" ||
			(formData.deviceMode &&
				(formData.deviceMode === "multiple" ||
					formData.playerNames.filter(name => name.trim()).length >= 2)));

	const difficultyLabel = formData.difficultyRange[0] === formData.difficultyRange[1] ? DIFFICULTY_LABELS[formData.difficultyRange[0]] : `${DIFFICULTY_LABELS[formData.difficultyRange[0]]} to ${DIFFICULTY_LABELS[formData.difficultyRange[1]]}`


					// console.log('formDataformDataformDataformData', formData.filterTags)
					// console.log('tagstagstgas', tags)
					// console.log('formData', formData)

	return (
		<TooltipProvider>
			<div className="max-w-2xl mx-auto w-full space-y-6">

				<div className="space-y-2">
					<h1 className="text-3xl font-bold">Create New Game</h1>
				</div>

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

				{/* Quick start section with preset selector */}
				<Card className="p-6 space-y-4">

					<div className="space-y-2">
						<Label className="text-lg font-semibold">Quick Start</Label>
						<div className="flex gap-2">
							<Select value={selectedPreset} onValueChange={handlePresetSelect}>
								<SelectTrigger className="flex-1">
									<SelectValue placeholder={isLoadingPresets ? "Loading Topics…" : "Select a topic"} />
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
									disabled={isSubmitting || !availableEvents || availableEvents <= 9}
									size="lg"
								>
									{isSubmitting ? (
										<>
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
											Loading...
										</>
									) : (
										selectedPreset ? `Play ${selectedPreset}` : "Play"
									)}
								</Button>
							)}
						</div>
					</div>

					<div className="space-y-2">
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
					</div>

					{showFullForm && (
					<div id="detailed-start" className="space-y-6">
						{formData.playerType && (
							<>

							{false && (
								<Card className="p-6 space-y-4">
									<h2 className="text-xl font-semibold">
										Would you like to play competitively or&nbsp;collaboratively?
									</h2>

									<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
										<button
											onClick={() => handleGameModeSelect("competitive")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.gameMode === "competitive"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">Play to Win</h3>
											<p className="text-sm text-muted-foreground">
												First player to complete their timeline&nbsp;wins
											</p>
										</button>

										<button
											onClick={() => handleGameModeSelect("collaborative")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.gameMode === "collaborative"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">Play to Build</h3>
											<p className="text-sm text-muted-foreground">
												Work together with others to build a single&nbsp;timeline
											</p>
										</button>
									</div>
								</Card>
							)}

							{false && formData.gameMode && (
								<Card className="p-6 space-y-4">
									<h2 className="text-xl font-semibold">Who’s Playing?</h2>

									<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
										<button
											onClick={() => handlePlayerTypeSelect("justMe")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.playerType === "justMe"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">Just Me</h3>
											<p className="text-sm text-muted-foreground">
												Play by yourself
											</p>
										</button>

										<button
											onClick={() => handlePlayerTypeSelect("multiple")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.playerType === "multiple"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">Multiple Players</h3>
											<p className="text-sm text-muted-foreground">
												Playing with others
											</p>
										</button>
									</div>
								</Card>
							)}

							{false && formData.gameMode && formData.playerType === "multiple" && (
								<Card className="p-6 space-y-4">
									<h2 className="text-xl font-semibold">
										Do you want to play on only this device or have other players join on their own&nbsp;devices?
									</h2>

									<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
										<button
											onClick={() => handleDeviceModeSelect("single")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.deviceMode === "single"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">Only this Device</h3>
											<p className="text-sm text-muted-foreground">
												All players will share this screen and take&nbsp;turns
											</p>
										</button>

										<button
											onClick={() => handleDeviceModeSelect("multiple")}
											className={`p-6 border-2 rounded-lg text-left transition-all hover:border-primary ${formData.deviceMode === "multiple"
													? "border-primary bg-primary/5"
													: "border-border"
												}`}
										>
											<h3 className="font-semibold text-lg mb-2">They got their own devices</h3>
											<p className="text-sm text-muted-foreground">
												Players will join from their own&nbsp;devices
											</p>
										</button>
									</div>
								</Card>
							)}

							{false && formData.gameMode && formData.playerType === "multiple" && formData.deviceMode === "single" && (
								<Card className="p-6 space-y-4">
									<h2 className="text-xl font-semibold">Player Names</h2>
									<p className="text-sm text-muted-foreground">
										Enter player or team names (2-20&nbsp;players)
									</p>

									<div className="space-y-2">
										{formData.playerNames.map((name, index) => (
											<div key={index} className="flex gap-2">
												<Input
													type="text"
													placeholder={`Player ${index + 1}`}
													value={name}
													onChange={(e) => handlePlayerNameChange(index, e.target.value)}
													className="flex-1"
													maxLength={50}
												/>
												{formData.playerNames.length > 1 && (
													<Button
														type="button"
														variant="ghost"
														size="icon"
														onClick={() => handleRemovePlayer(index)}
														className="shrink-0"
													>
														<X className="h-4 w-4" />
													</Button>
												)}
											</div>
										))}
										{formData.playerNames.length >= 20 && (
											<p className="text-sm text-muted-foreground">
												Maximum 20 players reached
											</p>
										)}
									</div>
								</Card>
							)}

								<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
									{/* Target Score Slider - Play until score is reached */}
									<div className="space-y-2">
										<Label className="flex items-center gap-1">
											Play until {formData.targetScore} events in a timeline
											<Tooltip>
												<TooltipTrigger asChild>
													<button type="button" aria-label="Help" className="inline-flex p-1 -m-1 rounded-sm cursor-help">
														<HelpCircle className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
													</button>
												</TooltipTrigger>
												<TooltipContent>
													The winner will be the first player to reach a timeline with {formData.targetScore} events.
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
													How many mistakes end the game. Shown as hearts while you play.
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
												<SelectItem value="1">1 (Any mistake ends the game)</SelectItem>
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

								{/* Tag Filters - Dynamic rendering from API */}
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
										{availableEvents != null && availableEvents < 9 && (
											<span className="ml-2 text-red-800">Not enough. Try adding Topics, expanding difficulty, or the time range</span>
										)}
									</p>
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
									disabled={isSubmitting || !availableEvents || availableEvents <= 9}
									size="lg"
								>
									{isSubmitting ? (
										<>
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
											Creating...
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
