import { useState, type ReactNode } from "react";
import { CircleUser, UserPlus, X } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { SignInForm } from "./SignInForm";
import { MAX_SEATS, newSeat, type SeatDraft, type SeatProblem } from "../game/seats";
import type { Account } from "../services/account";

/** One player; several taking turns on this device; or each on their own. */
export type PlayersMode = "alone" | "shared" | "devices";

interface PlayersSetupProps {
	mode: PlayersMode;
	onModeChange: (mode: PlayersMode) => void;
	/** Your name in a game on several devices, if you have no account */
	guestName: string;
	onGuestNameChange: (name: string) => void;
	/** The players in turn order (see game/seats.ts) */
	seats: SeatDraft[];
	onSeatsChange: (seats: SeatDraft[]) => void;
	/** The account signed in on this device, or null */
	account: Account | null;
	/** What stopped the game from starting, if it's about the players */
	problem: SeatProblem | null;
	/** Several devices: the choice between playing together and against each other */
	modeChoice?: ReactNode;
}

/**
 * PlayersSetup: "Who's playing?" on the New Game page. One person; several
 * taking turns on this device, each with a name or an account; or several on
 * their own devices, who join later with a link.
 *
 * A "controlled" component: the page owns the list, because it sends it to the
 * API. This only shows it and reports changes through the on...Change props.
 */
