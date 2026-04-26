/**
 * FundFlow Error Boundaries & Resilience Layer v2.0
 *
 * Provides:
 *  - Global unhandled error/rejection catching
 *  - Safe render wrappers with automatic fallback UI
 *  - Input sanitisation utilities
 *  - Structured error logging (local + server)
 *  - Retry / circuit-breaker helpers
 *  - Performance monitoring with performance.mark()
 */

(function (window) {
    'use strict';

    // ─── ERROR SEVERITY LEVELS ────────────────────────────────────────────────

    const Severity = Object.freeze({
        DEBUG: 'debug',
        INFO: 'info',
        WARN: 'warn',
        ERROR: 'error',
        CRITICAL: 'critical'
    });

    // ─── LOCAL ERROR LOG ──────────────────────────────────────────────────────

    const _errorLog = [];
    const MAX_LOG_ENTRIES = 100;

    /**
     * Record an error event.
     * @param {string} severity
     * @param {string} message
     * @param {object} [meta]
     */
    const recordError = (severity, message, meta = {}) => {
        const entry = {
            severity,
            message,
            timestamp: new Date().toISOString(),
            url: window.location.href,
            userAgent: navigator.userAgent,
            userId: typeof window.currentUser !== 'undefined' ? window.currentUser?.id : null,
            ...meta
        };

        _errorLog.unshift(entry);
        if (_errorLog.length > MAX_LOG_ENTRIES) _errorLog.pop();

        // Console output
        const consoleFn = severity === 'error' || severity === 'critical' ? console.error
            : severity === 'warn' ? console.warn : console.log;
        consoleFn(`[FundFlow ${severity.toUpperCase()}] ${message}`, meta.stack || meta);

        // Persist critical errors to localStorage for diagnostics
        if (severity === 'critical' || severity === 'error') {
            try {
                const stored = JSON.parse(localStorage.getItem('fundflow_error_log') || '[]');
                stored.unshift(entry);
                localStorage.setItem('fundflow_error_log', JSON.stringify(stored.slice(0, 20)));
            } catch (_) { /* storage full — ignore */ }
        }
    };

    // ─── GLOBAL HANDLERS ──────────────────────────────────────────────────────

    window.addEventListener('error', (event) => {
        recordError(Severity.CRITICAL, event.message || 'Uncaught error', {
            filename: event.filename,
            line: event.lineno,
            col: event.colno,
            stack: event.error?.stack
        });

        // Show a non-intrusive toast instead of crashing
        if (typeof window.showToast === 'function') {
            window.showToast('Something went wrong. The error has been logged.', 'error');
        }

        return true; // Prevent default browser error display
    });

    window.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason;
        const message = reason instanceof Error ? reason.message : String(reason);

        // Ignore intentional cancellations
        if (message.includes('AbortError') || message.includes('cancelled')) return;

        recordError(Severity.ERROR, `Unhandled Promise rejection: ${message}`, {
            stack: reason?.stack
        });

        if (typeof window.showToast === 'function' && !message.includes('Session expired')) {
            window.showToast('An async operation failed. Please try again.', 'warning');
        }
    });

    // ─── SAFE RENDER WRAPPER ──────────────────────────────────────────────────

    /**
     * Wrap a render function with error boundary.
     * On failure, renders a graceful fallback in the target container.
     * @param {Function} renderFn
     * @param {string} [containerId] — default 'main-content'
     * @param {string} [viewName] — for error reporting
     */
    const safeRender = (renderFn, containerId = 'main-content', viewName = 'view') => {
        try {
            performance.mark(`render-start-${viewName}`);
            const result = renderFn();
            performance.mark(`render-end-${viewName}`);
            performance.measure(`render-${viewName}`, `render-start-${viewName}`, `render-end-${viewName}`);

            const measure = performance.getEntriesByName(`render-${viewName}`)?.[0];
            if (measure && measure.duration > 500) {
                recordError(Severity.WARN, `Slow render: ${viewName} took ${measure.duration.toFixed(0)}ms`);
            }

            return result;
        } catch (err) {
            recordError(Severity.ERROR, `Render error in ${viewName}: ${err.message}`, { stack: err.stack });

            const container = document.getElementById(containerId);
            if (container) {
                container.innerHTML = `
                    <div style="display:flex;align-items:center;justify-content:center;min-height:300px;padding:40px">
                        <div style="text-align:center;max-width:480px">
                            <div style="font-size:48px;margin-bottom:16px">⚠️</div>
                            <h3 style="color:var(--text);margin:0 0 8px 0;font-size:16px">Unable to load this view</h3>
                            <p style="color:var(--text-muted);font-size:13px;margin:0 0 20px 0">
                                An unexpected error occurred. Your data is safe.
                            </p>
                            <button class="btn btn-primary btn-sm"
                                onclick="if(typeof navigate==='function')navigate('dashboard')">
                                Back to Dashboard
                            </button>
                            <button class="btn btn-secondary btn-sm" style="margin-left:8px"
                                onclick="window.location.reload()">
                                Refresh Page
                            </button>
                        </div>
                    </div>`;
            }
        }
    };

    /**
     * Wrap an async function with error boundary + loading state.
     * @param {Function} asyncFn
     * @param {object} options
     * @returns {Promise<any>}
     */
    const safeAsync = async (asyncFn, options = {}) => {
        const { onError, fallback, retries = 0, retryDelay = 1000 } = options;
        let attempt = 0;

        while (attempt <= retries) {
            try {
                return await asyncFn();
            } catch (err) {
                attempt++;
                if (attempt > retries) {
                    recordError(Severity.ERROR, err.message, { stack: err.stack });
                    if (typeof onError === 'function') onError(err);
                    return fallback !== undefined ? fallback : null;
                }
                await new Promise(r => setTimeout(r, retryDelay * attempt));
            }
        }
    };

    // ─── INPUT SANITISATION ───────────────────────────────────────────────────

    /**
     * Sanitise a string to prevent XSS injection via innerHTML.
     * @param {string} str
     * @returns {string}
     */
    const sanitise = (str) => {
        if (str === null || str === undefined) return '';
        if (typeof str !== 'string') str = String(str);
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;')
            .replace(/\//g, '&#x2F;');
    };

    /**
     * Sanitise a number — returns 0 for invalid values.
     * @param {any} val
     * @returns {number}
     */
    const sanitiseNumber = (val) => {
        const n = parseFloat(val);
        return isNaN(n) || !isFinite(n) ? 0 : n;
    };

    /**
     * Sanitise a date string — returns empty string if invalid.
     * @param {any} val
     * @returns {string}
     */
    const sanitiseDate = (val) => {
        if (!val) return '';
        const d = new Date(val);
        return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
    };

    /**
     * Validate an email address.
     * @param {string} email
     * @returns {boolean}
     */
    const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || ''));

    // ─── CIRCUIT BREAKER ──────────────────────────────────────────────────────

    /**
     * Simple circuit breaker for API calls.
     * Trips after maxFailures, resets after resetTimeout.
     * @param {object} options
     * @returns {object} circuit breaker instance
     */
    const createCircuitBreaker = (options = {}) => {
        const {
            maxFailures = 5,
            resetTimeout = 30000,
            name = 'default'
        } = options;

        let failures = 0;
        let state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
        let nextAttempt = null;

        return {
            async call(fn) {
                if (state === 'OPEN') {
                    if (Date.now() < nextAttempt) {
                        throw new Error(`Circuit breaker OPEN for "${name}". Retrying in ${Math.ceil((nextAttempt - Date.now()) / 1000)}s`);
                    }
                    state = 'HALF_OPEN';
                }

                try {
                    const result = await fn();
                    if (state === 'HALF_OPEN') {
                        state = 'CLOSED';
                        failures = 0;
                    }
                    return result;
                } catch (err) {
                    failures++;
                    if (failures >= maxFailures) {
                        state = 'OPEN';
                        nextAttempt = Date.now() + resetTimeout;
                        recordError(Severity.WARN, `Circuit breaker OPEN for "${name}" after ${failures} failures`);
                    }
                    throw err;
                }
            },
            getState: () => state,
            reset: () => { state = 'CLOSED'; failures = 0; nextAttempt = null; }
        };
    };

    // ─── PERFORMANCE MONITOR ──────────────────────────────────────────────────

    const PerfMonitor = {
        _marks: {},
        start: (label) => { PerfMonitor._marks[label] = performance.now(); },
        end: (label) => {
            const start = PerfMonitor._marks[label];
            if (!start) return null;
            const duration = performance.now() - start;
            delete PerfMonitor._marks[label];
            if (duration > 100) {
                recordError(Severity.DEBUG, `Perf: ${label} = ${duration.toFixed(1)}ms`);
            }
            return duration;
        }
    };

    // ─── DIAGNOSTICS ──────────────────────────────────────────────────────────

    /** Get the full error log for diagnostics. */
    const getErrorLog = () => [..._errorLog];

    /** Clear error log. */
    const clearErrorLog = () => { _errorLog.length = 0; localStorage.removeItem('fundflow_error_log'); };

    // ─── PATCH EXISTING RENDER FUNCTIONS WITH SAFE WRAPPERS ──────────────────

    // Wait for app.js to finish loading, then wrap key render functions
    window.addEventListener('load', () => {
        const renderFunctions = [
            'renderDashboard', 'renderHome', 'renderTrends',
            'renderCalendarView', 'renderChat', 'renderProjectDetail'
        ];

        renderFunctions.forEach(fnName => {
            const original = window[fnName];
            if (typeof original === 'function') {
                window[fnName] = function (...args) {
                    return safeRender(() => original.apply(this, args), 'main-content', fnName);
                };
            }
        });
    });

    // ─── EXPORT ───────────────────────────────────────────────────────────────

    window.ErrorBoundary = {
        safeRender,
        safeAsync,
        sanitise,
        sanitiseNumber,
        sanitiseDate,
        isValidEmail,
        createCircuitBreaker,
        recordError,
        getErrorLog,
        clearErrorLog,
        PerfMonitor,
        Severity
    };

    // Convenience global aliases
    window.sanitise = sanitise;
    window.safeRender = safeRender;

})(window);
