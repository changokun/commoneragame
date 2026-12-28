/**
 * Sends contact form messages to the API, which emails them to us.
 *
 * The endpoint (`POST /contact/:source`) is shared by several sites, so it sits
 * at the root of the API server, beside /common-era rather than inside it.
 */
import { getApiUrl, getContactApiKey } from "../config";
import { solveBotCheck } from "./botCheck";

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
 * @param honeypot - what's in the form's hidden field. People can't see it, so
 *   any text means a program filled it in, and the API treats it as spam.
 * @throws ContactError if the message wasn't accepted.
 */
export async function sendContactMessage(email: string, message: string, honeypot = ""): Promise<void> {
	// Proves a real browser is asking; takes a moment. Undefined if it failed:
	// the message still goes out, and the API decides.
	const altcha = await solveBotCheck(`contact:${SOURCE}`);
	let response: Response;
	try {
		// A path starting with "/" replaces the API URL's own path (/common-era).
		response = await fetch(new URL(`/contact/${SOURCE}`, getApiUrl()), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Contact-API-Key": getContactApiKey() ?? "",
			},
			// JSON.stringify leaves out fields that are undefined.
			body: JSON.stringify({
				email: email.trim(),
				message: message.trim(),
				altcha,
				hp_topic: honeypot || undefined,
			}),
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
		// The API explains a failed bot check in words meant for the visitor.
		const body = await response.json().catch(() => null);
		if (String(body?.code).startsWith("BOT_CHECK")) throw new ContactError(body.message);
		throw new ContactError("Your message wasn’t sent. Please try again later, or find us on Discord.");
	}
}
