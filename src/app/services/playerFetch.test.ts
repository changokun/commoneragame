/**
 * Tests for playerFetch() in auth.ts: player API calls carry the token, and a
 * token the API rejects (401) is replaced once instead of breaking every call
 * until the player clears their storage.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { playerFetch, onTokenRejected, getToken, getPlayerId, setAuth } from "./auth";

const mockFetch = vi.fn();

/** A Response with a JSON body. */
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** The Authorization header the n-th fetch call sent. */
const authSent = (n: number) => new Headers(mockFetch.mock.calls[n][1].headers).get("Authorization");

beforeEach(() => {
	localStorage.clear();
	mockFetch.mockReset();
	vi.stubGlobal("fetch", mockFetch);
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("playerFetch", () => {
	it("sends the stored token", async () => {
		setAuth("good", "p1");
		mockFetch.mockResolvedValueOnce(json(200, {}));
		const response = await playerFetch("https://api/x", { method: "POST" });
		expect(response.status).toBe(200);
		expect(authSent(0)).toBe("Bearer good");
		expect(mockFetch.mock.calls[0][1].method).toBe("POST");
	});

	it("gets an anonymous token first if there is none", async () => {
		mockFetch
			.mockResolvedValueOnce(json(200, { token: "anon", playerId: "p9" })) // /auth/anonymous
			.mockResolvedValueOnce(json(200, {}));
		await playerFetch("https://api/x");
		expect(mockFetch.mock.calls[0][0]).toMatch(/\/auth\/anonymous$/);
		expect(authSent(1)).toBe("Bearer anon");
	});

	it("replaces a rejected token and retries once, rebuilding the body for the new player", async () => {
		setAuth("expired", "old-player");
		const rejected = vi.fn();
		const unsubscribe = onTokenRejected(rejected);
		mockFetch
			.mockResolvedValueOnce(json(401, { message: "Token expired" }))
			.mockResolvedValueOnce(json(200, { token: "fresh", playerId: "new-player" })) // /auth/anonymous
			.mockResolvedValueOnce(json(201, { _id: "game" }));

		const response = await playerFetch("https://api/games", (playerId) => ({
			method: "POST",
			body: JSON.stringify({ playerId }),
		}));

		expect(response.status).toBe(201);
		expect(mockFetch.mock.calls[0][1].body).toBe(JSON.stringify({ playerId: "old-player" }));
		expect(mockFetch.mock.calls[2][1].body).toBe(JSON.stringify({ playerId: "new-player" }));
		expect(authSent(2)).toBe("Bearer fresh");
		expect(getToken()).toBe("fresh");
		expect(getPlayerId()).toBe("new-player");
		expect(rejected).toHaveBeenCalledTimes(1);
		unsubscribe();
	});

	it("retries only once if the new token is rejected too", async () => {
		setAuth("expired", "p1");
		mockFetch
			.mockResolvedValueOnce(json(401, {}))
			.mockResolvedValueOnce(json(200, { token: "fresh", playerId: "p2" }))
			.mockResolvedValueOnce(json(401, {}));
		const response = await playerFetch("https://api/x");
		expect(response.status).toBe(401);
		expect(mockFetch).toHaveBeenCalledTimes(3);
	});

	it("keeps a token another request already replaced (playerFetch)", async () => {
		setAuth("expired", "p1");
		mockFetch.mockImplementationOnce(async () => {
			setAuth("replaced-meanwhile", "p2"); // e.g. another tab got a new token
			return json(401, {});
		});
		mockFetch.mockResolvedValueOnce(json(200, {}));
		await playerFetch("https://api/x");
		expect(authSent(1)).toBe("Bearer replaced-meanwhile");
		expect(getToken()).toBe("replaced-meanwhile");
	});
});

/**
 * ensureVerifiedAuth keeps its result for the page load in a module-level
 * promise, so each test loads a fresh copy of auth.ts.
 */
describe("ensureVerifiedAuth", () => {
	const freshAuth = async () => {
		vi.resetModules();
		return import("./auth");
	};

	it("keeps a token the API accepts, and checks only once per page load", async () => {
		const auth = await freshAuth();
		auth.setAuth("good", "p1");
		mockFetch.mockResolvedValueOnce(json(200, { account: null })); // /auth/me
		expect(await auth.ensureVerifiedAuth()).toBe("p1");
		expect(await auth.ensureVerifiedAuth()).toBe("p1");
		expect(mockFetch).toHaveBeenCalledTimes(1);
		expect(mockFetch.mock.calls[0][0]).toMatch(/\/auth\/me$/);
	});

	it("replaces a token the API rejects, so the player isn't a spectator in their own game", async () => {
		const auth = await freshAuth();
		auth.setAuth("stale", "gone-player");
		const rejected = vi.fn();
		auth.onTokenRejected(rejected);
		mockFetch
			.mockResolvedValueOnce(json(401, { message: "Invalid token - player not found" }))
			.mockResolvedValueOnce(json(200, { token: "fresh", playerId: "anon" }));
		expect(await auth.ensureVerifiedAuth()).toBe("anon");
		expect(auth.getToken()).toBe("fresh");
		expect(rejected).toHaveBeenCalledTimes(1);
	});

	it("follows a sign-in and a sign-out without a page load", async () => {
		const auth = await freshAuth();
		auth.setAuth("anon-token", "anon");
		mockFetch.mockResolvedValueOnce(json(200, { account: null })); // /auth/me
		expect(await auth.ensureVerifiedAuth()).toBe("anon");
		auth.setAuth("account-token", "ada"); // signs in
		expect(await auth.ensureVerifiedAuth()).toBe("ada");
		auth.clearAuth(); // signs out
		mockFetch.mockResolvedValueOnce(json(200, { token: "t", playerId: "anon" }));
		expect(await auth.ensureVerifiedAuth()).toBe("anon");
	});

	it("trusts the stored token when the API can't be reached", async () => {
		const auth = await freshAuth();
		auth.setAuth("good", "p1");
		mockFetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
		expect(await auth.ensureVerifiedAuth()).toBe("p1");
		expect(auth.getToken()).toBe("good");
	});

	it("tries again after a failure instead of keeping it for the page load", async () => {
		const auth = await freshAuth();
		mockFetch.mockResolvedValueOnce(json(500, {})); // /auth/anonymous fails
		await expect(auth.ensureVerifiedAuth()).rejects.toThrow();
		mockFetch.mockResolvedValueOnce(json(200, { token: "t", playerId: "p" }));
		expect(await auth.ensureVerifiedAuth()).toBe("p");
	});
});
