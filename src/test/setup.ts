/**
 * Test Setup File for Vitest
 *
 * This file is automatically imported before each test file.
 * It sets up the testing environment with Jest DOM matchers.
 */
import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// VITE_API_URL is required (src/app/config.ts throws without it), but .env is
// not in git, so tests must not depend on it. Provide a harmless default here;
// individual tests can still override it with vi.stubEnv().
vi.stubEnv('VITE_API_URL', 'https://test-api.example.com');

// jsdom has no layout, so no ResizeObserver either. Radix's Switch measures
// itself with one; a stand-in that never reports anything is enough here.
globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
};
