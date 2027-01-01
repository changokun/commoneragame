/**
 * Account Service: sign up and sign in with an emailed code (no passwords).
 *
 * The API side is game-phase-api `games/common-era/routes/accounts.js`:
 *   1. requestCode(email)            -> the API emails a one-time code
 *   2. verifyCode(email, code)       -> signs in an existing account, or
 *                                       says a username is needed
 *   3. completeSignup(token, name)   -> creates the account
 *
 * A signed-in player is just a player with a different token: the token and
 * player id go in the same localStorage keys as the anonymous ones
 * (see ./auth.ts), so every existing call keeps working. The account's
 * public details (username, email) are kept in `CE-account` for the UI.
 *
 * Components read the account with useAccount(), which re-renders them on
 * sign-in, rename and sign-out, in this tab or another one.
 */

import { useSyncExternalStore } from 'react';
import { getApiUrl } from '../config';
import { solveBotCheck } from './botCheck';
import { forgetSavedGameId, getSavedGameId, GUEST_TO_CLAIM_KEY, read, remove, write } from './storage';
import { clearAuth, getGuestName, getToken, onTokenRejected, setAuth } from './auth';

const ACCOUNT_KEY = 'CE-account';

/** What the game keeps about the signed-in account. */
export interface Account {
	_id: string;
	username: string;
	email: string;
	emailVerified: boolean;
	contributorBlocked: boolean;
}

/** The result of checking a code. */
export type VerifyResult =
	| { kind: 'signedIn'; account: Account }
	| { kind: 'needsUsername'; signupToken: string };

/** The same for another player at this device, who isn't signed in here. */
export type OtherPlayerResult =
	| { kind: 'verified'; account: Account; token: string }
	| { kind: 'needsUsername'; signupToken: string };

/**
 * An error the API explained in words, safe to show the player as is.
 * `attemptsLeft` comes with a wrong code.
 */
export class AccountError extends Error {
	status: number;
	attemptsLeft?: number;
	constructor(message: string, status: number, attemptsLeft?: number) {
		super(message);
		this.name = 'AccountError';
		this.status = status;
		this.attemptsLeft = attemptsLeft;
	}
}

/**
 * POST JSON to the accounts API and return the parsed body.
 * Throws AccountError with the API's own message on a 4xx/5xx.
 */
