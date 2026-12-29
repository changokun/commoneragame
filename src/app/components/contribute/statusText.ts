/**
 * How a contribution's status reads on the "My events" pages: words a
 * player understands, not the API's values. Always shown as text, never by
 * colour alone (DESIGN.md).
 */
import type { ContributedEvent, ContributionStatus } from '../../services/contribute';

export const STATUS_TEXT: Record<ContributionStatus, { label: string; explanation: string }> = {
	pending: {
		label: 'Waiting for review',
		explanation: 'An admin will look at it before it can appear in games.',
	},
	published: {
		label: 'In the game',
		explanation: 'Players can draw it now.',
	},
	rejected: {
		label: 'Not accepted',
		explanation: 'An admin didn’t add it to the game.',
	},
};

/** The statuses in the order the summary names them, as they read after "2 events". */
const SUMMARY_WORDS: [ContributionStatus, string][] = [
	['pending', 'under review'],
	['published', 'published'],
	['rejected', 'not accepted'],
];

/**
 * One sentence about a player's events, leaving out statuses with none:
 * "You have 2 events under review and 23 events published."
 */
export function summarizeEvents(events: Pick<ContributedEvent, 'status'>[]): string {
	const parts = SUMMARY_WORDS.flatMap(([status, words]) => {
		const count = events.filter((event) => event.status === status).length;
		return count ? [`${count} ${count === 1 ? 'event' : 'events'} ${words}`] : [];
	});
	if (!parts.length) return 'You have not added any events yet.';
	// Intl.ListFormat joins a list the way people write it: "a", "a and b", "a, b, and c".
	return `You have ${new Intl.ListFormat('en', { type: 'conjunction' }).format(parts)}.`;
}
