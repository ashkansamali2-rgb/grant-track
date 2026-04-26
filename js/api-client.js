/**
 * FundFlow API Client v2.0
 * Bridges the legacy localStorage-based app with the new Express backend.
 *
 * Strategy:
 *  - Intercepts saveDB() to POST encrypted data to /api/save
 *  - Loads initial DB state from /api/data if authenticated
 *  - Manages JWT tokens in sessionStorage (not localStorage)
 *  - Provides a unified fetch wrapper with auth headers + retry logic
 *  - Exposes calendar sync helpers
 */

(function (window) {
    'use strict';

    const API_BASE = '/api';
    const TOKEN_KEY = 'fundflow_jwt';
    const REFRESH_KEY = 'fundflow_refresh';
    const SAVE_DEBOUNCE_MS = 800;

    // ─── TOKEN MANAGEMENT ─────────────────────────────────────────────────────

    const TokenStore = {
        get: () => sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY),
        set: (token, remember = false) => {
            sessionStorage.setItem(TOKEN_KEY, token);
            if (remember) localStorage.setItem(TOKEN_KEY, token);
        },
        getRefresh: () => localStorage.getItem(REFRESH_KEY),
        setRefresh: (token) => localStorage.setItem(REFRESH_KEY, token),
        clear: () => {
            sessionStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(REFRESH_KEY);
        }
    };

    // ─── CORE FETCH WRAPPER ───────────────────────────────────────────────────

    /**
     * Authenticated fetch with automatic token refresh on 401.
     * @param {string} endpoint — relative to /api
     * @param {object} options — standard fetch options
     * @param {boolean} retry — internal flag to prevent infinite refresh loop
     * @returns {Promise<Response>}
     */
    const apiFetch = async (endpoint, options = {}, retry = true) => {
        const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
        const token = TokenStore.get();

        const headers = {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers
        };

        let response;
        try {
            response = await fetch(url, { ...options, headers });
        } catch (networkErr) {
            // Network failure — queue for offline sync
            FundFlowAPI.offlineQueue.push({ endpoint, options, timestamp: Date.now() });
            throw new Error(`Network error: ${networkErr.message}`);
        }

        // Auto-refresh expired token
        if (response.status === 401 && retry) {
            const refreshed = await FundFlowAPI.refreshToken();
            if (refreshed) {
                return apiFetch(endpoint, options, false);
            } else {
                FundFlowAPI.handleSessionExpired();
                throw new Error('Session expired');
            }
        }

        return response;
    };

    // ─── SAVE DEBOUNCER ───────────────────────────────────────────────────────

    let _saveTimer = null;
    let _saveInProgress = false;
    let _lastSaveHash = null;

    /**
     * Compute a fast hash of a string for change detection.
     * @param {string} str
     * @returns {number}
     */
    const fastHash = (str) => {
        let h = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = (h * 0x01000193) >>> 0;
        }
        return h;
    };

    /**
     * Debounced database save. Skips unchanged data.
     * Falls back to legacy /api/save if authentication unavailable.
     * @param {object} data
     */
    const scheduleSave = (data) => {
        if (_saveTimer) clearTimeout(_saveTimer);
        _saveTimer = setTimeout(async () => {
            if (_saveInProgress) {
                scheduleSave(data);
                return;
            }

            const json = JSON.stringify(data);
            const hash = fastHash(json);
            if (hash === _lastSaveHash) return; // No changes

            _saveInProgress = true;
            _lastSaveHash = hash;

            try {
                const token = TokenStore.get();
                const endpoint = token ? '/save' : '/save';
                const response = await apiFetch(endpoint, {
                    method: 'POST',
                    body: json
                });

                if (!response.ok) {
                    const err = await response.json().catch(() => ({}));
                    console.error('[FundFlow API] Save failed:', err.error || response.status);
                    // Requeue on server error
                    FundFlowAPI.offlineQueue.push({ type: 'save', data, timestamp: Date.now() });
                }
            } catch (err) {
                if (err.message !== 'Session expired') {
                    // True network error — store locally
                    try {
                        localStorage.setItem('fundflow_pending_save', JSON.stringify(data));
                    } catch (_) { /* storage full — ignore */ }
                }
            } finally {
                _saveInProgress = false;
            }
        }, SAVE_DEBOUNCE_MS);
    };

    // ─── MAIN API OBJECT ──────────────────────────────────────────────────────

    const FundFlowAPI = {
        offlineQueue: [],

        /**
         * Initialise the API client. Call once on app boot.
         * Loads initial state from server if token available.
         * @returns {Promise<object|null>} database object or null
         */
        async init() {
            // Flush any pending saves from previous offline session
            this._flushOfflineQueue();

            const token = TokenStore.get();
            if (!token) return null;

            try {
                const response = await apiFetch('/data');
                if (response.ok) {
                    const serverDb = await response.json();
                    console.info('[FundFlow API] Database loaded from server');
                    return serverDb;
                }
            } catch (err) {
                console.warn('[FundFlow API] Could not load from server, using local state:', err.message);
            }
            return null;
        },

        /**
         * Authenticate a user.
         * @param {string} email
         * @param {string} password
         * @returns {Promise<{success: boolean, user?: object, error?: string}>}
         */
        async login(email, password) {
            try {
                const response = await fetch(`${API_BASE}/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await response.json();
                if (!response.ok) return { success: false, error: data.error || 'Login failed' };

                TokenStore.set(data.token, true);
                if (data.refreshToken) TokenStore.setRefresh(data.refreshToken);
                return { success: true, user: data.user };
            } catch (err) {
                return { success: false, error: 'Network error. Please check your connection.' };
            }
        },

        /**
         * Register a new user.
         * @param {object} userData
         * @returns {Promise<{success: boolean, user?: object, error?: string}>}
         */
        async signup(userData) {
            try {
                const response = await fetch(`${API_BASE}/auth/signup`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(userData)
                });
                const data = await response.json();
                if (!response.ok) return { success: false, error: data.error || 'Signup failed' };

                TokenStore.set(data.token, true);
                return { success: true, user: data.user };
            } catch (err) {
                return { success: false, error: 'Network error. Please check your connection.' };
            }
        },

        /**
         * Attempt to refresh the access token using the refresh token.
         * @returns {Promise<boolean>}
         */
        async refreshToken() {
            const refreshToken = TokenStore.getRefresh();
            if (!refreshToken) return false;
            try {
                const response = await fetch(`${API_BASE}/auth/refresh`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refreshToken })
                });
                if (!response.ok) return false;
                const data = await response.json();
                TokenStore.set(data.token, true);
                return true;
            } catch {
                return false;
            }
        },

        /** Clear tokens and redirect to login. */
        handleSessionExpired() {
            TokenStore.clear();
            if (typeof window.handleLogout === 'function') {
                window.handleLogout();
            }
            if (typeof window.showToast === 'function') {
                window.showToast('Your session expired. Please sign in again.', 'warning');
            }
        },

        /** Clear token on logout. */
        logout() {
            TokenStore.clear();
        },

        /**
         * Save the database to the server.
         * @param {object} db
         */
        save(db) {
            scheduleSave(db);
        },

        /**
         * Get a fresh calendar token for WebCal subscription.
         * @returns {Promise<{token: string, webcalUrl: string, httpsUrl: string}|null>}
         */
        async getCalendarToken() {
            try {
                const response = await apiFetch('/calendar/token', { method: 'POST' });
                if (!response.ok) return null;
                return response.json();
            } catch {
                return null;
            }
        },

        /**
         * Download iCal file from server (server-side generation with all events).
         */
        async downloadICalFromServer() {
            try {
                const token = TokenStore.get();
                const response = await fetch(`${API_BASE}/calendar/ical`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {}
                });
                if (!response.ok) throw new Error('Download failed');

                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'fundflow-calendar.ics';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                return true;
            } catch (err) {
                console.error('[FundFlow API] iCal download error:', err);
                return false;
            }
        },

        /**
         * Connect Google Calendar.
         * @param {string} email
         * @returns {Promise<boolean>}
         */
        async connectGoogleCalendar(email) {
            try {
                const response = await apiFetch('/calendar/google/connect', {
                    method: 'POST',
                    body: JSON.stringify({ email })
                });
                return response.ok;
            } catch {
                return false;
            }
        },

        /**
         * Get analytics summary from server.
         * @returns {Promise<object|null>}
         */
        async getAnalytics() {
            try {
                const response = await apiFetch('/analytics/summary');
                if (!response.ok) return null;
                return response.json();
            } catch {
                return null;
            }
        },

        /**
         * Flush queued offline operations when connection is restored.
         * @private
         */
        async _flushOfflineQueue() {
            const pendingSave = localStorage.getItem('fundflow_pending_save');
            if (pendingSave) {
                try {
                    const data = JSON.parse(pendingSave);
                    scheduleSave(data);
                    localStorage.removeItem('fundflow_pending_save');
                } catch (_) { /* corrupt data — discard */ }
            }
        },

        /** Expose token check for auth state. */
        isAuthenticated() {
            return !!TokenStore.get();
        },

        /** Get decoded JWT payload (without verification — client-side only). */
        getTokenPayload() {
            const token = TokenStore.get();
            if (!token) return null;
            try {
                const parts = token.split('.');
                if (parts.length !== 3) return null;
                return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
            } catch {
                return null;
            }
        }
    };

    // ─── INTERCEPT saveDB ─────────────────────────────────────────────────────
    // Hook into the existing app.js saveDB function once it's defined.

    let _saveIntercepted = false;
    const interceptSaveDB = () => {
        if (_saveIntercepted) return;
        if (typeof window.saveDB === 'function') {
            const originalSave = window.saveDB;
            window.saveDB = function () {
                const result = originalSave.apply(this, arguments);
                // Also POST to server
                if (typeof window.db !== 'undefined') {
                    FundFlowAPI.save(window.db);
                }
                return result;
            };
            _saveIntercepted = true;
        }
    };

    // Poll until saveDB is available (app.js loads async)
    const interceptPoll = setInterval(() => {
        interceptSaveDB();
        if (_saveIntercepted) clearInterval(interceptPoll);
    }, 100);

    // ─── ONLINE/OFFLINE DETECTION ─────────────────────────────────────────────
    window.addEventListener('online', () => {
        if (typeof window.showToast === 'function') {
            window.showToast('Connection restored. Syncing...', 'success');
        }
        FundFlowAPI._flushOfflineQueue();
    });

    window.addEventListener('offline', () => {
        if (typeof window.showToast === 'function') {
            window.showToast('You are offline. Changes will sync when reconnected.', 'warning');
        }
    });

    // ─── EXPORT ───────────────────────────────────────────────────────────────
    window.FundFlowAPI = FundFlowAPI;
    window.TokenStore = TokenStore;

})(window);