async function post<T>(path: string, body: unknown, withToken = false): Promise<T> {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	const token = getToken();
	if (withToken && token) headers.Authorization = `Bearer ${token}`;
	const response = await fetch(`${getApiUrl()}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
	return readResponse<T>(response);
}

/** Parse a response, turning API errors into AccountError. */
async function readResponse<T>(response: Response): Promise<T> {
	const data = await response.json().catch(() => ({}));
	if (!response.ok) {
		throw new AccountError(data.message || 'Something went wrong. Please try again.', response.status, data.attemptsLeft);
	}
	return data as T;
}

// The parsed account, kept so useSyncExternalStore gets the SAME object on
// every read until something changes (a new object each time would make
// React re-render forever). undefined = not read yet.
let cache: Account | null | undefined;
const listeners = new Set<() => void>();

/** The signed-in account, or null for an anonymous player. */
export function getStoredAccount(): Account | null {
	if (cache === undefined) {
		try {
			const raw = localStorage.getItem(ACCOUNT_KEY);
			cache = raw ? (JSON.parse(raw) as Account) : null;
		} catch {
			cache = null;
		}
	}
	return cache;
}

/** Save (or forget, with null) the account and tell listening components. */
function storeAccount(account: Account | null) {
	// Signed out: the unfinished game stays the account's, so "Resume" would
	// only let the player watch it. Signing in brings it back
	// (ResumeGameButton asks the API).
	const savedGameId = getSavedGameId();
	if (!account && getStoredAccount() && savedGameId) forgetSavedGameId(savedGameId);

	if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
	else localStorage.removeItem(ACCOUNT_KEY);
	cache = account;
	listeners.forEach((listener) => listener());
}

// When a player API call finds the token rejected (expired, or the player is
// gone), auth.ts discards it; forget the account with it, so the page never
// shows an account the API no longer accepts. Registered once, at load.
onTokenRejected(() => storeAccount(null));

/**
 * Register a callback for account changes; returns the unsubscribe function,
 * the shape useSyncExternalStore expects. "storage" events bring changes
 * from other tabs, so signing out in one tab signs out the others' UI.
 */
function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	const onStorage = (e: StorageEvent) => {
		if (e.key === ACCOUNT_KEY || e.key === null) {
			cache = undefined;
			listener();
		}
	};
	window.addEventListener('storage', onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener('storage', onStorage);
	};
}

/**
 * React hook: the signed-in account, or null. Components using it re-render
 * when the player signs in, renames or signs out.
 */
export function useAccount(): Account | null {
	// The third argument is the value where there's no browser: when the build
	// prerenders the public pages (src/prerender.tsx), nobody is signed in.
	return useSyncExternalStore(subscribe, getStoredAccount, () => null);
}

/**
 * After signing in: switch to the account's token, then move an unfinished
 * anonymous game to the account so its moves still count. Claiming is best
 * effort: if it fails, the player can still start a new game.
 */
async function signedIn(token: string, account: Account) {
	// A guest's seats belong to the guest. Keep its token until the account has
	// them, because setAuth() replaces it.
	const guestToken = getGuestName() && getToken();
	if (guestToken) write(GUEST_TO_CLAIM_KEY, guestToken);
	setAuth(token, account._id);
	storeAccount(account);
	await claimGuest();
	const gameId = getSavedGameId();
	if (gameId) {
		await post('/auth/claim-game', { gameId }, true).catch((err) => console.warn('Could not keep the current game:', err));
	}
}

/**
 * Give the account everything this browser's guest had: seats in games that are
 * still going, and results. Does nothing without a guest waiting for it.
 * main.tsx also calls this on every visit, in case it failed the first time.
 */
export async function claimGuest(): Promise<void> {
	const guestToken = read(GUEST_TO_CLAIM_KEY);
	if (!guestToken || !getStoredAccount()) return;
	try {
		await post('/auth/claim-guest', { guestToken }, true);
		remove(GUEST_TO_CLAIM_KEY);
	} catch (err) {
		console.warn('Could not keep the guest’s games:', err);
		// 400: the guest is gone, so trying again won't help.
		if (err instanceof AccountError && err.status === 400) remove(GUEST_TO_CLAIM_KEY);
	}
}

/** Did moving the guest's games to the account fail, so that claimGuest() has to try again? */
export const isGuestWaiting = (): boolean => read(GUEST_TO_CLAIM_KEY) !== null;

/** A simple history question for the sign-in form. */
export interface SignInQuestion {
	text: string;
	/** Goes back to the API with the answer: it says which question this was. */
	token: string;
}

/** Give up on the question after this long, so nobody is stuck waiting for it. */
const QUESTION_TIMEOUT_MS = 8_000;

/**
 * Get a random question for the sign-in form. Bots rarely answer it right.
 *
 * The API also uses it to see how long the form was open, so call this when the
 * form appears, not when it's sent.
 *
 * @param language - like "en"; the API falls back to English
 * @returns null when there's no question. Sign in without one then: the API
 *   decides, and answers with a message for the player if it needs one.
 */
export async function getSignInQuestion(language: string): Promise<SignInQuestion | null> {
	try {
		const response = await fetch(`${getApiUrl()}/auth/question?lang=${encodeURIComponent(language)}`, {
			signal: AbortSignal.timeout(QUESTION_TIMEOUT_MS),
		});
		const data = await readResponse<{ question: string | null; questionToken?: string }>(response);
		return data.question && data.questionToken ? { text: data.question, token: data.questionToken } : null;
	} catch (err) {
		console.warn('Could not get a sign-in question:', err);
		return null;
	}
}

/** What the sign-in form sends besides the email address. */
export interface CodeRequest {
	/** The answer to the question, as typed, and the question's token. */
	answer?: string;
	questionToken?: string;
	/** What's in the hidden field (components/Honeypot.tsx); "" for people. */
	honeypot?: string;
}

/**
 * Step 1: ask the API to email a code. A bot check goes with it, so nobody can
 * have our API send mail to strangers in bulk; it takes a moment.
 *
 * A wrong answer to the question looks like success here, but no email is sent:
 * the API doesn't tell bots that they were caught.
 *
 * @returns `devCode` only when the API runs in its local test mode. `busy` when
 *   too many new people asked for a code today: then only players who already
 *   have an account get one. The API doesn't say which it is, so that nobody
 *   can find out who plays.
 */
export async function requestCode(email: string, { answer, questionToken, honeypot }: CodeRequest = {}): Promise<{ devCode?: string; busy?: boolean }> {
	// JSON.stringify leaves out fields that are undefined: `altcha` without a
	// solution, `hp_topic` when it's empty.
	const altcha = await solveBotCheck('common-era:auth-code');
	return post('/auth/code', { email, answer, questionToken, altcha, hp_topic: honeypot || undefined });
}

/**
 * Step 2 for another player at this device (a hot-seat game): check their code
 * and return their token, WITHOUT signing them in here. Keep the token in
 * memory only; it's their proof, not this device's identity.
 */
export async function verifyOtherPlayer(email: string, code: string): Promise<OtherPlayerResult> {
	const data = await post<{ token?: string; account?: Account; needsUsername?: boolean; signupToken?: string }>('/auth/verify', { email, code });
	if (data.token && data.account) return { kind: 'verified', account: data.account, token: data.token };
	return { kind: 'needsUsername', signupToken: data.signupToken ?? '' };
}

/** Step 3 for another player at this device: create their account, without signing them in here. */
export async function signUpOtherPlayer(signupToken: string, username: string): Promise<{ account: Account; token: string }> {
	return post('/auth/signup', { signupToken, username });
}

/** Step 2: check the code from the email. */
export async function verifyCode(email: string, code: string): Promise<VerifyResult> {
	const result = await verifyOtherPlayer(email, code);
	if (result.kind === 'needsUsername') return result;
	await signedIn(result.token, result.account);
	return { kind: 'signedIn', account: result.account };
}

/** Step 3, new players only: pick a username and create the account. */
export async function completeSignup(signupToken: string, username: string): Promise<Account> {
	const data = await signUpOtherPlayer(signupToken, username);
	await signedIn(data.token, data.account);
	return data.account;
}

/**
 * Sign out: forget the account and its token. The next call to ensureAuth()
 * gets a fresh anonymous token, as for a first visit.
 */
export function signOut() {
	clearAuth();
	storeAccount(null);
}

/** Change the signed-in account's username. */
export async function renameAccount(username: string): Promise<Account> {
	const response = await fetch(`${getApiUrl()}/auth/me`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
		body: JSON.stringify({ username }),
	});
	const { account } = await readResponse<{ account: Account }>(response);
	storeAccount(account);
	return account;
}

/**
 * Check the stored account with the API (for example when the account page
 * opens). An expired or rejected token signs the player out, so the page
 * never shows an account the API no longer accepts.
 */
export async function refreshAccount(): Promise<Account | null> {
	const token = getToken();
	if (!token || !getStoredAccount()) return null;
	const response = await fetch(`${getApiUrl()}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
	const data = response.status === 401 ? null : await readResponse<{ account: Account | null }>(response);
	// The player may have signed out (or in as someone else) while this
	// request was on its way. Then its answer is stale: drop it, or it
	// would put the old account back. Checked after the LAST await.
	if (getToken() !== token) return getStoredAccount();
	if (!data) {
		signOut();
		return null;
	}
	storeAccount(data.account);
	return data.account;
}
