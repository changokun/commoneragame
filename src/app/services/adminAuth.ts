/**
 * Admin Auth Service - Manages admin authentication for the Common Era Game
 * 
 * This service handles:
 * - Storing and retrieving admin JWT tokens
 * - Checking if the current user is an admin via API
 * - Logging in as admin by POSTing credentials to /admin/login
 * 
 * Admin authentication is separate from regular user authentication.
 * Admin tokens are stored in localStorage to persist across page refreshes.
 */

// Shared, validated API URL (throws if VITE_API_URL is missing)
import { getApiUrl } from '../config';
import { markAdminDevice } from './tracking';

const ADMIN_TOKEN_KEY = 'CE-Admin-Token';

/**
 * Interface for admin user data returned from the backend
 * This represents an authenticated admin user
 */
export interface AdminUser {
  _id: string;
  username: string;
  // Future: could add email, role, etc.
}

/**
 * Interface for successful login response from /admin/login endpoint
 */
export interface AdminLoginResponse {
  token: string;
  user: AdminUser;
}

/**
 * Interface for admin status check response from /admin/check endpoint
 */
export interface AdminCheckResponse {
  isAdmin: boolean;
  user?: AdminUser;
}

/**
 * Get the stored admin JWT token from localStorage
 * @returns The admin JWT token string, or null if not found
 */
export const getAdminToken = (): string | null => {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
};

/**
 * Check if there is a stored admin token (synchronous check, no API call)
 * @returns true if admin token exists, false otherwise
 */
export const hasAdminToken = (): boolean => {
  return getAdminToken() !== null;
};

/**
 * Store the admin JWT token in localStorage.
 *
 * Only the token is kept. The admin user object the server returns is not
 * stored, because nothing in the app reads it (see commit eb1ef46).
 * @param token - The admin JWT token to store
 */
export const setAdminAuth = (token: string) => {
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  // Remember for good that an admin uses this browser, so games started here
  // are marked internal and kept out of the usage stats (see services/tracking.ts).
  markAdminDevice();
};

/**
 * Clear admin authentication data from localStorage
 */
export const clearAdminAuth = () => {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
};

/**
 * Check if the current user is an admin by making an API request
 * This validates the stored admin token with the backend
 * 
 * @returns Promise resolving to true if user is admin, false otherwise
 * @throws Error if the API request fails
 */
export const checkAdminStatus = async (): Promise<boolean> => {
  const apiUrl = getApiUrl();
  const token = getAdminToken();
  
  // If no token stored, definitely not admin
  if (!token) {
    return false;
  }
  
  // Make API request to check admin status
  // The backend should validate the token in the Authorization header
  const response = await fetch(`${apiUrl}/admin/check`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    credentials: 'include', // Include cookies if needed
  });
  
  if (!response.ok) {
    // Token is invalid or expired
    if (response.status === 401 || response.status === 403) {
      clearAdminAuth();
      return false;
    }
    // For other errors, still treat as not admin but don't clear token
    // (might be temporary network issue)
    const errorText = await response.text();
    throw new Error(`Failed to check admin status: ${response.status} ${errorText}`);
  }
  
  const data: AdminCheckResponse = await response.json();
  return data.isAdmin;
};

/**
 * Login as an admin user by POSTing credentials to /admin/login
 * On success, stores the admin token (the `user` in the response is ignored)
 * 
 * @param username - The admin username
 * @param password - The admin password
 * @returns Promise that resolves (with no value) once the token is stored
 * @throws Error if login fails
 */