export function PlayersSetup({ mode, onModeChange, guestName, onGuestNameChange, seats, onSeatsChange, account, problem, modeChoice }: PlayersSetupProps) {
	// The row whose player is confirming their account; null = dialog closed.
	const [linkingId, setLinkingId] = useState<number | null>(null);
	const [linkError, setLinkError] = useState<string | null>(null);
	// The row added last. Its field takes focus when it appears, and only then:
	// the rows that are there from the start shouldn't.
	const [addedId, setAddedId] = useState<number | null>(null);

	/** Replace one row, keeping its place in the turn order. */
	const update = (id: number, changes: Partial<SeatDraft>) =>
		onSeatsChange(seats.map((seat) => (seat.id === id ? { ...seat, ...changes } : seat)));

	const addSeat = () => {
		const seat = newSeat();
		setAddedId(seat.id);
		onSeatsChange([...seats, seat]);
	};

	/** The player in the dialog proved which account is theirs. */
	const link = (player: Account, token: string) => {
		const isTaken = seats.some((seat) =>
			seat.id !== linkingId && (seat.linked?.accountId === player._id || (seat.isHost && account?._id === player._id)));
		if (isTaken) {
			setLinkError(`${player.username} is already playing.`);
		} else {
			setLinkError(null);
			update(linkingId!, { name: player.username, linked: { accountId: player._id, token } });
		}
		setLinkingId(null);
	};

	const hostIsPlaying = seats.some((seat) => seat.isHost);

	return (
		<div className="space-y-4">
			<div className="space-y-2">
				<Label id="players-label" className="text-lg font-semibold">Who’s playing?</Label>
				<RadioGroup
					aria-labelledby="players-label"
					value={mode}
					onValueChange={(value) => onModeChange(value as PlayersMode)}
				>
					{/* border-muted-foreground: the theme's --input border is transparent,
					    which would make an unchecked radio invisible. */}
					<div className="flex items-center gap-2">
						<RadioGroupItem value="alone" id="players-alone" className="border-muted-foreground" />
						<Label htmlFor="players-alone" className="font-normal">Just me</Label>
					</div>
					<div className="flex items-center gap-2">
						<RadioGroupItem value="shared" id="players-shared" className="border-muted-foreground" />
						<Label htmlFor="players-shared" className="font-normal leading-normal">Two or more players, taking turns on this device</Label>
					</div>
					<div className="flex items-center gap-2">
						<RadioGroupItem value="devices" id="players-devices" className="border-muted-foreground" />
						<Label htmlFor="players-devices" className="font-normal leading-normal">Two or more players, each on their own device</Label>
					</div>
				</RadioGroup>
			</div>

			{mode === "devices" && (
				<div className="space-y-3">
					<p className="text-sm text-muted-foreground">
						Choose a topic below and get a link to send to your friends. You start the game once they’ve joined.
					</p>
					{modeChoice}
					{account ? (
						<p className="text-sm">You play as <strong>{account.username}</strong>.</p>
					) : (
						<div className="space-y-2">
							<Label htmlFor="guest-name">Your name</Label>
							<Input
								id="guest-name"
								autoComplete="nickname"
								maxLength={24}
								value={guestName}
								aria-invalid={Boolean(problem)}
								aria-describedby={problem ? "guest-name-problem" : undefined}
								onChange={(e) => onGuestNameChange(e.target.value)}
							/>
							{problem && <p id="guest-name-problem" role="alert" className="text-sm text-destructive">{problem.message}</p>}
						</div>
					)}
				</div>
			)}

			{mode === "shared" && (
				<div className="space-y-3">
					<p className="text-sm text-muted-foreground">
						You build one timeline together, and share the hearts. Turns go in this order.
					</p>
					{/* A numbered list, because the order matters */}
					<ol className="space-y-2">
						{seats.map((seat, index) => {
							const hasProblem = problem?.seatId === seat.id;
							const isAccount = seat.isHost || seat.linked;
							return (
								<li key={seat.id} className="flex flex-wrap items-center gap-2">
									<span className="w-5 text-sm text-muted-foreground tabular-nums">{index + 1}.</span>
									{isAccount ? (
										<span className={`flex-1 min-w-40 flex items-center gap-1.5 text-sm font-medium ${hasProblem ? "text-destructive" : ""}`}>
											<CircleUser className="size-4 shrink-0" aria-hidden="true" />
											{seat.name}
											<span className="font-normal text-muted-foreground">{seat.isHost ? "(you)" : "(account)"}</span>
										</span>
									) : (
										<>
											<Input
												className="flex-1 min-w-40"
												aria-label={`Name of player ${index + 1}`}
												aria-invalid={hasProblem}
												aria-describedby={hasProblem ? "players-problem" : undefined}
												placeholder={`Player ${index + 1}`}
												// Don't offer the device owner's own details for a friend
												autoComplete="off"
												maxLength={24}
												autoFocus={seat.id === addedId}
												value={seat.name}
												onChange={(e) => update(seat.id, { name: e.target.value })}
											/>
											<Button
												type="button"
												variant="link"
												size="sm"
												// On a phone it goes under the name, so the X stays beside it.
												className="px-1 max-sm:order-last max-sm:ml-6"
												aria-label={`Use an account for player ${index + 1}`}
												onClick={() => { setLinkError(null); setLinkingId(seat.id); }}
											>
												Use an account
											</Button>
										</>
									)}
									<Button
										type="button"
										variant="ghost"
										size="icon"
										aria-label={`Remove ${seat.name.trim() || `player ${index + 1}`}`}
										onClick={() => onSeatsChange(seats.filter((other) => other.id !== seat.id))}
									>
										<X aria-hidden="true" />
									</Button>
								</li>
							);
						})}
					</ol>
					{/* role="alert": screen readers read it out when it appears */}
					{(problem || linkError) && (
						<p id="players-problem" role="alert" className="text-sm text-destructive">{problem?.message ?? linkError}</p>
					)}
					<div className="flex flex-wrap gap-2">
						<Button type="button" variant="outline" size="sm" disabled={seats.length >= MAX_SEATS} onClick={addSeat}>
							<UserPlus aria-hidden="true" />
							Add a player
						</Button>
						{account && !hostIsPlaying && (
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={seats.length >= MAX_SEATS}
								onClick={() => onSeatsChange([newSeat({ isHost: true, name: account.username }), ...seats])}
							>
								<CircleUser aria-hidden="true" />
								Add me ({account.username})
							</Button>
						)}
					</div>
					<p className="text-sm text-muted-foreground">
						A name is only for this game. Players with an account also get the game in their own results.
					</p>
				</div>
			)}

			{/* onOpenChange(false) comes from the close button, Escape and a click outside. */}
			<Dialog open={linkingId !== null} onOpenChange={(open) => { if (!open) setLinkingId(null); }}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Use an account</DialogTitle>
						<DialogDescription>
							This is for the player whose account it is. We email them a code, so nobody else can add games to
							their results. {account ? `${account.username} stays signed in on this device.` : "It doesn’t sign them in on this device."}
						</DialogDescription>
					</DialogHeader>
					<SignInForm forOtherPlayer onDone={(player, token) => link(player, token!)} />
				</DialogContent>
			</Dialog>
		</div>
	);
}
