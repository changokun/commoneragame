/**
 * Bot check: proves to the API that a real browser is asking.
 *
 * The API gives us a puzzle that takes a browser a fraction of a second. One
 * person hardly notices, but someone sending thousands of requests pays for it
 * thousands of times. It's called "proof of work", and comes from ALTCHA
 * (https://altcha.org). Everything stays between this page and our own API: no
 * cookies and no outside service.
 *
 * We use ALTCHA's solver (`altcha/lib`) without its visible "I'm not a robot"
 * box. The puzzle is solved after the player presses the button, while the
 * button shows its spinner, so there's nothing extra to click.
 *
 * The API side is game-phase-api `routes/altcha.js` and `middleware/botCheck.js`.
 */
import { getApiUrl } from "../config";

/** What a solution is for. Must be listed in the API's config/botProtection.js. */
export type BotCheckPurpose = "common-era:auth-code" | "contact:common-era";

/** Give up after this long, so a very slow device doesn't wait forever. */
const TIMEOUT_MS = 30_000;

/** More workers solve faster, but shouldn't take over the player's device. */
const MAX_WORKERS = 4;

/**
 * Get a puzzle from the API and solve it.
 *
 * Each solution works once, so call this again for every request.
 *
 * @returns the solution, to send as `altcha` in the request's body. Or
 *   undefined if it couldn't be made (an old browser, the API not set up).
 *   Send the request anyway: the API decides whether it insists, and answers
 *   with a message for the player if it does.
 */
export async function solveBotCheck(purpose: BotCheckPurpose): Promise<string | undefined> {
	// An AbortController cancels both the download and the solving.
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	try {
		// import() loads code only when this line runs. Most visitors never sign
		// in or write to us, so they never download the solver. `?worker` is Vite's: it makes the
		// import a Web Worker, code that runs beside the page without freezing it.
		const [{ solveChallengeWorkers }, { default: PuzzleWorker }] = await Promise.all([
			import("altcha/lib"),
			import("altcha/workers/pbkdf2?worker"),
		]);

		// A path starting with "/" replaces the API URL's own path (/common-era):
		// the puzzles are shared by all our sites, so they're at the server's root.
		const url = new URL("/altcha/challenge", getApiUrl());
		url.searchParams.set("purpose", purpose);
		const response = await fetch(url, { signal: controller.signal });
		if (!response.ok) throw new Error(`The API answered ${response.status}`);
		const challenge = await response.json();

		const solution = await solveChallengeWorkers({
			challenge,
			concurrency: Math.min(MAX_WORKERS, navigator.hardwareConcurrency || 2),
			createWorker: () => new PuzzleWorker(),
			controller,
			timeout: TIMEOUT_MS,
		});
		if (!solution) throw new Error("No solution in time");

		// The API expects JSON as base64 text, the format ALTCHA's own box sends.
		// btoa() only takes plain characters, which is all a challenge has.
		return btoa(JSON.stringify({ challenge, solution }));
	} catch (err) {
		console.warn("Could not solve the bot check:", err);
		return undefined;
	} finally {
		clearTimeout(timer);
	}
}
