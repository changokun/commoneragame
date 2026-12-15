/**
 * Calls to the API's player feedback routes (hearts, flags, comments).
 * Kept out of EventCard so the card only decides what to show.
 */
import { getApiUrl } from "../config";
import { playerFetch } from "./auth";

export type FeedbackType = "favorite" | "flag" | "comment";

/** What the API hands back for new feedback. */
export interface CreatedFeedback {
	/** null when an older API (204, no body) didn't say */
	id: string | null;
	ownerKey?: string;
}

/**
 * Send feedback for an event.
 * @returns the new feedback's id and owner key, or null if it failed
 */
export async function sendFeedback(
	eventId: string,
	type: FeedbackType,
	details: { text?: string; reason?: string } = {},
): Promise<CreatedFeedback | null> {
	const body: { type: FeedbackType; text?: string; reason?: string } = { type };
	if (details.text) body.text = details.text;
	if (details.reason) body.reason = details.reason;
	try {
		// playerFetch adds the player's token, and replaces it once if rejected
		const response = await playerFetch(`${getApiUrl()}/events/${eventId}/feedback`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		if (!response.ok) {
			console.error("Feedback was not saved:", response.status, await response.text());
			return null;
		}
		// 201 { id, ownerKey } for new feedback; 202 { id } for a logged-in
		// player's existing heart; 204 (no body) from an API older than owner keys.
		if (response.status === 204) return { id: null };
		const data = await response.json();
		return { id: data.id ?? null, ownerKey: data.ownerKey };
	} catch (err) {
		console.error("Feedback was not saved:", err);
		return null;
	}
}

/**
 * Remove feedback this player gave (un-hearting).
 * @returns "deleted", "gone" (the server no longer has it, so forget it too),
 *   or "failed" (keep showing it; the player can try again)
 */
export async function deleteFeedback(eventId: string, id: string, ownerKey?: string): Promise<"deleted" | "gone" | "failed"> {
	try {
		// The owner key, not the token, proves this browser gave the feedback;
		// playerFetch still adds the token (and replaces it if rejected).
		const headers: Record<string, string> = {};
		if (ownerKey) headers["X-Feedback-Owner-Key"] = ownerKey;
		const response = await playerFetch(`${getApiUrl()}/events/${eventId}/feedback/${id}`, { method: "DELETE", headers });
		if (response.status === 204) return "deleted";
		if (response.status === 404) return "gone";
		console.error("Feedback was not removed:", response.status);
		return "failed";
	} catch (err) {
		console.error("Feedback was not removed:", err);
		return "failed";
	}
}
