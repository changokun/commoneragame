import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router";
import { Check, Copy, Loader2, Share2, X } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { OnlineDot } from "./OnlineDot";
import { difficultyRangeLabel, gameDates } from "../game/presets";
import { describeMaxRacers, MAX_RACERS } from "../game/race";
import { MIN_SEATS } from "../game/seats";
import { isHost, mayPlay } from "../game/turns";
import { useLiveGame } from "../hooks/useLiveGame";
import { useAccount } from "../services/account";
import { ensureVerifiedAuth, getGuestName, getPlayerId } from "../services/auth";
import { formatCode, getInvite, inviteLink, joinGame, removePlayer, startGame } from "../services/multiplayer";
import { saveGameId } from "../services/storage";
import type { GameState } from "../types";

interface LobbyProps {
	/** The code in the invite link */
	code: string;
}

/**
 * Lobby: the waiting list of a game on several devices, before it starts.
 * Friends open it with the invite link, see who's in, and take a seat. The host
 * sees the same page, with the link to share and the Start button. It follows
 * the game live, so everybody goes to the play page the moment it starts.
 */
export function Lobby({ code }: LobbyProps) {
	const account = useAccount();
	const [game, setGame] = useState<GameState | null>(null);
	const [playerId, setPlayerId] = useState<string>();
	const [name, setName] = useState(() => getGuestName() ?? "");
	const [loadError, setLoadError] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);

	// useEffect: find out who this is, and get the game. Again after signing in
	// or out, which changes who it is.
	useEffect(() => {
		let ignore = false; // set when the page closes before the answers are here
		(async () => {
			try {
				const id = await ensureVerifiedAuth();
				const invited = await getInvite(code);
				if (ignore) return;
				setPlayerId(id);
				setGame(invited);
			} catch (err) {
				if (!ignore) setLoadError((err as Error).message);
			}
		})();
		return () => { ignore = true; };
	}, [code, account?._id]);

	// Follow the game once we have it. An older copy than the one on the screen is
	// ignored (ISO dates sort like text).
	const { online } = useLiveGame(game?._id ?? null, ({ game: next }) => {
		setGame((current) => (current && (next.updatedAt ?? "") < (current.updatedAt ?? "") ? current : next));
	}, playerId);

	const isIn = Boolean(game && mayPlay(game, playerId));

	// useEffect: "Resume" should bring the player back to a game they're in.
	useEffect(() => {
		if (isIn && game && game.state.state !== "complete") saveGameId(game._id);
	}, [isIn, game?._id, game?.state.state]);

	/** Do something that returns the new game, and show what went wrong, if anything. */
	const run = async (action: () => Promise<GameState>) => {
		setIsBusy(true);
		setError(null);
		try {
			const next = await action();
			setPlayerId(getPlayerId() ?? undefined); // joining as a guest changes it
			setGame(next);
		} catch (err) {
			setError((err as Error).message);
		} finally {
			setIsBusy(false);
		}
	};

	const handleJoin = (event: FormEvent) => {
		event.preventDefault(); // or the browser would load a new page
		run(() => joinGame(code, account ? undefined : name.trim()));
	};

	if (loadError) {
		return (
			<div className="max-w-md mx-auto w-full space-y-4">
				<h1 className="text-3xl font-bold">Join a game</h1>
				<p role="alert">{loadError}</p>
				<Button asChild variant="outline"><Link to="/join-game">Type a code</Link></Button>
			</div>
		);
	}
	if (!game) return <p className="text-center text-muted-foreground">Loading game…</p>;

	// It has started: players go and play. <Navigate> goes there when it renders.
	if (isIn && game.state.state !== "lobby") return <Navigate to={`/play/${game._id}`} replace />;

	const seats = game.seats ?? [];
	const hostName = seats[0]?.name ?? "The host";
	const amHost = isHost(game, playerId);
	const isCompetitive = game.gameMode === "competitive";
	// Only a competitive game says how many can join.
	const isFull = game.maxPlayers !== undefined && seats.length >= game.maxPlayers;

	if (game.state.state !== "lobby") {
		return (
			<div className="max-w-md mx-auto w-full space-y-4">
				<h1 className="text-3xl font-bold">{game.state.state === "complete" ? "This game is over" : "This game has already started"}</h1>
				<p className="text-muted-foreground">
					{game.state.state === "complete" ? `You can look at the ${isCompetitive ? "timelines" : "timeline"} they built.` : `You can’t join any more, but you can watch ${hostName} and friends play.`}
				</p>
				<Button asChild><Link to={`/play/${game._id}`}>{game.state.state === "complete" ? `See the ${isCompetitive ? "timelines" : "timeline"}` : "Watch the game"}</Link></Button>
			</div>
		);
	}

	return (
		<div className="max-w-md mx-auto w-full space-y-6">
			<div className="space-y-2">
				<h1 className="text-3xl font-bold">{isIn ? "Waiting for players" : `Join ${hostName}’s game`}</h1>
				<p className="text-muted-foreground">
					{isCompetitive
						? "Everybody builds their own timeline. You take turns in the order below, and the most points win."
						: "You build one timeline together, and take turns in the order below."}
				</p>
			</div>

			{isIn && <Invite code={code} />}

			{!isIn && isFull && <p role="status">This game is full.{game.maxPlayers! < MAX_RACERS && ` ${hostName} can make room by changing the settings.`}</p>}
			{!isIn && !isFull && (
				<Card className="p-6">
					<form onSubmit={handleJoin} className="space-y-4">
						{!account && (
							<div className="space-y-2">
								<Label htmlFor="player-name">Your name</Label>
								<Input id="player-name" autoFocus autoComplete="nickname" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
								<p className="text-sm text-muted-foreground">Everybody in the game sees it. You don’t need an account.</p>
							</div>
						)}
						<div className="flex flex-wrap items-center gap-3">
							<Button type="submit" disabled={isBusy || (!account && name.trim().length < 2)}>
								{isBusy && <Loader2 aria-hidden="true" className="animate-spin" />}
								{account ? `Join as ${account.username}` : "Join the game"}
							</Button>
							{!account && (
								<Button asChild variant="link" className="px-0">
									<Link to={`/sign-in?next=/join-game/${code}`}>Sign in instead</Link>
								</Button>
							)}
						</div>
					</form>
				</Card>
			)}

			<section aria-labelledby="players-heading" className="space-y-3">
				<h2 id="players-heading" className="text-lg font-semibold">Players ({seats.length}{game.maxPlayers !== undefined && ` of ${game.maxPlayers}`})</h2>
				{game.maxPlayers !== undefined && amHost && <p className="text-sm text-muted-foreground">{describeMaxRacers(game.maxPlayers)}</p>}
				{/* A numbered list, because it's the turn order. aria-live: screen
				    readers hear who joins. */}
				<ol aria-live="polite" className="space-y-1">
					{seats.map((seat, index) => (
						<li key={seat.player ?? index} className="flex min-h-9 items-center gap-2">
							<span className="w-6 text-sm text-muted-foreground tabular-nums">{index + 1}.</span>
							{online !== null && <OnlineDot isOnline={seat.player !== null && online.includes(seat.player)} />}
							<span className="font-medium">{seat.name}</span>
							<span className="text-sm text-muted-foreground">
								{[seat.player === playerId && "you", index === 0 && "host", seat.isGuest && "guest"].filter(Boolean).join(", ")}
							</span>
							{amHost && index > 0 && seat.player && (
								<Button
									variant="ghost" size="icon" className="ml-auto" disabled={isBusy}
									aria-label={`Remove ${seat.name}`}
									onClick={() => run(() => removePlayer(game._id, seat.player!))}
								>
									<X aria-hidden="true" />
								</Button>
							)}
						</li>
					))}
				</ol>
			</section>

			<Settings game={game} changeAddress={amHost ? `/join-game/${code}/settings` : undefined} />

			{/* role="alert": screen readers read it out when it appears */}
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			{amHost && (
				<div className="space-y-2">
					<Button size="lg" disabled={isBusy || seats.length < MIN_SEATS} onClick={() => run(() => startGame(game._id))}>Start the game</Button>
					<p className="text-sm text-muted-foreground">
						{seats.length < MIN_SEATS ? "You can start once a friend has joined." : "Nobody can join after you start."}
					</p>
				</div>
			)}
			{isIn && !amHost && (
				<div className="flex flex-wrap items-center gap-3">
					<p className="text-muted-foreground">Waiting for {hostName} to start the game…</p>
					<Button variant="outline" size="sm" disabled={isBusy} onClick={() => run(() => removePlayer(game._id, playerId!))}>Leave</Button>
				</div>
			)}
		</div>
	);
}

