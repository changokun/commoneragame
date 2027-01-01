import { useNavigate } from "react-router";
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
	AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";

interface SignInAgainDialogProps {
	isOpen: boolean;
	gameId: string;
	/** "Just watch" or the Escape key */
	onDismiss: () => void;
}

/**
 * SignInAgainDialog: the game belongs to an account, and its player was signed
 * out. A move the API refused isn't lost: its card is still drawn when the game
 * reloads.
 */
export function SignInAgainDialog({ isOpen, gameId, onDismiss }: SignInAgainDialogProps) {
	const navigate = useNavigate();
	return (
		<AlertDialog open={isOpen} onOpenChange={(open) => { if (!open) onDismiss(); }}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Sign in to keep playing</AlertDialogTitle>
					<AlertDialogDescription>
						This game belongs to an account, and you’re signed out. Sign in to carry on where you left off.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Just watch</AlertDialogCancel>
					<AlertDialogAction onClick={() => navigate(`/sign-in?next=/play/${gameId}`)}>Sign in</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

interface SeatLostDialogProps {
	isOpen: boolean;
	onDismiss: () => void;
}

/** SeatLostDialog: a guest's place in the game has expired, so they can only watch. */
export function SeatLostDialog({ isOpen, onDismiss }: SeatLostDialogProps) {
	return (
		<AlertDialog open={isOpen} onOpenChange={(open) => { if (!open) onDismiss(); }}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Your place has expired</AlertDialogTitle>
					<AlertDialogDescription>
						We keep a guest’s place for 30 days after they last played. You can still watch this game.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogAction>Watch</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
