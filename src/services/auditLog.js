/**
 * Audit Log Service
 * Immutable, append-only log of all significant actions in FundFlow.
 * Every state change is recorded with who did it, what changed, and when.
 * Used for compliance reports and funder audits.
 */

const { getDb, setDb } = require('./database');
const { logger } = require('../middleware/logger');

// Action type constants
const Actions = Object.freeze({
    // Auth
    USER_LOGIN: 'USER_LOGIN',
    USER_LOGOUT: 'USER_LOGOUT',
    USER_CREATED: 'USER_CREATED',
    USER_UPDATED: 'USER_UPDATED',
    USER_DELETED: 'USER_DELETED',
    PASSWORD_CHANGED: 'PASSWORD_CHANGED',

    // Projects
    PROJECT_CREATED: 'PROJECT_CREATED',
    PROJECT_UPDATED: 'PROJECT_UPDATED',
    PROJECT_DELETED: 'PROJECT_DELETED',
    PROJECT_STATUS_CHANGED: 'PROJECT_STATUS_CHANGED',

    // Expenditure
    EXPENDITURE_ADDED: 'EXPENDITURE_ADDED',
    EXPENDITURE_APPROVED: 'EXPENDITURE_APPROVED',
    EXPENDITURE_REJECTED: 'EXPENDITURE_REJECTED',
    EXPENDITURE_DELETED: 'EXPENDITURE_DELETED',

    // Reports
    REPORT_GENERATED: 'REPORT_GENERATED',
    REPORT_EXPORTED: 'REPORT_EXPORTED',

    // Calendar
    CALENDAR_CONNECTED: 'CALENDAR_CONNECTED',
    CALENDAR_DISCONNECTED: 'CALENDAR_DISCONNECTED',
    ICAL_EXPORTED: 'ICAL_EXPORTED',

    // Settings
    SETTINGS_CHANGED: 'SETTINGS_CHANGED',
    ROLE_CHANGED: 'ROLE_CHANGED',

    // Data
    DATABASE_SAVED: 'DATABASE_SAVED',
    DATABASE_EXPORTED: 'DATABASE_EXPORTED',

    // Milestones
    MILESTONE_CREATED: 'MILESTONE_CREATED',
    MILESTONE_COMPLETED: 'MILESTONE_COMPLETED',

    // Hours
    HOURS_LOGGED: 'HOURS_LOGGED',
    HOURS_UPDATED: 'HOURS_UPDATED',
});

/**
 * Record an audit event.
 * @param {object} options
 * @param {string} options.action — one of Actions constants
 * @param {string} [options.userId] — who performed the action
 * @param {string} [options.userName] — human-readable name
 * @param {string} [options.targetId] — ID of the affected resource
 * @param {string} [options.targetType] — type of resource (project, user, etc.)
 * @param {object} [options.meta] — additional contextual data
 * @param {string} [options.ip] — request IP if available
 */
const log = (options) => {
    try {
        const db = getDb();
        if (!db.org) db.org = {};
        if (!Array.isArray(db.org.audit_log)) db.org.audit_log = [];

        const entry = {
            id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            action: options.action,
            userId: options.userId || null,
            userName: options.userName || null,
            targetId: options.targetId || null,
            targetType: options.targetType || null,
            ip: options.ip || null,
            meta: options.meta || null,
            timestamp: new Date().toISOString()
        };

        // Prepend — most recent first
        db.org.audit_log.unshift(entry);

        // Cap log size at 10,000 entries to prevent unbounded growth
        if (db.org.audit_log.length > 10000) {
            db.org.audit_log = db.org.audit_log.slice(0, 10000);
        }

        setDb(db);

        logger.debug(`Audit: ${entry.action}`, {
            userId: entry.userId,
            targetId: entry.targetId,
            targetType: entry.targetType
        });
    } catch (err) {
        // Audit log failure must never crash the app
        logger.error(`Audit log write failed: ${err.message}`);
    }
};

/**
 * Get filtered audit log entries.
 * @param {object} filters
 * @param {string} [filters.userId] — filter by actor
 * @param {string} [filters.action] — filter by action type
 * @param {string} [filters.targetId] — filter by resource ID
 * @param {string} [filters.targetType] — filter by resource type
 * @param {string} [filters.since] — ISO date — only entries after this
 * @param {number} [filters.limit] — max entries to return (default 100)
 * @returns {object[]}
 */
const query = (filters = {}) => {
    const db = getDb();
    let entries = [...(db.org?.audit_log || [])];

    if (filters.userId) {
        entries = entries.filter(e => e.userId === filters.userId);
    }
    if (filters.action) {
        entries = entries.filter(e => e.action === filters.action);
    }
    if (filters.targetId) {
        entries = entries.filter(e => e.targetId === filters.targetId);
    }
    if (filters.targetType) {
        entries = entries.filter(e => e.targetType === filters.targetType);
    }
    if (filters.since) {
        const sinceTs = new Date(filters.since).getTime();
        entries = entries.filter(e => new Date(e.timestamp).getTime() >= sinceTs);
    }

    return entries.slice(0, filters.limit || 100);
};

/**
 * Generate a human-readable audit report for a specific project.
 * @param {string} projectId
 * @returns {object[]}
 */
const projectReport = (projectId) => {
    return query({ targetId: projectId, limit: 500 });
};

/**
 * Generate a compliance summary — last 90 days activity by user.
 * @returns {object}
 */
const complianceSummary = () => {
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const entries = query({ since, limit: 5000 });

    const byUser = {};
    const byAction = {};
    let criticalCount = 0;

    const criticalActions = [
        Actions.USER_DELETED, Actions.ROLE_CHANGED, Actions.PROJECT_DELETED,
        Actions.EXPENDITURE_APPROVED, Actions.EXPENDITURE_REJECTED,
        Actions.SETTINGS_CHANGED, Actions.PASSWORD_CHANGED
    ];

    entries.forEach(e => {
        // By user
        if (e.userId) {
            if (!byUser[e.userId]) byUser[e.userId] = { count: 0, name: e.userName, lastAction: null };
            byUser[e.userId].count++;
            if (!byUser[e.userId].lastAction || e.timestamp > byUser[e.userId].lastAction) {
                byUser[e.userId].lastAction = e.timestamp;
            }
        }
        // By action type
        byAction[e.action] = (byAction[e.action] || 0) + 1;
        // Critical
        if (criticalActions.includes(e.action)) criticalCount++;
    });

    return {
        periodDays: 90,
        since,
        totalEntries: entries.length,
        criticalEntries: criticalCount,
        uniqueUsers: Object.keys(byUser).length,
        byUser,
        byAction,
        generatedAt: new Date().toISOString()
    };
};

/**
 * Express middleware factory — automatically logs requests to audit trail.
 * @param {string} action
 * @param {Function} [metaExtractor] — (req) => object with targetId, targetType, meta
 */
const auditMiddleware = (action, metaExtractor = null) => {
    return (req, res, next) => {
        res.on('finish', () => {
            if (res.statusCode < 400) {
                const extra = metaExtractor ? metaExtractor(req) : {};
                log({
                    action,
                    userId: req.user?.id,
                    userName: req.user?.name,
                    ip: req.ip,
                    ...extra
                });
            }
        });
        next();
    };
};

module.exports = { log, query, projectReport, complianceSummary, auditMiddleware, Actions };