interface SettingsProps {
	game: GameState;
	/** Where the host changes them. Left out for everybody else. */
	changeAddress?: string;
}

/**
 * What the game will be like. Everybody sees it, and it follows the game live,
 * so friends notice when the host changes something.
 */
function Settings({ game, changeAddress }: SettingsProps) {
	const { stack, settings, preset } = game;
	const { from, to } = gameDates(game);
	const topics = stack?.tagNames ?? [];
	// The rows of the list. `false` ones are filtered out below.
	const rows = [
		preset && ["Game", preset],
		stack && ["Years", `${from} to ${to}`],
		topics.length > 0 && ["Topics", topics.join(", ")],
		stack?.difficultyMin && stack.difficultyMax && ["Difficulty", difficultyRangeLabel([stack.difficultyMin, stack.difficultyMax])],
		["To win", game.gameMode === "competitive" ? `The most points, once somebody has ${settings.targetScore}` : `${settings.targetScore} events in the timeline`],
		["Hearts", `${settings.strikeLimit}${game.gameMode === "competitive" ? " each" : ", shared"}. ${settings.mistakeMode === "fixable" ? "Mistakes can be fixed." : "Mistakes are permanent."}`],
	].filter(Boolean) as [string, string][];

	return (
		<section aria-labelledby="settings-heading" className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 id="settings-heading" className="text-lg font-semibold">Game settings</h2>
				{changeAddress && <Button asChild variant="outline" size="sm"><Link to={changeAddress}>Change settings</Link></Button>}
			</div>
			{/* <dl>: a list of names and values. aria-live: screen readers hear a change. */}
			<dl aria-live="polite" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				{rows.map(([label, value]) => (
					// Fragment with a key: two cells per row, without an element around them.
					<Fragment key={label}>
						<dt className="text-muted-foreground">{label}</dt>
						<dd>{value}</dd>
					</Fragment>
				))}
			</dl>
		</section>
	);
}

