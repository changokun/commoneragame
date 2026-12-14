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
