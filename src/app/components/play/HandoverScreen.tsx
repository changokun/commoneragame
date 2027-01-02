import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "../ui/button";

interface HandoverScreenProps {
	/** Who has to get the device */
	name: string;
	/** How the move before it went, in one sentence */
	lastMove?: string;
	/** Called when that player has it */
	onReady: () => void;
}

/**
 * HandoverScreen: "Pass to Sam", between two turns of a competitive game on one
 * shared device. It covers the whole page, so that the next player starts on
 * their own timeline and nobody takes the last one for theirs.
 *
 * It's a Radix dialog, which moves the focus into it: screen readers read it
 * out, and Enter presses the button. Escape doesn't close it, because somebody
 * has to say that they have the device.
 */
export function HandoverScreen({ name, lastMove, onReady }: HandoverScreenProps) {
	return (
		<DialogPrimitive.Root open>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Content
					aria-modal="true"
					onEscapeKeyDown={(event) => event.preventDefault()}
					{...(lastMove ? {} : { "aria-describedby": undefined })}
					className="fixed inset-0 z-[1000] flex flex-col items-center justify-center gap-6 bg-background px-6 text-center"
				>
					{lastMove && <DialogPrimitive.Description className="max-w-md text-muted-foreground">{lastMove}</DialogPrimitive.Description>}
					<DialogPrimitive.Title className="max-w-full break-words text-5xl font-bold tracking-tight">Pass to {name}</DialogPrimitive.Title>
					<Button size="lg" onClick={onReady}>I’m {name}, show my timeline</Button>
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}
