/** Admin calls for tags. */
import { adminFetch } from "./adminAuth";

/** A tag, as the API sends it. */
export interface AdminTag {
	_id: string;
	name: string;
	description?: string;
	/** The parent tag's id. null = a tag at the top. */
	parent?: string | null;
	/** Other names for the same tag */
	aliases?: string[];
}

/** Every tag, A to Z. */
export async function listTags(): Promise<AdminTag[]> {
	const response = await adminFetch("/tags/all");
	if (!response.ok) throw new Error(`The tags didn't load (${response.status}).`);
	return response.json();
}

/**
 * Add a top-level tag; the edit page then takes its description and parent.
 * Throws with the API's reason if it refuses, such as a name already in use.
 */
export async function createTag(name: string): Promise<AdminTag> {
	const response = await adminFetch("/tags", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ name }),
	});
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(data.message || `The request failed (${response.status}).`);
	return data;
}