export const loginAdmin = async (username: string, password: string) => {
  const apiUrl = new URL(getApiUrl()).origin; // admin login is game-agnostic
  const response = await fetch(`${apiUrl}/admin/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password }),
    credentials: 'include', // Include cookies if needed
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`NO SOUP FOR YOU!`);
    // throw new Error(`Admin login failed: ${response.status} ${errorText}`);
  }
	
  const data: AdminLoginResponse = await response.json();
  
  // Store the admin authentication data
  setAdminAuth(data.token);
};

/** What to do when the API no longer accepts the admin token. Set by AdminAuthWrapper. */
let sessionEndHandler: (() => void) | null = null;

/**
 * Register what happens when the admin's login has ended (expired or invalid
 * token). This file is plain functions, so it can't use React Router's
 * useNavigate() itself: a component registers a handler that navigates.
 *
 * @returns A function that unregisters it, ready to be returned from a useEffect
 */
export const onAdminSessionEnd = (handler: () => void): (() => void) => {
	sessionEndHandler = handler;
	return () => {
		// Only remove our own handler, not one registered after it
		if (sessionEndHandler === handler) sessionEndHandler = null;
	};
};

/**
 * A promise that never settles. adminFetch returns it while the browser goes to
 * the login page, so the page that made the call doesn't show an error (or
 * alert(), or navigate elsewhere) on its way out. Nothing holds on to it, so
 * it's garbage-collected along with the page.
 */
const leavingPage = () => new Promise<never>(() => {});

/**
 * Helper to make authenticated admin API calls
 * Automatically includes the admin JWT token in the Authorization header
 * 
 * This should be used for all API calls made from admin pages that require
 * admin authentication. The backend returns 401 if the token is expired or
 * invalid: the token is then forgotten and AdminAuthWrapper goes to the login
 * page, so callers don't handle that case themselves. A 403 is returned to the
 * caller, because it isn't about the token.
 * 
 * @param input - URL or RequestInfo to fetch
 * @param init - Optional fetch init options (headers will be merged with Authorization)
 * @returns Promise resolving to the fetch Response
 * @throws Error if no admin token is available, outside the admin pages
 */
export const adminFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const token = getAdminToken();
  if (!token) {
    // Another tab may have found the token expired and removed it.
    if (sessionEndHandler) {
      sessionEndHandler();
      return leavingPage();
    }
    throw new Error('No admin token available. Please log in as admin.');
  }
  
  // Merge headers, adding Authorization if not already present
  const headers = new Headers(init?.headers);
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  // Get the API base URL
  const apiUrl = getApiUrl();
  
  // If input is a string, prepend apiUrl if it's a relative path
  let url = input;
  if (typeof input === 'string' && !input.startsWith('http')) {
    url = `${apiUrl}${input}`;
  }
  
  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'include', // Include cookies if needed
  });

  if (response.status === 401) {
    const current = getAdminToken();
    // A different token means the admin has logged in again since this call was
    // sent (in another tab, say). Keep that login; only this call failed.
    const loggedInAgain = current !== null && current !== token;
    if (!loggedInAgain) {
      clearAdminAuth();
      if (sessionEndHandler) {
        sessionEndHandler();
        return leavingPage();
      }
    }
  }

  return response;
};

/**
 * Logout admin user by clearing stored authentication data
 */
export const logoutAdmin = () => {
  clearAdminAuth();
};

/**
 * Change many events' status at once (admin events list).
 * @returns how many events actually changed (ones already in that status don't count)
 */
export async function setEventsStatus(ids: string[], status: 'pending' | 'published' | 'rejected'): Promise<number> {
  const response = await adminFetch('/admin/events/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, status }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Failed: ${response.status}`);
  return data.updated;
}

/**
 * Delete an event for good. The API allows it only for an event with an
 * unresolved duplicate flag that no game has used, and says why otherwise.
 */
export async function deleteDuplicateEvent(id: string): Promise<void> {
  const response = await adminFetch(`/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (response.ok) return;
  const data = await response.json().catch(() => ({}));
  throw new Error(data.message || `Failed: ${response.status}`);
}

/** Block or unblock a contributor (admin event editor). */
export async function setContributorBlocked(playerId: string, blocked: boolean): Promise<boolean> {
  const response = await adminFetch(`/admin/players/${encodeURIComponent(playerId)}/contributor`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blocked }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Failed: ${response.status}`);
  return data.contributorBlocked;
}
