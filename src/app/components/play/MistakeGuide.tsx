import type { ReactElement } from "react";
import { Button } from "../ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "../ui/popover";

interface MistakeGuideProps {
	/** The one-time explanation of a lost heart; null = hidden */
	text: string | null;
	onDismiss: () => void;
	/** What the balloon points at: one element that passes on its ref (PopoverAnchor's asChild needs that) */
	children: ReactElement;
}

/**
 * MistakeGuide: the balloon that explains a player's first lost heart. It wraps
 * the hearts it points at: those in the header, or in a competitive game the
 * player's own tab.
 */
export function MistakeGuide({ text, onDismiss, children }: MistakeGuideProps) {
	return (
		// onOpenAutoFocus is prevented so it doesn't pull keyboard focus away.
		<Popover open={!!text} onOpenChange={(open) => { if (!open) onDismiss(); }}>
			<PopoverAnchor asChild>{children}</PopoverAnchor>
			<PopoverContent
				side="bottom"
				align="start"
				onOpenAutoFocus={(e) => e.preventDefault()}
				className="mistake-guide bg-guide text-guide-foreground border-0 text-sm"
			>
				<p>{text}</p>
				<Button size="sm" variant="outline" className="mt-3 bg-background text-foreground" onClick={onDismiss}>
					Got it
				</Button>
			</PopoverContent>
		</Popover>
	);
}