interface InviteProps {
	code: string;
}

/** The link to send to friends, and the code to read out. */
function Invite({ code }: InviteProps) {
	const [isCopied, setIsCopied] = useState(false);
	const link = inviteLink(code);

	// useEffect: "Copied" goes back to "Copy link" after a moment. The returned
	// function stops the timer if the page closes first.
	useEffect(() => {
		if (!isCopied) return;
		const timer = setTimeout(() => setIsCopied(false), 3000);
		return () => clearTimeout(timer);
	}, [isCopied]);

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(link);
			setIsCopied(true);
		} catch {
			// No permission, or not on https: the link is on the screen to copy by hand.
		}
	};

	return (
		<Card className="p-6 gap-4">
			<div className="space-y-1">
				<h2 className="text-lg font-semibold">Invite your friends</h2>
				<p className="text-sm text-muted-foreground">Send them this link. Each plays on their own phone or computer.</p>
			</div>
			<p className="text-sm break-all select-all">{link}</p>
			<div className="flex flex-wrap gap-2">
				<Button onClick={copy}>
					{isCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
					<span aria-live="polite">{isCopied ? "Copied" : "Copy link"}</span>
				</Button>
				{/* The phone's own share menu, where there is one. It closing without
				    sharing is an "error" too, so there's nothing to report. */}
				{"share" in navigator && (
					<Button variant="outline" onClick={() => navigator.share({ title: "Join my Common Era game", url: link }).catch(() => {})}>
						<Share2 aria-hidden="true" />
						Share
					</Button>
				)}
			</div>
			<p className="text-sm text-muted-foreground">
				Or they choose “Join Existing Game” on the homepage and type <strong className="text-foreground tabular-nums whitespace-nowrap">{formatCode(code)}</strong>
			</p>
		</Card>
	);
}
