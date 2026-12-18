/**
 * Sends contact form messages to the API, which emails them to us.
 *
 * The endpoint (`POST /contact/:source`) is shared by several sites, so it sits
 * at the root of the API server, beside /common-era rather than inside it.
 */
import { getApiUrl, getContactApiKey } from "../config";

/** Names this site in the email's subject. */
const SOURCE = "common-era";

/** A failed send, with a message written for the visitor. */
export class ContactError extends Error {}

/**
 * Send one message.
 *
 * The API allows each visitor 4 tries in 3 days and counts failed ones too, so
 * the form must check the fields before calling this.
 *
 * @throws ContactError if the message wasn't accepted.
 */
export async function sendContactMessage(email: string, message: string): Promise<void> {
	let response: Response;
	try {
		// A path starting with "/" replaces the API URL's own path (/common-era).
		response = await fetch(new URL(`/contact/${SOURCE}`, getApiUrl()), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Contact-API-Key": getContactApiKey() ?? "",
			},
			body: JSON.stringify({ email: email.trim(), message: message.trim() }),
		});
	} catch {
		throw new ContactError("We couldn’t reach the server. Check your connection and try again.");
	}

	if (response.status === 429) {
		throw new ContactError("You’ve sent several messages already. Please try again in a few days, or find us on Discord.");
	}
	// 204: emailed. 201: saved, but the email to us failed. The visitor has
	// done their part either way, so both count as sent.
	if (!response.ok) {
		throw new ContactError("Your message wasn’t sent. Please try again later, or find us on Discord.");
	}
}
