/**
 * The homepage's "What's new" posts, newest first. The homepage shows the
 * first one, so to publish news, add a post at the top. Older posts stay in
 * the list for a future news page.
 *
 * Write for players: what they can do now, in plain words. Leave out admin
 * features.
 */

/** A link shown under a post. */
export interface PostLink {
	label: string;
	/** A page of this site ("/my-events/new") or a full URL (a blog post elsewhere) */
	to: string;
}

export interface NewsPost {
	/** The day it was published, YYYY-MM-DD */
	date: string;
	title: string;
	/** The text, one string per paragraph. For a long story, write a teaser here and link to the rest with `more`. */
	paragraphs: string[];
	/** What the post invites players to do */
	action?: PostLink;
	/** The full post, when this is only its teaser */
	more?: PostLink;
}

export const NEWS_POSTS: NewsPost[] = [
	{
		date: "2027-01-02",
		title: "Play against your friends",
		paragraphs: [
			"Who knows their history best? In a game where everybody has their own device, you can now play against each other. Each of you builds your own timeline, with your own hearts. Every card you place is a point, and the most points win. After a good move you can even steal a card that a friend missed.",
			"Tap a name to see how somebody else’s timeline is coming along. While you wait, your screen follows the player whose turn it is. Up to 6 can play.",
		],
		action: { label: "Start a game", to: "/new-game" },
	},
	{
		date: "2027-01-01",
		title: "Play with friends, wherever they are",
		paragraphs: [
			"You can now build a timeline together, each on your own phone or computer. Start a game, send your friends the link, and take turns. While you wait, you watch the others draw a card, hover over the gaps and make up their minds, and you can send them a 👍, a 🤔 or an arrow.",
			"Nobody needs an account. Anyone with the link can type a name and join, up to 20 players. At the end you see how each of you did, and can play again together with one click.",
		],
		action: { label: "Start a game", to: "/new-game" },
	},
	{
		date: "2026-12-31",
		title: "Play together on one device",
		paragraphs: [
			"Pass the phone around, or gather at the big screen: up to 20 players or teams can now take turns building one timeline together. Give everyone a name, and the game shows whose turn it is.",
			"Nobody needs an account. Anyone who has one can join with it, and the game counts in their own results.",
		],
		action: { label: "Start a game", to: "/new-game" },
	},
	{
		date: "2026-12-18",
		title: "Put your own history in the game",
		paragraphs: [
			"You can now add events to Common Era. Sign in with your email (there’s no password to remember), then tell us what happened, when it happened and where you read about it.",
			"We’d most like to see the history you grew up with. What did everyone learn at school in your country that the rest of the world has never heard of? What happened in your town, your sport or your line of work?",
			"We read every event before it goes into the game, to check the date and make sure the card doesn’t give away the year. Once yours is published, anyone who plays might draw it.",
			"Do you use an AI assistant? It can research and send in events for you. Make it a key on your account page to get started.",
		],
		action: { label: "Add an event", to: "/my-events/new" },
	},
];
