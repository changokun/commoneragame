import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../components/ui/button";

interface SourceLinkProps {
	href: string;
	children: ReactNode;
}

/** A link to another site, opened in a new tab so the game stays open. */
function SourceLink({ href, children }: SourceLinkProps) {
	return (
		// rel="noopener": the new page can't control this one.
		<a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
			{children}
		</a>
	);
}

/**
 * WhyCePage (/why-ce): where the game's name comes from, and how BCE and CE
 * relate to BC and AD. Linked from the footer as "Why CE?".
 *
 * This is the ONLY page that mentions BC and AD. Everywhere else the game
 * says BCE and CE.
 */
export function WhyCePage() {
	return (
		<div className="max-w-3xl w-full mx-auto space-y-10">
			<div className="text-center space-y-4">
				<h1 className="text-4xl md:text-5xl font-bold tracking-tight">Why “Common Era”?</h1>
				<p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
					The game is named after the era we’re living in.
				</p>
			</div>

			<section className="space-y-4">
				<h2 className="text-2xl font-bold">The same years, without the religion</h2>
				<p className="text-muted-foreground leading-relaxed">
					<strong className="text-foreground">CE</strong> means “Common Era”, and <strong className="text-foreground">BCE</strong> means “Before the Common Era”. They match AD and BC exactly, so no year changes its number. AD is short for <i lang="la">anno Domini</i>, Latin for “in the year of the Lord”, and BC means “before Christ”. CE and BCE are the secular way to say the same thing, for people of any religion or none.
				</p>
				{/* Two examples, since "the same year" is easier to see than to read */}
				<ul className="grid gap-4 sm:grid-cols-2 text-center">
					<li className="rounded-xl border p-4"><strong>44 BCE</strong> is the same year as <strong>44 BC</strong></li>
					<li className="rounded-xl border p-4"><strong>1969 CE</strong> is the same year as <strong>AD 1969</strong></li>
				</ul>
			</section>

			<section className="space-y-4">
				<h2 className="text-2xl font-bold">Where they came from</h2>
				<p className="text-muted-foreground leading-relaxed">
					Around the year 525, a monk named Dionysius Exiguus began counting years from when he believed Jesus was born, instead of from the reign of a Roman emperor. Two centuries later, the English monk Bede also counted backward from that point. He had no zero between them, so 1 BCE is followed directly by 1 CE. Most historians now think Jesus was born a few years earlier than Dionysius worked out.
				</p>
				<p className="text-muted-foreground leading-relaxed">
					“Common Era” isn’t a new idea either. Writers were using the phrase in English by the early 1700s, and before that they said “Vulgar Era”, back when “vulgar” just meant “ordinary”. The starting point still comes from Christianity, and plenty of people still write BC and AD. We chose the name that belongs to everyone, because history does too.
				</p>
			</section>

			<section className="space-y-2">
				<h2 className="text-2xl font-bold">Read more</h2>
				<ul className="list-disc pl-5 space-y-2 text-muted-foreground">
					<li><SourceLink href="https://en.wikipedia.org/wiki/Common_Era">Common Era on Wikipedia</SourceLink></li>
					<li><SourceLink href="https://www.dictionary.com/articles/should-we-use-bce-instead-of-bc">What’s the difference between BCE and BC? on Dictionary.com</SourceLink></li>
				</ul>
			</section>

			<div className="text-center">
				{/* asChild: Button lends its looks to the link inside, so this stays a real link */}
				<Button asChild><Link to="/new-game">Play a game</Link></Button>
			</div>
		</div>
	);
}
