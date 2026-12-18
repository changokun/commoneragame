/**
 * App configuration - the single place that reads build-time settings.
 *
 * WHY THIS FILE EXISTS:
 * The API base URL used to be read (with a hard-coded production fallback)
 * in over a dozen places. A silent fallback hides misconfiguration: a dev
 * build missing its .env would quietly talk to production. Now the URL is
 * REQUIRED, read in one place, and a missing value is a loud, early failure.
 *
 * HOW VITE ENV VARS WORK:
 * Vite replaces `import.meta.env.VITE_*` with literal values at build time,
 * taken from .env files (only variables prefixed with VITE_ are exposed to
 * browser code). So "missing" here means it was missing when the app was built.
 */

/**
 * Thrown when a required setting is absent. A named class lets main.tsx
 * tell configuration problems apart from other startup errors.
 */
export class ConfigError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ConfigError";
	}
}

/**
 * Get the backend API base URL, e.g. "https://example.com/common-era".
 *
 * The value is read on EVERY call rather than cached in a module-level
 * constant. That costs nothing, and it lets tests change the value per test
 * with `vi.stubEnv('VITE_API_URL', ...)`; a constant would be frozen at import.
 *
 * @returns The base URL with any trailing slash removed, so callers can
 *          always write `${getApiUrl()}/games` without producing "//games".
 * @throws ConfigError if VITE_API_URL is missing or blank.
 */
export function getApiUrl(): string {
	const raw = import.meta.env.VITE_API_URL;

	if (typeof raw !== "string" || raw.trim() === "") {
		throw new ConfigError(
			"VITE_API_URL is not set. Copy .env.example to .env and set the API base URL, then restart the dev server or rebuild."
		);
	}

	// Strip trailing slashes: "https://x.com/api/" -> "https://x.com/api"
	return raw.trim().replace(/\/+$/, "");
}

/**
 * Get the key that tells the API's shared contact endpoint which site a
 * message comes from.
 *
 * It is NOT a secret: like every VITE_ value it ends up in the browser code,
 * where anyone can read it. All it allows is sending us a message, and the API
 * limits how many each visitor can send.
 *
 * Unlike getApiUrl(), a missing key doesn't throw: the rest of the game works
 * without it, so ContactForm just says it's unavailable. vite.config.ts stops a
 * production build without the key, so that can't reach players unnoticed.
 *
 * @returns The key, or null if VITE_CONTACT_API_KEY is missing or blank.
 */
export function getContactApiKey(): string | null {
	return import.meta.env.VITE_CONTACT_API_KEY?.trim() || null;
}
