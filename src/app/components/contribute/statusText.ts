/**
 * How a contribution's status reads on the "My events" pages: words a
 * player understands, not the API's values. Always shown as text, never by
 * colour alone (DESIGN.md).
 */
import type { ContributionStatus } from '../../services/contribute';

export const STATUS_TEXT: Record<ContributionStatus, { label: string; explanation: string }> = {
	pending: {
		label: 'Waiting for review',
		explanation: 'An admin will look at it before it can appear in games. You can still change or delete it.',
	},
	published: {
		label: 'In the game',
		explanation: 'Players can draw it now. Changes you save go live straight away.',
	},
	rejected: {
		label: 'Not accepted',
		explanation: 'An admin didn’t add it to the game. If you fix it and save, it goes back for review.',
	},
};
