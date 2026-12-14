# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Common Era Game: a browser game where players place historical event cards into a chronological timeline. This repo is **frontend only** (Vite + React 18 + TypeScript + Tailwind v4 + React Router 7). The backend API is a separate service at `VITE_API_URL` (prod: `https://game-phase.sarumino.com/common-era`, local: `http://localhost:3000`). The project began as a Figma Make export (hence `@figma/my-make-file` in package.json, `src/app/components/figma/`, and `guidelines/Guidelines.md`).

## Commands

```bash
npm install
npm run dev              # Vite dev server on http://localhost:5173
npm run build            # production build to dist/
npm test                 # Vitest (watch mode by default)
npx vitest run           # run all tests once
npx vitest run src/app/services/auth.test.ts   # single file
npx vitest run -t "test name"                  # single test by name
npm run test:coverage
```

- Copy `.env.example` to `.env` and set `VITE_API_URL`. It is required: `vite.config.ts` refuses to run without it. Under Vitest, `src/test/setup.ts` stubs it instead.
- Tests use jsdom, Vitest globals, and `@testing-library/jest-dom` (setup in `src/test/setup.ts`); test files sit next to source as `*.test.ts(x)`.
- There is no `tsconfig.json` and no lint script, so type errors are not checked at build time.
- CI: `.github/workflows/ci.yml` runs `npm ci`, `npx vitest run` and `npm run build` (with a placeholder `VITE_API_URL`) on every PR and on every push to `main`.
- Deployment: `dist/` is served by nginx as an SPA (`commoneragame-nginx.config`, fallback to `index.html`).

## Code style (from AGENTS.md)

The user is an experienced backend developer learning React. **Comment heavily**: explain the React pattern or hook being used and *why* (e.g. `// useEffect: fetch game state when gameId changes`), use JSDoc on functions/components, and define a TypeScript interface for all props. Before editing, run `git status --short` and read every modified file. Functional components with hooks only.

## Architecture

**Routing** (`src/app/routes.tsx`): player pages are children of `RootLayout`; `/play/:gameId?` is the game screen. Admin routes (`/admin`, `/admin/events`, `/admin/tags`, edit pages) are top-level and each wrapped in `AdminAuthWrapper`.

**Backend is the source of truth; localStorage is a cache/bridge.** Keys (see `src/app/constants.ts` and `services/`):
- `CE-JWT` / `CE-PlayerId`: anonymous player identity, created on demand by `ensureAuth()` (`services/auth.ts`) via `POST /auth/anonymous`.
- Admin token: separate flow in `services/adminAuth.ts` (`/admin/login`, `/admin/check`); all admin API calls go through `adminFetch()`, which attaches the admin bearer token.
- `CE-currentGameId`: last game, used to resume; cleared on game end.
- `CE-game-event-cache-{gameId}`: per-game event cache shared by `PlayPage` and `Timeline`. Missing events are fetched with `GET /events?ids=...`.
- `ce-numberOfGamesCreated`: simplifies the UI for first-time users.

**Game flow** lives mostly in `src/app/pages/PlayPage.tsx` (large, owns all game state and handlers) and `src/app/components/Timeline.tsx`:
- `GameState` (`src/app/types.ts`) mirrors the API's `/games/:id` response. `state.timelineCollaborative` holds the placed event IDs, `state.incorrectCardStack` holds misses, `state.limbo` holds the drawn but not yet placed card.
- Draw: `GET /games/{id}/draw` (or `/draw/{eventId}` to redraw from the incorrect stack). Placement correctness is decided **client-side** in `Timeline`'s `PlacementOption` by comparing dates, then reported via `/games/{id}/player/{playerId}` with a success flag and the bounding range.
- End conditions are checked client-side (target score reached, strike limit hit, deck empty), then pushed to `/games/{id}/state`. Surrender: `/games/{id}/surrender`.
- Tutorial "guide" highlighting: `guideLevel = max(0, 7 - timeline length)` produces CSS classes `guide-0`..`guide-5` (styled in `src/styles/index.css`), which are passed down to `Timeline`, `DrawPanel*`, and `EventCard`.

**Dates**: `Event.dateBCE` is a negative integer year for BCE events; otherwise `Event.date` is used. Always go through `formatEventDateForComparison` / `formatEventDateForDisplay` in `src/app/utils.ts` (years below -9999 display as "N years ago").

**Game creation**: `NewGamePage` loads presets and tags from the API and keeps a live count of matching events; `services/game.ts` `createSimpleGame()` is the quick-start path ("Show me how to play") using `SIMPLE_GAME_SETTINGS`.

**Errors**: `src/app/errors/index.ts` defines `AppError` subclasses and `ErrorModalConfig`, whose `userMust` / `userMay` action lists are rendered by `ErrorModalDialog`. `ErrorBoundary` wraps rendering failures.

**UI**: `src/app/components/ui/` contains shadcn-style Radix primitives (use these first). MUI and rsuite are also installed, but only the admin edit pages use them. Custom animations and guide styles live in `src/styles/index.css`; theme tokens are in `src/styles/theme.css`. Path alias `@` → `src`.

**API URL**: always call `getApiUrl()` from `src/app/config.ts`; never read `import.meta.env.VITE_API_URL` directly or add a fallback URL. It throws `ConfigError` when the value is missing, and `main.tsx` checks it before React mounts.
