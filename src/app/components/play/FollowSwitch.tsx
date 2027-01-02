import { Switch } from "../ui/switch";

export interface FollowSwitchProps {
	isOn: boolean;
	onChange: (isOn: boolean) => void;
}

/**
 * FollowSwitch: for a player who waits, on several devices. On, this screen
 * shows what the current player sees, and scrolls along with them.
 */
export function FollowSwitch({ isOn, onChange }: FollowSwitchProps) {
	return (
		// Inside a <label>, so that a click on the words works too.
		<label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium">
			<Switch checked={isOn} onCheckedChange={onChange} />
			Follow their moves
		</label>
	);
}
