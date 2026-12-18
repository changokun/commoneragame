import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

/** The units a setup date can have; the API reads the same words. */
export const TIME_SUFFIX_OPTIONS = [
	"billion years ago",
	"million years ago",
	"thousand years ago",
	"years ago",
	"BCE",
	"CE",
];

interface CompositeDateInputProps {
	/** What the date is for, e.g. "Beginning from": read out by screen readers */
	label: string;
	/** The numeric part of the date (e.g. "42") */
	numberValue: string;
	/** The unit (e.g. "million years ago") */
	suffixValue: string;
	onNumberChange: (value: string) => void;
	onSuffixChange: (value: string) => void;
	placeholder?: string;
}

/**
 * A date such as "42 million years ago" as a number field plus a dropdown of
 * units. Used by the New Game form and the admin preset editor. The parent
 * owns both values (a "controlled" component) and joins them for the API.
 */
export function CompositeDateInput({ label, numberValue, suffixValue, onNumberChange, onSuffixChange, placeholder }: CompositeDateInputProps) {
	return (
		<div className="flex gap-2">
			<Input
				type="text"
				inputMode="decimal"
				aria-label={label}
				value={numberValue}
				onChange={(e) => {
					// Digits and one decimal point ("13.8 billion years ago").
					const [whole, ...rest] = e.target.value.replace(/[^\d.]/g, "").split(".");
					onNumberChange(rest.length ? `${whole}.${rest.join("")}` : whole);
				}}
				placeholder={placeholder}
				className="flex-1"
			/>
			<Select value={suffixValue} onValueChange={onSuffixChange}>
				<SelectTrigger className="w-44 sm:w-48" aria-label={`${label}: unit`}>
					<SelectValue placeholder="Select suffix" />
				</SelectTrigger>
				<SelectContent>
					{TIME_SUFFIX_OPTIONS.map((suffix) => (
						<SelectItem key={suffix} value={suffix}>
							{suffix}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
