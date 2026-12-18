/**
 * Contribute service: the signed-in player's own submitted events (the
 * "My events" pages). These are the same routes a player's AI assistant
 * uses with an API key (game-phase-api `games/common-era/routes/contribute.js`,
 * guide in `ai-guides/contribute.md`); here they're called with the
 * account's own sign-in token.
 *
 * Events are sent and received in the submission format: `year` is
 * negative for BCE, with optional `month` and `day`, and tags are names.
 */

import { getApiUrl } from '../config';
import { getToken } from './auth';
import { signOut } from './account';

export type ContributionStatus = 'pending' | 'published' | 'rejected';

/** The fields a player writes. */
export interface EventSubmission {
	title: string;
	description: string;
	/** Negative for BCE (-44 = 44 BCE). Never 0. */
	year: number;
	month?: number;
	day?: number;
	datePrecision: string;
	/** 1 Easy ... 5 PhD */
	difficulty: number;
	tags: string[];
	sources: string[];
}

/** One of my events, as the API returns it. */
export interface ContributedEvent extends EventSubmission {
	id: string;
	status: ContributionStatus;
	createdAt: string;
	updatedAt: string;
}

/** What GET /contribute/format says (the parts the form uses). */
export interface ContributionFormat {
	tags: { continents: string[]; places: string[]; topics: string[] };
	limits: { perUpload: number; pendingPerContributor: number };
}

/** The result of saving: the event, plus problems the API flagged for review. */
export interface SaveResult {
	id: string;
	issues: string[];
}

/**
 * A request the API refused. `errors` lists every broken rule when the API
 * gave them (a rejected event), so the form can show them all.
 */
export class ContributionError extends Error {
	status: number;
	errors: string[];
	constructor(message: string, status: number, errors: string[] = []) {
		super(message);
		this.name = 'ContributionError';
		this.status = status;
		this.errors = errors;
	}
}

/** Call a /contribute route with the account's token. A 401 signs out. */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
	const token = getToken();
	const response = await fetch(`${getApiUrl()}/contribute${path}`, {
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
		const errors: string[] = Array.isArray(data.errors) ? data.errors : [];
		throw new ContributionError(data.message || errors[0] || 'Something went wrong. Please try again.', response.status, errors);
	}
	return data as T;
}

// The format (tags, limits) hardly ever changes: fetch it once per page load
// and share the answer. A failure is forgotten so the next call retries.
let formatRequest: Promise<ContributionFormat> | null = null;

/** The tags the form offers, and the limits. */
export function getFormat(): Promise<ContributionFormat> {
	if (!formatRequest) {
		formatRequest = request<ContributionFormat>('GET', '/format');
		formatRequest.catch(() => {
			formatRequest = null;
		});
	}
	return formatRequest;
}

/** My events, newest first; optionally only one status. */
export async function listMyEvents(status?: ContributionStatus): Promise<ContributedEvent[]> {
	const query = status ? `?status=${status}` : '';
	return (await request<{ events: ContributedEvent[] }>('GET', `/events${query}`)).events;
}

/** One of my events. */
export async function getMyEvent(id: string): Promise<ContributedEvent> {
	return (await request<{ event: ContributedEvent }>('GET', `/events/${encodeURIComponent(id)}`)).event;
}

/**
 * Submit one new event. It's saved as pending; `issues` lists anything the
 * API flagged for the admins (a likely duplicate, a date given away).
 * Throws ContributionError with every broken rule if it was rejected.
 */
export async function submitEvent(event: EventSubmission): Promise<SaveResult> {
	const result = await request<{
		created: { id: string; issues: string[] }[];
		rejected: { errors: string[] }[];
	}>('POST', '/events', { events: [event] });
	if (result.rejected.length) {
		const errors = result.rejected[0].errors;
		throw new ContributionError(errors[0] ?? 'The event was not accepted.', 400, errors);
	}
	const { id, issues } = result.created[0];
	return { id, issues };
}

/**
 * Save changes to one of my events. Send the whole event: a year without a
 * month or day clears them. Edits go live at once, even when published.
 */
export async function updateMyEvent(id: string, event: EventSubmission): Promise<SaveResult & { event: ContributedEvent }> {
	const result = await request<{ event: ContributedEvent; issues: string[] }>('PATCH', `/events/${encodeURIComponent(id)}`, event);
	return { id, issues: result.issues, event: result.event };
}

/** Delete one of my events (only while pending). */
export async function deleteMyEvent(id: string): Promise<void> {
	await request<void>('DELETE', `/events/${encodeURIComponent(id)}`);
}
