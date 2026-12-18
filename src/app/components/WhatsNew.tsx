import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import type { NewsPost, PostLink } from "../content/whatsNew";

interface WhatsNewProps {
	/** The post to show (the homepage passes the newest one) */
	post: NewsPost;
}

/** "2026-12-18" -> "December 18, 2026", read as a calendar day (no timezone shift). */
function longDate(isoDay: string): string {
	return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

interface NewsLinkProps {
	link: PostLink;
	/** Button style: "outline" for the post's action, "link" for "read more" */
	variant: "outline" | "link";
}

/**
 * A link styled as a button, for both kinds of address: React Router's
 * <Link> for this site's pages (no page reload), a plain <a> for anything
 * else. `asChild` makes Button pass its styles to the element directly
 * inside it, so that element must be the link itself.
 */
function NewsLink({ link, variant }: NewsLinkProps) {
	const content = (
		<>
			{link.label}
			<ArrowRight aria-hidden="true" />
		</>
	);
	return (
		<Button asChild variant={variant}>
			{link.to.startsWith("/") ? <Link to={link.to}>{content}</Link> : <a href={link.to}>{content}</a>}
		</Button>
	);
}

/**
 * The homepage's "What's new" section: one post, or the teaser of a longer
 * one. The posts themselves are in content/whatsNew.ts.
 */
export function WhatsNew({ post }: WhatsNewProps) {
	return (
		<section aria-labelledby="whats-new" className="max-w-2xl w-full mx-auto border-t border-border pt-8 space-y-4">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
				<h2 id="whats-new" className="font-medium">What’s new</h2>
				<time dateTime={post.date}>{longDate(post.date)}</time>
			</div>
			<h3 className="text-2xl font-bold">{post.title}</h3>
			{post.paragraphs.map((text) => (
				<p key={text} className="leading-relaxed text-muted-foreground">{text}</p>
			))}
			{(post.action || post.more) && (
				<div className="flex flex-wrap gap-2 pt-2">
					{post.action && <NewsLink link={post.action} variant="outline" />}
					{post.more && <NewsLink link={post.more} variant="link" />}
				</div>
			)}
		</section>
	);
}
