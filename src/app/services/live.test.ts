/** Tests for live updates: saying who we are, falling back to asking, and coming back. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeWebSocket } from "../../test/fakeWebSocket";
import { openLiveGame, type LiveGame } from "./live";

let live: LiveGame;
const onMessage = vi.fn();
const onConnection = vi.fn();
const fetchMock = vi.fn(async () => new Response(JSON.stringify({ _id: "g1" })));

beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	FakeWebSocket.all = [];
	vi.stubGlobal("WebSocket", FakeWebSocket);
	vi.stubGlobal("fetch", fetchMock);
	localStorage.setItem("CE-JWT", "T");
	live = openLiveGame("g1", onMessage, onConnection);
});
afterEach(() => {
	live.close();
	vi.useRealTimers();
});

describe("openLiveGame", () => {
	it("says which game and who, and is connected once the game arrives", () => {
		const [socket] = FakeWebSocket.all;
		expect(socket.url).toMatch(/^ws.*\/live$/);
		socket.open();
		expect(socket.sent).toEqual([{ type: "hello", gameId: "g1", token: "T" }]);
		expect(onConnection).not.toHaveBeenCalled();
		socket.receive({ type: "game", game: { _id: "g1" } });
		expect(onConnection).toHaveBeenCalledWith(true);
	});

	it("asks for the game while there's no connection, and stops once it's back", async () => {
		FakeWebSocket.all[0].drop();
		expect(onConnection).toHaveBeenCalledWith(false);
		await vi.advanceTimersByTimeAsync(4_100);
		expect(onMessage).toHaveBeenCalledWith({ type: "game", game: { _id: "g1" } });
		const socket = FakeWebSocket.all.at(-1)!;
		expect(FakeWebSocket.all.length).toBe(2);
		socket.open();
		socket.receive({ type: "game", game: { _id: "g1" } });
		fetchMock.mockClear();
		await vi.advanceTimersByTimeAsync(10_000);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("sends only the last gap of a quick movement", () => {
		const [socket] = FakeWebSocket.all;
		socket.open();
		live.consider({ earlierEventId: "e1" });
		live.consider({ earlierEventId: "e2" });
		vi.advanceTimersByTime(200);
		expect(socket.sent.slice(1)).toEqual([{ type: "consider", gap: { earlierEventId: "e2" } }]);
	});

	it("stays away after close()", async () => {
		live.close();
		FakeWebSocket.all[0].drop();
		await vi.advanceTimersByTimeAsync(30_000);
		expect(FakeWebSocket.all).toHaveLength(1);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
