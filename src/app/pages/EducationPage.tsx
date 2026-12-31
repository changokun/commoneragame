import { Link } from "react-router";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";

interface ClassroomFeature {
	title: string;
	description: string;
	/**
	 * Can teachers use it yet? While false it's labelled "Coming soon". When a
	 * feature ships, set it to true and put its description in the present tense.
	 */
	isReady: boolean;
}

/** What we're making for teachers, in the order they'd use it. */
const CLASSROOM_FEATURES: ClassroomFeature[] = [
	{
		title: "Hand-pick events for your class",
		description: "You’ll be able to browse our events, choose the ones that fit your unit, and save them as a set. Your students will play with those events and no others.",
		isReady: false,
	},
	{
		title: "Bring your own events",
		description: "Teaching something we don’t cover? You’ll be able to upload a set of your own, such as local history, the chapters you’ve just read, or the dates on next week’s test.",
		isReady: false,
	},
	{
		title: "Share a link with your students",
		description: "Set up a game once and send the link. Each student who opens it will get their own copy of the game, with no account and no login. You can ask for a first name, so you know whose game is whose.",
		isReady: false,
	},
	{
		title: "See how they did",
		description: "You’ll be able to look at your students’ results, and see which events they placed easily and which ones need another lesson.",
		isReady: false,
	},
];

/** Ideas that work with the game as it is now. */
const USE_TODAY: { title: string; description: string }[] = [
	{
		title: "Match the game to your unit",
		description: "Choose a time period, a region, topics and a difficulty from elementary school to PhD. You’ll see how many events fit before you start.",
	},
	{
		title: "Play as a class",
		description: "Put one game on the big screen. Draw a card, let the class argue about where it goes, then place it together. Or split the class into named teams that take turns.",
	},
	{
		title: "Make mistakes useful",
		description: "Set mistakes to “Can be fixed”, and students can win back a lost heart by placing the missed card correctly later.",
	},
	{
		title: "Keep going after the game",
		description: "The finished timeline stays on screen with its dates and descriptions. Many events list their sources too, which makes a good start for a research task.",
	},
];

/**
 * EducationPage (/education): how teachers can use the game, now and once the
 * classroom features are ready. Linked from the footer.
 */
export function EducationPage() {
	return (
		<div className="max-w-3xl w-full mx-auto space-y-12">
			<div className="text-center space-y-4">
				<h1 className="text-4xl md:text-5xl font-bold tracking-tight">Common Era in the classroom</h1>
				<p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
					Students put events in order by working out what must have come first. It’s a history lesson that feels like a card game.
				</p>
			</div>

			<section className="space-y-4">
				<h2 className="text-2xl font-bold">More than memorizing dates</h2>
				<p className="text-muted-foreground leading-relaxed">
					The year on each card is hidden, so students have to reason from what they know. Could this have happened before the printing press? Was that country independent yet? Each card they place gives them one more clue for the next.
				</p>
			</section>

			<section className="space-y-4">
				<h2 className="text-2xl font-bold">Games made for your class</h2>
				<p className="text-muted-foreground leading-relaxed">
					We’re building tools that let you decide exactly what your students play.
				</p>
				<ul className="grid gap-4 sm:grid-cols-2">
					{CLASSROOM_FEATURES.map((feature) => (
						<li key={feature.title} className="rounded-xl border p-6 space-y-2">
							{!feature.isReady && <Badge variant="secondary">Coming soon</Badge>}
							<h3 className="font-semibold">{feature.title}</h3>
							<p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
						</li>
					))}
				</ul>
			</section>

			<section className="space-y-4">
				<h2 className="text-2xl font-bold">What you can do today</h2>
				<p className="text-muted-foreground leading-relaxed">
					The game is ready to use in a lesson now, and nobody needs an account to play.
				</p>
				{/* dl/dt/dd: a list of names with their explanations */}
				<dl className="space-y-4">
					{USE_TODAY.map((idea) => (
						<div key={idea.title}>
							<dt className="font-semibold">{idea.title}</dt>
							<dd className="text-muted-foreground leading-relaxed">{idea.description}</dd>
						</div>
					))}
				</dl>
				<p className="text-muted-foreground leading-relaxed">
					Is an event missing? <Link to="/my-events/new" className="underline hover:text-foreground">Add it to the game</Link>. Once we’ve reviewed it, everyone can play it, including your students.
				</p>
				<p className="text-sm text-muted-foreground leading-relaxed">
					Teaching children under 13? Run the game yourself on the big screen and play as a class. It isn’t intended for them to use on their own devices, whatever the difficulty. See our <Link to="/privacy" className="underline hover:text-foreground">privacy policy</Link>.
				</p>
			</section>

			<section className="border-t pt-8 space-y-4 text-center">
				<h2 className="text-2xl font-bold">Do you teach history?</h2>
				<p className="text-muted-foreground leading-relaxed max-w-2xl mx-auto">
					Tell us what you’d want from a classroom version. We’re deciding how it works now, so it’s a good time to ask.
				</p>
				<div className="flex flex-wrap justify-center gap-2">
					{/* asChild: Button lends its looks to the link inside, so this stays a real link */}
					<Button asChild><Link to="/new-game">Set up a game</Link></Button>
					<Button asChild variant="outline"><Link to="/contact">Contact us</Link></Button>
				</div>
			</section>
		</div>
	);
}
