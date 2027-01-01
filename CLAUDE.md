# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Common Era Game: a browser game where players place historical event cards into a chronological timeline. This repo is **frontend only** (Vite + React 18 + TypeScript + Tailwind v4 + React Router 7). The backend API is a separate service at `VITE_API_URL` (prod: `https://game-phase.sarumino.com/common-era`, local: `http://localhost:3000`). The project began as a Figma Make export (hence `@figma/my-make-file` in package.json and `src/app/components/figma/`), but it is no longer synced with Figma: the code is the only source of the design.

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
- Version: the footer shows the built commit's date and short hash (`vite/appVersion.ts`, `src/app/version.ts`). A trailing `+` means uncommitted edits were in the build, so commit before building for deployment. No tags to maintain.
- Deployment: `dist/` is served by nginx as an SPA (`commoneragame-nginx.config`): `/about` is served from `about.html`, and any address without a file from `app.html`.
- To deploy, only when the user asks: `bash scripts/deploy.sh`, on an up-to-date `main`. It builds, uploads `dist/` with rsync as `deploy@commoneragame` (assets first, pages last) and compares every live file with the build. `--check` only compares. That user can't change nginx: the user installs config changes. Until the server accepts the key, the user uploads `dist/` by FTP.

## Code style (from AGENTS.md)

The user is an experienced backend developer learning React. **Comment heavily**: explain the React pattern or hook being used and *why* (e.g. `// useEffect: fetch game state when gameId changes`), use JSDoc on functions/components, and define a TypeScript interface for all props. Before editing, run `git status --short` and read every modified file. Functional components with hooks only.

## Architecture

**Routing** (`src/app/routes.tsx`): player pages are children of `RootLayout`; `/play/:gameId?` is the game screen. Admin routes (`/admin`, `/admin/events`, `/admin/tags`, edit pages) are children of `AdminLayout`, which checks the login (`AdminAuthWrapper`) and shows the admin navigation; `/admin/login` is outside it.

**Backend is the source of truth; localStorage is a cache/bridge.** Keys (see `src/app/constants.ts` and `services/`):
- `CE-JWT` / `CE-PlayerId`: the player's identity, created on demand by `ensureAuth()` (`services/auth.ts`) via `POST /auth/anonymous`. Every anonymous visitor shares ONE API player record. Anonymous tokens expire after 7 days, so stored credentials can go bad: `PlayPage` gets the player id from `ensureVerifiedAuth()` (checks the token once per page load with `GET /auth/me`, but never remembers the id, because signing in changes it without a page load), and player calls that send the token go through `playerFetch()`, which replaces a token the API answers 401 to and retries once. A replaced token signs out the account (`onTokenRejected`).
- **Player accounts** (`services/account.ts`, `/sign-in`, `/account`): no passwords. The API emails an 8-character code (`/auth/code`), and `/auth/verify` signs in or, for a new email, asks for a username (`/auth/signup`). A signed-in player's token and id go in the same `CE-JWT` / `CE-PlayerId` keys; the account's details are in `CE-account`, read by components with `useAccount()`. Every player page's header has the `AccountLink`: `RootLayout`'s, and the play page's own compact one. After sign-in the current game is claimed for the account (`/auth/claim-game`); otherwise it would turn into a spectator game. New games belong to the token's account, and the API lets only that account change them: `PlayPage` makes every such call through `gameFetch()`, which sends the token. When the owner is signed out (expired token, or another tab), the page asks them to sign in again. Signing out forgets the saved game; `ResumeGameButton` asks the API for a signed-in player's latest unfinished game. `services/myGames.ts` has that call and the private results shown on `/account` (`PlayerStatsSection`). For local testing without email, the API's `EMAIL_CODES_IN_RESPONSE=true` shows the code on the sign-in page.
- **Bot check** (`services/botCheck.ts`): `requestCode()` and `sendContactMessage()` first solve an ALTCHA puzzle from the API server's shared `GET /altcha/challenge` (at the server's root, outside `/common-era`) and send it as `altcha`. It uses ALTCHA's solver without the visible box, loaded only when needed. If solving fails, the request is sent without a solution and the API decides. Browsers only solve puzzles on https or localhost. The privacy policy describes what the API records. The sign-in and contact forms also have a hidden honeypot field, `hp_topic` (`components/Honeypot.tsx`): the API refuses or holds back what a program filled in. `/auth/code` can answer `busy: true` (daily limit for new addresses); the sign-in page then doesn't promise a code. The email step also asks a random history question from `GET /auth/question?lang=en` (`getSignInQuestion`). A wrong answer still leads to the code step, because the API only sends no email. The page deliberately doesn't explain the question or hint at this.
- **API keys** (`services/apiKeys.ts`, `components/ApiKeysSection.tsx` on `/account`): an account makes personal keys (`ce_...`) for its AI assistant. The API stores only a hash, so the secret is shown once, right after it's made. Keys work only on the API's contributor routes (`/contribute/...`); managing keys uses the account's own token.
- **Contributions** ("My events": `/my-events`, `/my-events/new`, `/my-events/:id`; `services/contribute.ts`, `components/contribute/`): the player's suggested events, by hand or through their AI. The same `/contribute` routes the AI uses, with the account's token. `EventForm` keeps years as a positive number plus an era; `eventFormValues.ts` converts to the API's negative years. The API checks the rules (its reasons are listed in the form) and flags likely duplicates and dates given away; new events are pending until an admin publishes them. A player's event page (`MyEventPage`) is read-only: on the site, only admins change events (`/admin/events/edit/:id`). The API refuses changes from players and their AIs too. The AI's guide is `ai-guides/contribute.md` (with `llms.txt`), served at the site root by `vite/aiGuides.ts`, which fills in `VITE_API_URL`.
- Admin token: separate flow in `services/adminAuth.ts` (`/admin/login`, `/admin/check`); all admin API calls go through `adminFetch()`, which attaches the admin bearer token. When the API answers 401 (expired or invalid token), `adminFetch()` forgets the token and `AdminAuthWrapper` goes to the login page, which returns to the same address afterwards. The call itself then never settles, so pages show no error of their own.
- `CE-currentGameId`: last unfinished game, used to resume; cleared on game end and when the game can't be loaded.
- `CE-game-event-cache-{gameId}`: per-game event cache shared by `PlayPage` and `Timeline`. Missing events are fetched with `GET /events?ids=...`. Loading a game drops every other game's cache.
- `CE-adminEventsView`: the admin events list's filters, sorting and page (`pages/admin/events/eventsView.ts`), shared by all tabs because events open in a new one.
- `ce-numberOfGamesCreated`: simplifies the UI for first-time users.

