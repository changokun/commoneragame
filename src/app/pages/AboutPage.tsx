import { Link } from "react-router";
import { Button } from "../components/ui/button";
import { BookOpen, Lightbulb, PenLine, Users, Globe } from "lucide-react";

/**
 * AboutPage Component
 * 
 * What the game is, how to play, who makes it, and an invitation to add
 * events. Search engines and AI assistants quote this page (its text is in the
 * HTML, see src/prerender.tsx), so keep it to what the game does today, and
 * move things out of "Planned Features" when they're built.
 * It uses React Router's Link for client-side navigation.
 * 
 * @returns {JSX.Element} The rendered About page
 */
export function AboutPage() {
	return (
		<div className="flex-1 flex flex-col">
			<div className="max-w-3xl w-full mx-auto space-y-8">

				{/* Hero section */}
				<div className="text-center space-y-4">
					<h1 className="text-4xl md:text-5xl font-bold tracking-tight">
						About Common Era
					</h1>
					<p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
						A simple game that tests your knowledge of history
					</p>
				</div>

				{/* Main content */}
				<div className="space-y-12">

					{/* What is Common Era section */}
					<section className="space-y-4">
						<div className="inline-flex items-center gap-2 text-primary">
							<BookOpen className="h-6 w-6" />
							<h2 className="text-2xl font-bold">What is Common Era?</h2>
						</div>
						<p className="text-muted-foreground leading-relaxed">
							Common Era is a free history game you play in a web browser. You draw a card describing a historical event, with its date hidden, and place it in the right spot on your timeline. The game has more than 400 events, and you don’t need an account to play.
						</p>
						<p className="text-muted-foreground leading-relaxed">
							You play on your own, or with others on one device: everyone gets a name and you take turns building the same timeline. Nobody needs to know every date: you can often work out where a card goes from what you know about the events around it.
						</p>
					</section>

					{/* How it works section */}
					<section className="space-y-4">
						<div className="inline-flex items-center gap-2 text-primary">
							<Lightbulb className="h-6 w-6" />
							<h2 className="text-2xl font-bold">How It Works</h2>
						</div>
						<ol className="space-y-4 text-muted-foreground leading-relaxed list-decimal list-inside">
							<li>
								<strong>Create a game:</strong> Pick a ready-made game, or choose your own time period, places, topics and difficulty.
							</li>
							<li>
								<strong>Your timeline starts with two events:</strong> Two random events are shown in order with older events at the top of the screen, and more recent events at the bottom.
							</li>
							<li>
								<strong>Draw a random event:</strong> Click/Tap the Draw New Event Button.
							</li>
							<li>
								<strong>Read and Choose:</strong> Figure out where this new event belongs on your timeline. Click/Tap the buttons between the events in your timeline to choose its location. If you are right, it is added to your timeline and you draw a new event. If you are wrong, the event goes to the side, and you lose a heart. You can draw a new event or try the missed event again.
							</li>
							<li>
								<strong>Win, or maybe lose:</strong> A standard game ends when you’ve got ten events in your timeline, or when you’ve lost all three hearts. You can change both numbers when you set up a game.
							</li>
						</ol>
					</section>

					{/* Features section */}
					<section className="space-y-4">
						<div className="inline-flex items-center gap-2 text-primary">
							<Globe className="h-6 w-6" />
							<h2 className="text-2xl font-bold">Features</h2>
						</div>
						<ul className="space-y-3 text-muted-foreground leading-relaxed">
							<li className="flex items-start gap-3">
								<span className="mt-1">🌍</span>
								<span>More than 400 events, from hundreds of millions of years ago to the 2020s</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🎯</span>
								<span>Multiple difficulty levels to suit all knowledge bases</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🎯</span>
								<span>Topic filters, so that you can focus only on Sports History, Art History, Military History, or a combination of any Topics</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🎯</span>
								<span>Geographic filters, so that you can focus only on European History, Ancient South American History, Greek History, or any combination</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">📊</span>
								<span>Your own results when you’re signed in: games won, how often you’re right on the first try, and your winning streaks</span>
							</li>
						</ul>
					</section>
					<section className="space-y-4">

						<div className="inline-flex items-center gap-2 text-primary">
							<Globe className="h-6 w-6" />
							<h2 className="text-2xl font-bold">Planned Features</h2>
						</div>
						<ul className="space-y-3 text-muted-foreground leading-relaxed">
							<li className="flex items-start gap-3">
								<span className="mt-1">🌍</span>
								<span>More historical events to work with, in every category and age.</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🌍</span>
								<span>Curriculum-related historical events.</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🌍</span>
								<span>Your own sets of events, for example for a class</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">👥</span>
								<span>Multiplayer games, competitive or cooperative, with each player on their own device</span>
							</li>
							<li className="flex items-start gap-3">
								<span className="mt-1">🎨</span>
								<span>A prettier interface</span>
							</li>
						</ul>
					</section>

					{/* Who makes it, and how events are checked */}
					<section className="space-y-4">
						<div className="inline-flex items-center gap-2 text-primary">
							<Users className="h-6 w-6" />
							<h2 className="text-2xl font-bold">Who Makes Common Era?</h2>
						</div>
						<p className="text-muted-foreground leading-relaxed">
							Common Era was made by Alex Brown, to make learning history fun and to show how events connect. Alex is currently the only person adding and evaluating events.
						</p>
						<p className="text-muted-foreground leading-relaxed">
							Every event players send in is reviewed before it goes into the game, to check the date and make sure the card doesn’t give away the year. Many events list their sources, so you can read more or check them yourself.
						</p>
					</section>

					{/* The invitation to add events. The button goes to the form, which
					    sends signed-out visitors to sign in first and then back. */}
					<section className="space-y-4 border rounded-lg p-6">
						<div className="inline-flex items-center gap-2 text-primary">
							<PenLine className="h-6 w-6" />
							<h2 className="text-2xl font-bold">Add Your Own History</h2>
						</div>
						<p className="text-muted-foreground leading-relaxed">
							One person can’t know everyone’s history, so the game needs yours. What did everyone learn at school in your country that the rest of the world has never heard of? What happened in your town, your sport or your line of work?
						</p>
						<p className="text-muted-foreground leading-relaxed">
							Sign up with your email address, with no password to remember, and send in your first event. Once it’s published, anyone who plays might draw it.
						</p>
						{/* asChild: the link itself gets the button's looks */}
						<Button asChild size="lg" className="w-full sm:w-auto">
							<Link to="/my-events/new">Sign up and add an event</Link>
						</Button>
					</section>

					{/* Call to action */}
					<section className="text-center pt-8">
						<p className="text-muted-foreground mb-6">
							Ready to test your historical knowledge?
						</p>
						<div className="flex flex-col sm:flex-row gap-4 justify-center">
							<Link to="/new-game">
								<Button size="lg" className="w-full sm:w-auto">
									Create New Game
								</Button>
							</Link>
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}
