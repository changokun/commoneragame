import { useRef } from "react";
import { act, render, screen } from "@testing-library/react";
import { SlidingPane, type LeavingRef } from "./SlidingPane";

/** jsdom has no animations, so these only write down what they were asked. */
let slides: { text: string | null; from: unknown; to: unknown; animation: { onfinish?: () => void } }[];
let reducedMotion = false;

beforeEach(() => {
	slides = [];
	reducedMotion = false;
	Element.prototype.getAnimations = () => [];
	Element.prototype.animate = function (this: Element, keyframes: unknown) {
		const [from, to] = (keyframes as { transform: string }[]).map((frame) => frame.transform);
		const animation = {};
		slides.push({ text: this.textContent, from, to, animation });
		return animation as Animation;
	};
	vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion }));
});
afterEach(() => {
	vi.unstubAllGlobals();
	// @ts-expect-error: back to how jsdom is
	delete Element.prototype.animate; delete Element.prototype.getAnimations;
});

function Stage({ place }: { place: number }) {
	const leaving: LeavingRef = useRef(null);
	return <div><SlidingPane key={place} place={place} leaving={leaving} className=""><p id="p">Timeline {place}</p></SlidingPane></div>;
}

it("slides in the direction of the tabs, and removes the copy afterwards", () => {
	const { rerender, container } = render(<Stage place={0} />);
	expect(slides).toEqual([]); // nothing to slide away from yet

	rerender(<Stage place={2} />);
	expect(slides).toMatchObject([
		{ text: "Timeline 2", from: "translateX(100%)", to: "none" },
		{ text: "Timeline 0", from: "none", to: "translateX(-100%)" },
	]);
	const copy = screen.getByText("Timeline 0");
	expect(copy.closest("[aria-hidden]")).toHaveAttribute("inert");
	expect(container.querySelectorAll("#p")).toHaveLength(1);
	act(() => slides[1].animation.onfinish!());
	expect(screen.queryByText("Timeline 0")).not.toBeInTheDocument();

	rerender(<Stage place={1} />);
	expect(slides[2]).toMatchObject({ text: "Timeline 1", from: "translateX(-100%)" });
	// Switched again before it was done: only the newest copy stays
	rerender(<Stage place={0} />);
	expect(screen.queryByText("Timeline 2")).not.toBeInTheDocument();
});

it("just switches for people who want less motion", () => {
	reducedMotion = true;
	const { rerender } = render(<Stage place={0} />);
	rerender(<Stage place={1} />);
	expect(slides).toEqual([]);
	expect(screen.queryByText("Timeline 0")).not.toBeInTheDocument();
});