**localStorage across deploys** (`services/storage.ts`): stored data outlives deploys, so:
- `prepareStorage()` runs in `main.tsx` before React mounts. When `CE-storageVersion` differs from `STORAGE_VERSION`, it runs any `MIGRATIONS` for kept data, then deletes every `CE-`/`ce-` key not on its keep list (identity, account, admin keys, `CE-myFeedback`, the games count, guide flags). **Bump `STORAGE_VERSION` (and note why in its history comment) in any change that makes stored data from an older build wrong**: a new field the code needs in cached events, a renamed key, a changed meaning. A new key that must survive a bump goes in `KEPT_KEYS`; anything else is treated as a cache.
- The event cache, saved game, games count and guide flags are read and written only through `storage.ts` (`readEventCache`, `cacheEvents`, `getSavedGameId`, ...), whose reads never throw: corrupt or wrongly shaped data comes back as a default. Identity keys stay in their own services.

**Game flow** lives mostly in `src/app/pages/PlayPage.tsx` (large, owns all game state and handlers) and `src/app/components/Timeline.tsx`:
- `GameState` (`src/app/types.ts`) mirrors the API's `/games/:id` response. `state.timelineCollaborative` holds the placed event IDs, `state.incorrectCardStack` holds misses, `state.limbo` holds the drawn but not yet placed card.
- Draw: `GET /games/{id}/draw` (or `/draw/{eventId}` to redraw from the incorrect stack). Placement correctness is decided **client-side** by `findCorrectPosition()` in `src/app/game/placement.ts`, which `Timeline` calls to pick the correct `PlacementOption`. The result is then reported via `/games/{id}/player/{playerId}` with a success flag and the bounding range.
- End conditions are checked client-side by `getGameEndResult()` in `src/app/game/gameEnd.ts` (surrender, lives used up, target score, draw pile and missed pile both empty, in that order). Reaching the target score always wins. An empty draw pile only wins once every missed card has been placed correctly; until then play goes on. `PlayPage.checkForGameEnd` applies the result and pushes it to `/games/{id}/state`. Surrender: `/games/{id}/surrender`.
- **Mistake modes** (`settings.mistakeMode`, default `permanent`; chosen on the setup form, or pinned by a preset's optional `mistakeMode`). Lives lost come from `countMistakes()`: in `permanent` mode it is `state.mistakeCount` (every wrong placement, kept by the API); in `fixable` mode it is the strikes on cards still in play (`countStrikes()`), so placing a missed card correctly wins its lives back. Missed cards can be retried in both modes. Each card's strikes live in `incorrectCardStack[].strikes`. A miss reports `aDisplay`/`bDisplay` (the neighbours' years, for the hint text) and `earlierEventId`/`laterEventId` (the neighbours' ids, one missing at an end of the timeline).
- **Ruled-out gaps:** when a missed card is tried again, `gapStatuses()` in `src/app/game/placement.ts` uses those ids to disable every gap lying inside a range already tried ("Already tried here" / "Ruled out by an earlier try"). A miss "before 1920" rules out every gap before 1920, including gaps from events placed since. The correct gap is never disabled, and strikes without ids are ignored.
- `src/app/game/` holds game rules as plain functions with no React, so they can be unit-tested directly. Put new rule logic there, not in components.
- The API is expected never to give one game two events in the same year, so each drawn card has exactly one correct gap.
- Tutorial "guide" highlighting: `guideLevel = max(0, 7 - timeline length)` produces CSS classes `guide-0`..`guide-5` (styled in `src/styles/index.css`), which are passed down to `Timeline`, `DrawPanel*`, and `EventCard`.

**Dates**:
- CE events have only `date`. BCE events always have `dateBCE`, a negative year (`-44` = 44 BCE; there is no year 0).
- A BCE event recent enough to have a known month or day *also* has `date`, but **the year inside it is meaningless and must be ignored**. Never compare a BCE event's `date` with a CE event's `date`.
- The API sends `date` as an ISO string ending in `Z` that holds the event's own wall-clock time, so read it with UTC getters (`getUTCFullYear()`). Local getters shift the year by the player's timezone.
- Years go through `formatEventDateForComparison` / `formatEventDateForDisplay` in `src/app/utils.ts` (years below -9999 display as "N years ago"). Ordering goes through `src/app/game/placement.ts`.
- Admin date pickers (rsuite) work in the browser's timezone. Convert at the picker with `wallClockToPickerDate` / `pickerDateToWallClock`, and label dates with `formatEventDateLabel`, all in `src/app/eventDates.ts`. Keep `date` as the API string everywhere else. Feedback `createdAt` timestamps are real moments in time and can be shown in local time.
- Single-value date sorting (e.g. the admin events list) uses `chronologicalSortKey` in `src/app/game/placement.ts`.
- `datePrecision` is the range historians agree on. It isn't used yet, and is the start of future overlap/leeway rules.

**Admin navigation** (`components/AdminNav.tsx`): the links at the top of every signed-in admin page, with the main page in a new tab and a "Log out" button. `AdminLayout` shows it, so pages don't add it themselves. A new admin section goes in `ADMIN_PAGES` (`pages/admin/adminPages.ts`), which the dashboard uses too.

**Usage stats** (`/admin/stats`, `pages/admin/stats/`): charts from `GET /admin/stats`. The game sends what they need: new games carry the timezone, an `internal` flag (any browser an admin has logged in from, `services/tracking.ts`) and the preset name; misses carry `missGaps`/`missYears` (`missDistance()` in `game/placement.ts`); the end of a game carries `endReason` (`getGameEndResult()`). The API logs each placement with its attempt number. Only games created after tracking shipped are counted. Contributed events are charted per UTC day by their current status, with no tracking of their own (`submittedBy` and `createdAt` on the event).

**Event editor** (`EditEventPage.tsx`): every field saves on its own, sources included (`SourcesEditor`, the whole list each time). Events are rejected, not deleted, except duplicates: `DuplicateNotice` shows a delete button while an event has an unresolved `duplicate` flag. The API refuses if a game has already used the event. The events list filters by tag with `tagMatcher()` in `pages/admin/tags/tagTree.ts`, by the same rule as presets.

**Rolling edit** (`pages/admin/events/rollingEdit.ts`): a button on the admin events list opens each filtered event in turn on the edit page (`?rolling`), where a status change saves and opens the next. The ids are fixed at the start and kept in `sessionStorage`, with what was done, for the summary on the events list. Keys P, R and S work outside form fields.

**rsuite styles**: import `rsuite-no-reset.min.css`, never `rsuite.min.css`. Its reset isn't in a CSS layer, so it beats Tailwind and strips every button's border and corners.

**Player feedback** (hearts, flags, comments on event cards): `services/feedbackApi.ts` calls the API; `services/myFeedback.ts` remembers what this player gave, in `CE-myFeedback`, so the icons stay filled every time the event comes up (`useMyFeedback(eventId)`). Every anonymous player shares one server account, so the browser keeps each feedback's id and the owner key the API returns; un-hearting sends the key (`X-Feedback-Owner-Key`). Components use only that module's functions, so logged-in accounts can later back the same interface from the server and claim a browser's entries with `allMyFeedback()`.

**Presets** (`/admin/presets`, `pages/admin/presets/`, `services/adminPresets.ts`): admins add, edit, reorder, hide and delete the ready-made setups, which the API keeps in its database. An empty date means no limit; `openDates()` in `game/presets.ts` fills it in where a real date is needed. Each has its own difficulty range (`difficultyMin`/`difficultyMax`), which picking it applies. The preset with `isDefault` is chosen when the New Game page opens.

**Tags** (`/admin/tags`, `pages/admin/tags/`): every tag has at most one parent, and the tag at the top of its line (`Geographic` or `Topic`) is its type. The list's tree, filter, sort and group rules are in `tagTree.ts`; what it shows is kept in the address, and the link to the edit page passes that along so "Back to Tags" returns to the same view. New tags are made with a name only (`AddTagForm`) and get their parent on the edit page.

**Homepage mini-game** (`components/MiniGame.tsx`): "Which came first?" with two hand-picked events, from `content/miniGamePairs.ts` (separate id lists for dev and production, one random pair per visit in random order). It has its own simple card, deliberately not `EventCard` (no toggle, sources or feedback). Years show as "19??" (`maskYear()` in `utils.ts`) until the pick, so a pair needs two years from the same century. "Try Again", after a wrong pick, deals the next pair and starts over after the last.

**SEO** (`src/app/seo.ts`): the one list of public pages, with their titles and descriptions. **Add every new public page to it**; unlisted addresses are `noindex`. `vite/seoFiles.ts` uses it at build time to write an HTML file per public page (link previews and many crawlers don't run JavaScript), `app.html` for every other address, `sitemap.xml` and `robots.txt`. `applyPageMeta()`, called by the router in `main.tsx`, keeps the tab title and tags right in the app. The build also **prerenders** each public page's text into its HTML file, for crawlers that don't run JavaScript: `vite/seoFiles.ts` builds `src/prerender.tsx` for Node and calls `renderPage()`. A new public page therefore also goes in `src/app/publicRoutes.tsx`, and its first render must work without a browser (no `window` or localStorage outside effects and handlers; `src/test/prerender.test.tsx` checks). In the browser `createRoot()` replaces that HTML; it isn't hydrated. The preview image's source is `brand/og-image.html`; icons are in `public/`. Each page has one `<h1>`; the header's site name isn't one.

**Page dates and facts:** each page in `seo.ts` lists its `files`; their last git commit gives the sitemap's `lastmod` (`vite/pageDates.ts`). The structured data (schema.org: the game on `/`, an article on `/why-ce`) is in `vite/seoFiles.ts`. Facts about the game are also in `ai-guides/llms.txt` and on the About page, so keep the three in step.

**Why CE? page** (`/why-ce`, `pages/WhyCePage.tsx`): explains the name. It's the only page that mentions BC and AD; everywhere else the UI says BCE and CE.

**Education page** (`/education`, `pages/EducationPage.tsx`): how teachers can use the game. The classroom features (hand-picked sets, uploaded sets, share links, student results) aren't built; each shows "Coming soon" until its `isReady` is set to true.

**Contact form** (`/contact`, `components/ContactForm.tsx`, `services/contact.ts`): posts to the API server's shared `/contact/common-era` (at the server's root, outside `/common-era`), which emails us, or holds the message back if it looks like spam. The form has a hidden honeypot field, `hp_topic`. It needs `VITE_CONTACT_API_KEY`, one of the API's `CONTACT_API_KEYS`; the key is visible in the browser, so it isn't a secret. The API allows 4 tries per IP in 3 days, failed ones included. Builds refuse to run without the key; the dev server runs, with the form unavailable.

**Homepage news**: `content/whatsNew.ts` holds the "What's new" posts, newest first; the homepage shows the first one. A post can be a teaser linking to a longer one (`more`). Posts are for players, so they leave out admin features. The event count and year span above it come from `GET /overview` (`components/GameOverview.tsx`).

**Game creation**: `NewGamePage` loads presets and tags from the API and keeps a live count of matching events. `services/topics.ts` leaves out topics with no published events at any date or difficulty (tags below a topic count); `services/game.ts` `createSimpleGame()` is the quick-start path ("Show me how to play") using `SIMPLE_GAME_SETTINGS`.

**Errors**: `src/app/errors/index.ts` defines `AppError` subclasses and `ErrorModalConfig`, whose `userMust` / `userMay` action lists are rendered by `ErrorModalDialog`. `ErrorBoundary` wraps rendering failures.

**UI**: read `DESIGN.md` before building or restyling any UI. It records the visual system (tokens, the event card, the three signal colours, shadows) and the rules for new work. `src/app/components/ui/` contains shadcn-style Radix primitives (use these first). MUI and rsuite are also installed, but only the admin edit pages use them. Custom animations and guide styles live in `src/styles/index.css`; theme tokens are in `src/styles/theme.css`. Path alias `@` → `src`. The `ui/` components are written for React 19, but this is React 18: they take `ref` as a plain prop, which React 18 drops, so `ref` on `ui/Input` etc. silently does nothing (use `autoFocus`, or wrap with `forwardRef`).

**API URL**: always call `getApiUrl()` from `src/app/config.ts`; never read `import.meta.env.VITE_API_URL` directly or add a fallback URL. It throws `ConfigError` when the value is missing, and `main.tsx` checks it before React mounts.
