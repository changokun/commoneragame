/**
 * Auth Service - Manages JWT authentication for the Common Era Game
 * 
 * This service handles:
 * - Storing and retrieving JWT tokens
 * - Storing and retrieving player IDs
 * - Creating anonymous tokens for users who haven't logged in
 * 
 * Users remain anonymous until they explicitly log in (future feature).
 * The token and playerId are stored in localStorage to persist across page refreshes.
 */

import { getApiUrl } from '../config';
import { read } from './storage';

const TOKEN_KEY = 'CE-JWT';
const PLAYER_ID_KEY = 'CE-PlayerId';
// Only there when the stored player is a guest: the name they typed to join a
// game with friends (see services/multiplayer.ts).
const GUEST_KEY = 'CE-guest';

/**
 * Response from /auth/anonymous endpoint
 */
interface AuthResponse {
  token: string;
  playerId: string;
}

/**
 * Get the stored JWT token from localStorage
 * @returns The JWT token string, or null if not found
 */
export const getToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

/**
 * Get the stored player ID from localStorage
 * @returns The player ID string, or null if not found
 */
export const getPlayerId = (): string | null => {
  return localStorage.getItem(PLAYER_ID_KEY);
};

/**
 * Store both JWT token and player ID in localStorage
 * @param token - The JWT token to store
 * @param playerId - The player ID to store
 * @param guestName - only for a guest: their name
 */
export const setAuth = (token: string, playerId: string, guestName?: string) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PLAYER_ID_KEY, playerId);
  if (guestName) localStorage.setItem(GUEST_KEY, guestName);
  else localStorage.removeItem(GUEST_KEY);
};

/** The guest's name, or null when this player isn't a guest. */
export const getGuestName = (): string | null => read(GUEST_KEY); // read() also works in the prerender, without a browser

/**
 * Clear authentication data from localStorage
 */
export const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PLAYER_ID_KEY);
  localStorage.removeItem(GUEST_KEY);
};

/**
 * Ensure we have authentication credentials.
 * If we already have a token and playerId, return the playerId.
 * Otherwise, create an anonymous token by POSTing to /auth/anonymous.
 * 
 * @returns Promise resolving to the playerId string
 * @throws Error if failed to get anonymous token
 */
export const ensureAuth = async (): Promise<string> => {
  // Check if we already have credentials
  const existingToken = getToken();
  const existingPlayerId = getPlayerId();
  
  if (existingToken && existingPlayerId) {
    return existingPlayerId;
  }

  // No existing credentials - get anonymous token
  // getApiUrl() throws if VITE_API_URL is missing (see src/app/config.ts)
  const apiUrl = getApiUrl();
  
  const response = await fetch(`${apiUrl}/auth/anonymous`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to get even an anonymous token: ${response.status} ${errorText}`);
  }

  const data: AuthResponse = await response.json();
  
  // Store the new credentials
  setAuth(data.token, data.playerId);

  return data.playerId;
};

// ---------------------------------------------------------------------------
// Replacing a rejected token
// ---------------------------------------------------------------------------

// Callbacks to run when the stored token is thrown away because the API
// rejected it. account.ts registers one to forget the signed-in account, so
// the UI never shows an account whose token no longer works. (A listener
// instead of an import, because account.ts already imports this file.)
const tokenRejectedListeners = new Set<() => void>();

/**
 * Run `listener` whenever playerFetch() discards a token the API rejected.
 * @returns the unsubscribe function
 */
export const onTokenRejected = (listener: () => void): (() => void) => {
  tokenRejectedListeners.add(listener);
  return () => tokenRejectedListeners.delete(listener);
};

/** Discard the stored token because the API rejected it, and tell listeners. */
const discardRejectedToken = () => {
  console.warn('The API rejected the stored player token; getting a new one.');
  clearAuth();
  tokenRejectedListeners.forEach((listener) => listener());
};

/** Ask the API whether the stored token still works, and discard it if not. */
const checkStoredToken = async (): Promise<void> => {
  const token = getToken();
  if (!token || !getPlayerId()) return;
  try {
    const response = await fetch(`${getApiUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    // Same guard as playerFetch: only discard the token that was checked
    if (getToken() !== token) return;
    if (response.status === 401) discardRejectedToken();
    // A guest gets a fresh token, so it doesn't run out while they still play.
    if (response.ok && getGuestName()) {
      const data: { guest?: { _id: string; name: string }; token?: string } = await response.json();
      if (data.guest && data.token && getToken() === token) setAuth(data.token, data.guest._id, data.guest.name);
    }
  } catch (error) {
    console.warn('Could not check the stored player token; using it as is.', error);
  }
};

// The one check per page load (see ensureVerifiedAuth). A module-level
// promise, so every caller during a page load shares the same request.
let tokenCheck: Promise<void> | null = null;

/**
 * Like ensureAuth(), but the first call in each page load also asks the API
 * whether the stored token still works (GET /auth/me, which checks the
 * token AND that its player still exists). A rejected token is replaced.
 *
 * Why: the player id decides whether the player is a player or a spectator
 * in their own game. A token or player id left in localStorage from before
 * a database reset or token expiry would make every game "Spectating" with
 * no way to draw.
 *
 * Only the CHECK is remembered, never the player id: signing in or out
 * changes the id without reloading the page, and an old id would again make
 * the player a spectator. A token from signing in is new, so it needs no check.
 *
 * If the API can't be reached, the stored credentials are trusted (the
 * check runs again on the next page load).
 *
 * @returns Promise resolving to the (possibly new) playerId
 */
export const ensureVerifiedAuth = async (): Promise<string> => {
  tokenCheck ??= checkStoredToken(); // ??= assigns only when it's still null
  await tokenCheck;
  return ensureAuth();
};

/**
 * fetch() for player API calls: adds the player's bearer token and, if the
 * API answers 401, replaces the token once and retries.
 *
 * Why: tokens live in localStorage, which outlives deploys, and the API's
 * anonymous tokens expire after 7 days (or stop matching a player after a
 * database reset). Before this, a rejected token stayed stored and every
 * player call failed until the player cleared storage by hand.
 *
 * A signed-in player whose token is rejected is signed out (see
 * onTokenRejected) and carries on as a new anonymous player.
 *
 * @param url - full API URL
 * @param init - fetch options, or a function building them from the player
 *   id, for a body that names the player (it's called again with the NEW id
 *   on the retry)
 * @returns the response (the retry's, if there was one)
 */
export const playerFetch = async (
  url: string,
  init: RequestInit | ((playerId: string) => RequestInit) = {},
): Promise<Response> => {
  // Build the request for the current credentials (creating them if needed).
  const send = async () => {
    const playerId = await ensureAuth();
    const options = typeof init === 'function' ? init(playerId) : init;
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${getToken()}`);
    return fetch(url, { ...options, headers });
  };

  const tokenUsed = getToken();
  const response = await send();
  if (response.status !== 401) return response;

  // Only throw the token away if it's still the one that was rejected: another
  // request (or tab) may have replaced it while this one was on its way.
  if (getToken() === tokenUsed) discardRejectedToken();
  return send();
};
