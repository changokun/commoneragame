/**
 * API keys service: a signed-in player's personal keys for their AI
 * assistant. The AI sends a key as `Authorization: Bearer ce_...` to the
 * contributor routes (game-phase-api `games/common-era/routes/apiKeys.js`).
 *
 * Managing keys uses the account's own sign-in token, never a key. The API
 * stores only a hash, so a key's secret is seen once: in createKey()'s answer.
 */

import { getApiUrl } from '../config';
import { getToken } from './auth';
import { AccountError, signOut } from './account';

/** A key as the account page lists it (the secret is never included). */
export interface ApiKey {
	_id: string;
	name: string;
	/** The key's first characters ("ce_AbCd"), to tell keys apart. */
	prefix: string;
	createdAt: string;
	/** null until the AI first uses it. */
	lastUsedAt: string | null;
}

/**
 * Call a key route with the account's token. Throws AccountError with the
 * API's message; a 401 (sign-in expired) also signs the player out, which
 * sends the account page to /sign-in.
 */
async function keyRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
	const token = getToken();
	const response = await fetch(`${getApiUrl()}${path}`, {
		method,
		headers: {
			...(body ? { 'Content-Type': 'application/json' } : {}),
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: body ? JSON.stringify(body) : undefined,
	});
	if (response.status === 401 && getToken() === token) signOut();
	if (response.status === 204) return undefined as T;
	const data = await response.json().catch(() => ({}));
	if (!response.ok) {
		throw new AccountError(data.message || 'Something went wrong. Please try again.', response.status);
	}
	return data as T;
}

/** The account's keys, newest first. */
export async function listKeys(): Promise<ApiKey[]> {
	return (await keyRequest<{ keys: ApiKey[] }>('GET', '/auth/keys')).keys;
}

/**
 * Make a key. `key` is the secret: show it to the player now, because it
 * can't be fetched again.
 */
export async function createKey(name: string): Promise<{ key: string; apiKey: ApiKey }> {
	return keyRequest('POST', '/auth/keys', { name });
}

/** Revoke a key: it stops working at once. */
export async function revokeKey(id: string): Promise<void> {
	await keyRequest<void>('DELETE', `/auth/keys/${encodeURIComponent(id)}`);
}
