/**
 * Tests for the bot check. The puzzle comes from ALTCHA's own library, made
 * easy. jsdom has no Web Workers, so solveChallengeWorkers is swapped for the
 * same library's one-thread solver, which gives the same kind of solution.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createChallenge, pbkdf2, solveChallenge, solveChallengeWorkers, verifySolution } from "altcha/lib";
import { solveBotCheck } from "./botCheck";

vi.mock("altcha/lib", async (importOriginal) => {
	const real = await importOriginal<typeof import("altcha/lib")>();
	return { ...real, solveChallengeWorkers: vi.fn() };
});
vi.mock("altcha/workers/pbkdf2?worker", () => ({ default: class {} }));

const SECRET = "test-secret";

/** A fake fetch that always gives this answer. */
function answerWith(body: unknown, status = 200) {
	const fetchMock = vi.fn(async (_url: URL) => new Response(JSON.stringify(body), { status }));
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

describe("solveBotCheck", () => {
	beforeEach(() => {
		vi.stubEnv("VITE_API_URL", "https://api.test/common-era");
		vi.spyOn(console, "warn").mockImplementation(() => {});
		vi.mocked(solveChallengeWorkers).mockImplementation(({ challenge }) =>
			solveChallenge({ challenge, deriveKey: pbkdf2.deriveKey }),
		);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("solves the API's puzzle and packs a solution that checks out", async () => {
		const fetchMock = answerWith(
			await createChallenge({
				algorithm: "PBKDF2/SHA-256",
				cost: 1,
				counter: 5,
				deriveKey: pbkdf2.deriveKey,
				hmacSignatureSecret: SECRET,
			}),
		);
		const payload = await solveBotCheck("common-era:auth-code");

		// At the server's root, not under /common-era.
		const url = fetchMock.mock.calls[0][0];
		expect(url.origin + url.pathname).toBe("https://api.test/altcha/challenge");
		expect(url.searchParams.get("purpose")).toBe("common-era:auth-code");

		const { challenge, solution } = JSON.parse(atob(payload!));
		const result = await verifySolution({
			challenge,
			solution,
			deriveKey: pbkdf2.deriveKey,
			hmacSignatureSecret: SECRET,
		});
		expect(result.verified).toBe(true);
	});

	it("gives undefined, not an error, when the API has no puzzle", async () => {
		answerWith({ message: "Challenges are not available" }, 503);
		expect(await solveBotCheck("common-era:auth-code")).toBeUndefined();
	});

	it("gives undefined when the puzzle isn't solved in time", async () => {
		answerWith({ parameters: {} });
		vi.mocked(solveChallengeWorkers).mockResolvedValue(null);
		expect(await solveBotCheck("common-era:auth-code")).toBeUndefined();
	});

	it("gives undefined when the API can't be reached", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
		expect(await solveBotCheck("common-era:auth-code")).toBeUndefined();
	});
});
