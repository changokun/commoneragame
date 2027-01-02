import { fireEvent, render } from "@testing-library/react";
import { Timeline } from "./Timeline";
import { cacheEvents } from "../services/storage";
import type { ScrollMemory } from "../hooks/useKeptScroll";

// jsdom has no layout, so this makes one: a 400px high window on a list where
// everything is 100px high, and the gaps and the space at the top count too.
const ids = ["a", "b", "c", "d", "e", "f"];
beforeEach(() => {
	cacheEvents("g1", ids.map((id, index) => ({ _id: id, title: `Event ${id}`, description: "", date: `19${index}0-01-01T00:00:00.000Z` })) as never);
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
		const list = this.closest(".timeline:not(.event-card)")!;
		if (this === list) return { top: 0, height: 400 } as DOMRect;
		return { top: [...list.children].indexOf(this) * 100 - list.scrollTop, height: 100 } as DOMRect;
	});
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

const show = (memory: ScrollMemory, seat: number, props = {}) => render(
	<Timeline key={seat} events={ids} gameId="g1" drawnCard={null} allExpanded={null} onExpandChange={() => {}} guideClass="guide-0" scrollMemory={memory} scrollKey={seat} {...props} />,
);
const list = (container: HTMLElement) => container.querySelector<HTMLElement>(".timeline:not(.event-card)")!;
const scrollTo = (element: HTMLElement, top: number) => { element.scrollTop = top; fireEvent.scroll(element); };
const topOf = (container: HTMLElement, id: string) => container.querySelector(`[data-event-id="${id}"]`)!.getBoundingClientRect().top;

it("comes back where it was left, each timeline at its own place", () => {
	const memory: ScrollMemory = new Map();
	const first = show(memory, 0);
	scrollTo(list(first.container), 730);
	first.unmount();
	const other = show(memory, 1);
	expect(list(other.container).scrollTop).toBe(0);
	scrollTo(list(other.container), 310);
	other.unmount();
	expect(list(show(memory, 0).container).scrollTop).toBe(730);
	expect(list(show(memory, 1).container).scrollTop).toBe(310);
});

it("keeps the same card in place when the gaps are gone, or a card was added above it", () => {
	const memory: ScrollMemory = new Map();
	const first = show(memory, 0, { events: ids.slice(1) });
	scrollTo(list(first.container), 530);
	const { eventId } = memory.get(0)!;
	const before = topOf(first.container, eventId);
	first.unmount();
	const added = show(memory, 0);
	expect(topOf(added.container, eventId)).toBe(before);
	added.unmount();
	const noGaps = show(memory, 0, { hideGaps: true });
	expect(topOf(noGaps.container, eventId)).toBe(before);
	// The scroll event from restoring it isn't the player's
	fireEvent.scroll(list(noGaps.container));
	expect(memory.get(0)).toEqual({ eventId, offset: before - 200 });
});
