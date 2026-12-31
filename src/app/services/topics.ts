/**
 * The topics a player can choose on the New Game page: the tags at the top
 * (Geographic, Topic), each with the tags directly under it. Topics without
 * any published events are left out, because choosing one can't find anything.
 */
import { getApiUrl } from "../config";
import { countPresetEvents } from "./adminPresets";

/** One topic button. */
export interface Topic {
	_id: string;
	name: string;
}

/** A heading on the form, with its topic buttons. */
export interface TopicGroup extends Topic {
	children: Topic[];
}

/** GET a list of tags. Throws on a refusal, so an error body is never taken for a list. */
async function getTags(path: string): Promise<Topic[]> {
	const response = await fetch(`${getApiUrl()}${path}`);
	if (!response.ok) throw new Error(`Loading topics failed (${response.status}).`);
	return response.json();
}

/**
 * Does any published event have this topic, whatever its date or difficulty?
 *
 * The player's own dates and difficulty are left out on purpose: otherwise
 * buttons would come and go while the player moves the sliders. The API counts
 * events on the tags below a topic too, so Culture stays when only Sports,
 * under it, has events.
 *
 * If counting fails the answer is yes: an empty topic on the form is a smaller
 * problem than a missing good one.
 */
async function hasEvents(topic: Topic): Promise<boolean> {
	try {
		// Empty dates mean no limit; 1 to 5 is every difficulty.
		return await countPresetEvents({ beginningFrom: "", upThrough: "", difficultyMin: 1, difficultyMax: 5, filterTags: [topic._id] }) > 0;
	} catch (err) {
		console.error(`Failed to count events for ${topic.name}:`, err);
		return true;
	}
}

/** Load the topics that have events. A heading left without topics is dropped too. */
export async function loadTopicGroups(): Promise<TopicGroup[]> {
	const parents = await getTags("/tags");
	// Promise.all: ask everything at the same time, and keep the API's order.
	const groups = await Promise.all(parents.map(async (parent) => {
		const children = await getTags(`/tags/${parent._id}/children`);
		const keep = await Promise.all(children.map(hasEvents));
		return { ...parent, children: children.filter((_, i) => keep[i]) };
	}));
	return groups.filter((group) => group.children.length > 0);
}
