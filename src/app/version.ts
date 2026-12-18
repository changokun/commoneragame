/**
 * This build's version, e.g. "2026.12.18 · 9fa9a5a" (commit date and hash).
 * vite.config.ts puts the value in place of __APP_VERSION__ when it builds or
 * starts the dev server; `declare` only tells TypeScript that the name exists.
 */
declare const __APP_VERSION__: string;

export const APP_VERSION: string = __APP_VERSION__;
