/**
 * Tests for the account service (sign-in by emailed code).
 * fetch is replaced with a fake that answers by URL, so no API is needed.
 * Each test reloads the module (vi.resetModules) because it caches the
 * stored account.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

// The bot check has its own tests; here it just returns something to send.
vi.mock("./botCheck", () => ({ solveBotCheck: vi.fn(async () => "SOLUTION") }));

const API = "http://api.test";

/** A fake fetch that answers each path with the given status and body. */
function fakeApi(routes: Record<string, { status?: number; body: unknown }>) {
	const fetchMock = vi.fn(async (url: string) => {
		const path = url.replace(API, "");
		const route = routes[path];
		if (!route) throw new Error(`unexpected request ${path}`);
		return new Response(JSON.stringify(route.body), { status: route.status ?? 200 });
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

/** A fresh copy of the module, with empty storage. */
async function load() {
	vi.resetModules();
	return import("./account");
}

const account = { _id: "p1", username: "Ada", email: "ada@example.com", emailVerified: true, contributorBlocked: false };

describe("account service", () => {
	beforeEach(() => {
		localStorage.clear();
		vi.stubEnv("VITE_API_URL", API);
	});

	it("sends a bot check's solution when asking for a code", async () => {
		const fetchMock = fakeApi({ "/auth/code": { body: { sent: true } } });
		const { requestCode } = await load();
		await requestCode("ada@example.com");
		const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(JSON.parse(options.body as string)).toEqual({ email: "ada@example.com", altcha: "SOLUTION" });
	});

	it("sends the hidden field only when something filled it in", async () => {
		const fetchMock = fakeApi({ "/auth/code": { body: { sent: true } } });
		const { requestCode } = await load();
		await requestCode("ada@example.com", { honeypot: "spam" });
		const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(JSON.parse(options.body as string)).toMatchObject({ hp_topic: "spam" });
	});

	it("sends the answer with its question's token", async () => {
		const fetchMock = fakeApi({
			"/auth/question?lang=en": { body: { question: "What year came right after 1999?", questionToken: "Q" } },
			"/auth/code": { body: { sent: true } },
		});
		const { getSignInQuestion, requestCode } = await load();
		expect(await getSignInQuestion("en")).toEqual({ text: "What year came right after 1999?", token: "Q" });
		await requestCode("ada@example.com", { answer: "2000", questionToken: "Q" });
		const [, options] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
		expect(JSON.parse(options.body as string)).toMatchObject({ answer: "2000", questionToken: "Q" });
	});

	it("goes on without a question when the API has none, or fails", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		fakeApi({ "/auth/question?lang=en": { body: { question: null } } });
		const { getSignInQuestion } = await load();
		expect(await getSignInQuestion("en")).toBeNull();
		fakeApi({ "/auth/question?lang=en": { status: 404, body: {} } });
		expect(await getSignInQuestion("en")).toBeNull();
	});

	it("signs an existing account in: stores its token, id and details", async () => {
		fakeApi({ "/auth/verify": { body: { token: "T", account } } });
		const { verifyCode, getStoredAccount } = await load();
		const result = await verifyCode("ada@example.com", "ABCD-2345");
		expect(result).toEqual({ kind: "signedIn", account });
		expect(localStorage.getItem("CE-JWT")).toBe("T");
		expect(localStorage.getItem("CE-PlayerId")).toBe("p1");
		expect(getStoredAccount()?.username).toBe("Ada");
	});

	it("asks for a username for a new email, and stores nothing yet", async () => {
		fakeApi({ "/auth/verify": { body: { needsUsername: true, signupToken: "S" } } });
		const { verifyCode, getStoredAccount } = await load();
		expect(await verifyCode("new@example.com", "ABCD-2345")).toEqual({ kind: "needsUsername", signupToken: "S" });
		expect(getStoredAccount()).toBeNull();
	});

	it("claims the unfinished game after signing in", async () => {
		localStorage.setItem("CE-currentGameId", "g1");
		const fetchMock = fakeApi({
			"/auth/signup": { status: 201, body: { token: "T", account } },
			"/auth/claim-game": { body: { claimed: true } },
		});
		const { completeSignup } = await load();
		await completeSignup("S", "Ada");
		const claim = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/claim-game"));
		expect(claim).toBeTruthy();
		expect(JSON.parse(String(claim![1]!.body))).toEqual({ gameId: "g1" });
		expect((claim![1]!.headers as Record<string, string>).Authorization).toBe("Bearer T");
	});

	it("turns an API refusal into an AccountError with the API's words", async () => {
		fakeApi({ "/auth/verify": { status: 400, body: { message: "That code isn’t right.", attemptsLeft: 3 } } });
		const { verifyCode, AccountError } = await load();
		const err = await verifyCode("ada@example.com", "WRONG").catch((e) => e);
		expect(err).toBeInstanceOf(AccountError);
		expect(err.message).toBe("That code isn’t right.");
		expect(err.attemptsLeft).toBe(3);
	});

	it("signs out: forgets the token and the account", async () => {
		fakeApi({ "/auth/verify": { body: { token: "T", account } } });
		const { verifyCode, signOut, getStoredAccount } = await load();
		await verifyCode("ada@example.com", "ABCD-2345");
		signOut();
		expect(localStorage.getItem("CE-JWT")).toBeNull();
		expect(getStoredAccount()).toBeNull();
	});

	it("ignores an account check that comes back after signing out", async () => {
		fakeApi({ "/auth/verify": { body: { token: "T", account } } });
		const { verifyCode, refreshAccount, signOut, getStoredAccount } = await load();
		await verifyCode("ada@example.com", "ABCD-2345");
		// /auth/me answers only after the player has signed out.
		vi.stubGlobal("fetch", vi.fn(async () => {
			signOut();
			return new Response(JSON.stringify({ account }), { status: 200 });
		}));
		await refreshAccount();
		expect(getStoredAccount()).toBeNull();
	});

	it("signs out when the API no longer accepts the token", async () => {
		fakeApi({
			"/auth/verify": { body: { token: "T", account } },
			"/auth/me": { status: 401, body: { message: "Token expired" } },
		});
		const { verifyCode, refreshAccount, getStoredAccount } = await load();
		await verifyCode("ada@example.com", "ABCD-2345");
		expect(await refreshAccount()).toBeNull();
		expect(getStoredAccount()).toBeNull();
	});
});

describe("a guest who signs in", () => {
	const guest = () => {
		localStorage.setItem("CE-JWT", "GUEST");
		localStorage.setItem("CE-PlayerId", "g");
		localStorage.setItem("CE-guest", "Sam");
	};

	it("gives the account the guest's games", async () => {
		const { verifyCode } = await load();
		guest();
		const fetchMock = fakeApi({ "/auth/verify": { body: { token: "T", account } }, "/auth/claim-guest": { body: { claimed: 1 } } });
		await verifyCode(account.email, "CODE");
		const claim = fetchMock.mock.calls.find(([url]) => url.endsWith("/claim-guest")) as unknown as [string, RequestInit];
		expect(JSON.parse(String(claim[1].body))).toEqual({ guestToken: "GUEST" });
		expect([localStorage.getItem("CE-JWT"), localStorage.getItem("CE-guest"), localStorage.getItem("CE-guestToClaim")]).toEqual(["T", null, null]);
	});

	it("tries again later when that fails", async () => {
		const { verifyCode, claimGuest } = await load();
		guest();
		vi.spyOn(console, "warn").mockImplementation(() => {});
		fakeApi({ "/auth/verify": { body: { token: "T", account } }, "/auth/claim-guest": { status: 500, body: {} } });
		await verifyCode(account.email, "CODE");
		expect(localStorage.getItem("CE-guestToClaim")).toBe("GUEST");
		fakeApi({ "/auth/claim-guest": { body: { claimed: 1 } } });
		await claimGuest();
		expect(localStorage.getItem("CE-guestToClaim")).toBeNull();
	});
});
