import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { applyPageMeta } from './app/applyPageMeta';
import { getApiUrl } from './app/config';
import { router } from './app/routes';
import { claimGuest } from './app/services/account';
import { prepareStorage } from './app/services/storage';
import './styles/index.css';

const rootElement = document.getElementById('root')!;

// Fail fast on missing configuration.
// We check BEFORE mounting React so a misconfigured build shows one clear
// message at startup, instead of rendering normally and then failing on the
// first API call mid-game. Plain DOM is used on purpose: if config is broken
// we don't want to depend on any of the app's components to report it.
try {
  getApiUrl();
} catch (error) {
  const pre = document.createElement('pre');
  pre.style.cssText = 'padding:2rem;white-space:pre-wrap;font-family:monospace;color:#b91c1c';
  // textContent (not innerHTML) so the message is never interpreted as HTML
  pre.textContent = `Configuration error:\n\n${(error as Error).message}`;
  rootElement.replaceChildren(pre);
  // Re-throw so the error also appears in the browser console and stops this script
  throw error;
}

// Bring localStorage up to this build's storage version BEFORE React mounts.
// localStorage outlives deploys: if an older build wrote data this one
// reads differently, its caches are cleared here, so no component ever sees
// them. Identity (player token) and player records (hearts, flags) are kept.
// See src/app/services/storage.ts. It never throws.
prepareStorage();

// If the player signed in and their guest's games couldn't be moved to the account
// then, try again. `void` says we don't wait for it on purpose.
void claimGuest();

// Keep the tab's title and the tags search engines read in step with the page.
// subscribe() calls back every time the router moves; the first call covers
// the page the visitor arrived on.
applyPageMeta(router.state.location.pathname);
router.subscribe((state) => applyPageMeta(state.location.pathname));

// On a public page, #root already holds the page's text, for crawlers that
// don't run JavaScript (src/prerender.tsx). React replaces it here.
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
