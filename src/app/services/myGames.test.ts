/** Tests for the signed-in player's results and current game (myGames.ts). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setAuth, getToken } from "./auth";
import { getStoredAccount } from "./account";
import { getMyCurrentGameId, getMyStats } from "./myGames";

const answer = (status: number, body: unknown) => {
	const mock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
	vi.stubGlobal("fetch", mock);
	return mock;
};

beforeEach(() => {
	localStorage.clear();
	setAuth("T", "p1");
});

describe("myGames", () => {
	it("asks with the account's token", async () => {
		const mock = answer(200, { gameId: "g1" });
		expect(await getMyCurrentGameId()).toBe("g1");
		expect(mock.mock.calls[0][0]).toMatch(/\/auth\/me\/current-game$/);
		expect(mock.mock.calls[0][1]!.headers).toEqual({ Authorization: "Bearer T" });
	});

	it("signs out when the token has expired", async () => {
		answer(401, {});
		await expect(getMyStats()).rejects.toMatchObject({ status: 401 });
		expect(getToken()).toBeNull();
		expect(getStoredAccount()).toBeNull();
	});

	it("stays signed in after any other error", async () => {
		answer(500, {});
		await expect(getMyStats()).rejects.toMatchObject({ status: 500 });
		expect(getToken()).toBe("T");
	});
});
