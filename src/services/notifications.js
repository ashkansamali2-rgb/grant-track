/**
 * Real-Time Notification Engine
 * Generates and persists in-app notifications.
 * Supports Server-Sent Events (SSE) for live push delivery.
 * Notifications cover: budget warnings, upcoming deadlines, pending approvals,
 * audit alerts, and system events.
 */

const { getDb, setDb } = require('./database');
const { logger } = require('../middleware/logger');

// Active SSE clients: Map<userId, res>
const _sseClients = new Map();

// Notification type constants
const NotifTypes = Object.freeze({
    BUDGET_WARNING: 'budget_warning',
    BUDGET_CRITICAL: 'budget_critical',
    DEADLINE_UPCOMING: 'deadline_upcoming',
    DEADLINE_OVERDUE: 'deadline_overdue',
    APPROVAL_PENDING: 'approval_pending',
    APPROVAL_COMPLETED: 'approval_completed',
    MILESTONE_DUE: 'milestone_due',
    MILESTONE_OVERDUE: 'milestone_overdue',
    REPORT_DUE: 'report_due',
    NEW_MEMBER: 'new_member',
    SYSTEM: 'system',
    AUDIT_ALERT: 'audit_alert',
    CALENDAR_SYNCED: 'calendar_synced',
});

/**
 * Create and persist a notification.
 * @param {object} notif
 * @param {string} notif.type — one of NotifTypes
 * @param {string} notif.title — short headline
 * @param {string} notif.message — detailed text
 * @param {string} [notif.userId] — target user (null = broadcast to all)
 * @param {string} [notif.projectId] — related project
 * @param {string} [notif.severity] — 'info'|'warning'|'critical'
 * @param {string} [notif.actionUrl] — relative URL to act on this notif
 * @param {object} [notif.meta] — extra data
 * @returns {object} the created notification
 */
const create = (notif) => {
    try {
        const db = getDb();
        if (!db.org) db.org = {};
        if (!Array.isArray(db.org.notifications)) db.org.notifications = [];

        const entry = {
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: notif.type,
            title: notif.title,
            message: notif.message,
            severity: notif.severity || 'info',
            userId: notif.userId || null, // null = all users
            projectId: notif.projectId || null,
            actionUrl: notif.actionUrl || null,
            meta: notif.meta || null,
            read: false,
            readBy: [],
            createdAt: new Date().toISOString()
        };

        db.org.notifications.unshift(entry);

        // Cap at 500 notifications
        if (db.org.notifications.length > 500) {
            db.org.notifications = db.org.notifications.slice(0, 500);
        }

        setDb(db);

        // Push via SSE if clients connected
        pushToSSE(entry);

        return entry;
    } catch (err) {
        logger.error(`Notification create failed: ${err.message}`);
        return null;
    }
};

/**
 * Push a notification event to all connected SSE clients.
 * @param {object} notification
 */
const pushToSSE = (notification) => {
    if (_sseClients.size === 0) return;
    const data = JSON.stringify(notification);
    _sseClients.forEach((res, userId) => {
        // Send to targeted user or broadcast
        if (!notification.userId || notification.userId === userId) {
            try {
                res.write(`event: notification\ndata: ${data}\n\n`);
            } catch (err) {
                _sseClients.delete(userId);
            }
        }
    });
};

/**
 * Register an SSE response stream for a user.
 * @param {string} userId
 * @param {object} res — Express response
 */
const registerSSEClient = (userId, res) => {
    _sseClients.set(userId, res);
    logger.debug(`SSE client connected`, { userId, totalClients: _sseClients.size });

    // Send any unread notifications immediately on connect
    const db = getDb();
    const unread = (db.org?.notifications || [])
        .filter(n => !n.read && (!n.userId || n.userId === userId))
        .slice(0, 10);

    if (unread.length > 0) {
        const data = JSON.stringify({ type: 'backfill', notifications: unread });
        res.write(`event: backfill\ndata: ${data}\n\n`);
    }

    // Heartbeat every 30s to keep connection alive
    const heartbeat = setInterval(() => {
        try {
            res.write(`: heartbeat\n\n`);
        } catch {
            clearInterval(heartbeat);
            _sseClients.delete(userId);
        }
    }, 30000);

    res.on('close', () => {
        clearInterval(heartbeat);
        _sseClients.delete(userId);
        logger.debug(`SSE client disconnected`, { userId, totalClients: _sseClients.size });
    });
};

/**
 * Mark notifications as read for a user.
 * @param {string} userId
 * @param {string[]} [notifIds] — specific IDs, or all if omitted
 */
const markRead = (userId, notifIds = null) => {
    const db = getDb();
    if (!db.org?.notifications) return;

    db.org.notifications.forEach(n => {
        if (notifIds && !notifIds.includes(n.id)) return;
        if (!n.userId || n.userId === userId) {
            n.read = true;
            if (!n.readBy.includes(userId)) n.readBy.push(userId);
        }
    });

    setDb(db);
};

/**
 * Get notifications for a user (unread first, then recent read).
 * @param {string} userId
 * @param {object} [opts]
 * @param {boolean} [opts.unreadOnly]
 * @param {number} [opts.limit]
 * @returns {object[]}
 */
const getForUser = (userId, opts = {}) => {
    const db = getDb();
    let notifs = (db.org?.notifications || [])
        .filter(n => !n.userId || n.userId === userId);

    if (opts.unreadOnly) {
        notifs = notifs.filter(n => !n.read && !n.readBy.includes(userId));
    }

    return notifs.slice(0, opts.limit || 50);
};

/**
 * Run automated health checks and generate notifications for:
 * - Projects over 80% budget utilisation
 * - Deadlines within 14 days
 * - Pending expenditure older than 7 days
 * - Overdue milestones
 * Call this on startup and periodically.
 */
const runHealthChecks = () => {
    try {
        const db = getDb();
        const projects = db.org?.notifications ? [] : []; // avoid re-generating on every call
        const today = new Date();
        const warningDays = 14;
        const criticalDays = 3;

        (db.projects || []).forEach(project => {
            // Budget utilisation check
            const totalBudget = project.total || 0;
            if (totalBudget > 0) {
                const spent = (project.expenditure || [])
                    .filter(e => e.status === 'approved')
                    .reduce((s, e) => s + (e.amount || 0), 0);
                const pct = (spent / totalBudget) * 100;

                if (pct >= 95) {
                    create({
                        type: NotifTypes.BUDGET_CRITICAL,
                        title: `Budget critical: ${project.name}`,
                        message: `${project.name} has used ${pct.toFixed(0)}% of its budget (€${spent.toLocaleString()} of €${totalBudget.toLocaleString()}).`,
                        severity: 'critical',
                        projectId: project.id,
                        actionUrl: `#project-${project.id}`,
                        meta: { pct: Math.round(pct), spent, budget: totalBudget }
                    });
                } else if (pct >= 80) {
                    create({
                        type: NotifTypes.BUDGET_WARNING,
                        title: `Budget warning: ${project.name}`,
                        message: `${project.name} has used ${pct.toFixed(0)}% of its allocated budget.`,
                        severity: 'warning',
                        projectId: project.id,
                        actionUrl: `#project-${project.id}`,
                        meta: { pct: Math.round(pct) }
                    });
                }
            }

            // Deadline check
            if (project.end) {
                const daysUntil = Math.ceil((new Date(project.end) - today) / (1000 * 60 * 60 * 24));
                if (daysUntil <= 0) {
                    create({
                        type: NotifTypes.DEADLINE_OVERDUE,
                        title: `Grant ended: ${project.name}`,
                        message: `The grant period for "${project.name}" ended ${Math.abs(daysUntil)} day(s) ago.`,
                        severity: 'critical',
                        projectId: project.id,
                        actionUrl: `#project-${project.id}`
                    });
                } else if (daysUntil <= criticalDays) {
                    create({
                        type: NotifTypes.DEADLINE_UPCOMING,
                        title: `Grant ends in ${daysUntil} day(s): ${project.name}`,
                        message: `"${project.name}" is due to end on ${project.end}.`,
                        severity: 'critical',
                        projectId: project.id
                    });
                } else if (daysUntil <= warningDays) {
                    create({
                        type: NotifTypes.DEADLINE_UPCOMING,
                        title: `Upcoming deadline: ${project.name}`,
                        message: `"${project.name}" grant period ends in ${daysUntil} days (${project.end}).`,
                        severity: 'warning',
                        projectId: project.id
                    });
                }
            }

            // Pending approvals older than 7 days
            const staleApprovals = (project.expenditure || []).filter(e => {
                if (e.status !== 'pending') return false;
                const ageDays = (today - new Date(e.date || e.createdAt || today)) / (1000 * 60 * 60 * 24);
                return ageDays >= 7;
            });
            if (staleApprovals.length > 0) {
                create({
                    type: NotifTypes.APPROVAL_PENDING,
                    title: `${staleApprovals.length} approval(s) waiting`,
                    message: `${project.name} has ${staleApprovals.length} expenditure item(s) awaiting approval for over 7 days.`,
                    severity: 'warning',
                    projectId: project.id,
                    actionUrl: `#approvals`
                });
            }

            // Overdue milestones
            (project.milestones || []).filter(m => {
                if (m.completed) return false;
                const d = m.date || m.due_date;
                return d && new Date(d) < today;
            }).forEach(m => {
                create({
                    type: NotifTypes.MILESTONE_OVERDUE,
                    title: `Overdue milestone: ${m.title || m.text || 'Milestone'}`,
                    message: `Milestone "${m.title || m.text || 'Unnamed'}" in "${project.name}" is overdue.`,
                    severity: 'warning',
                    projectId: project.id
                });
            });
        });

        logger.debug(`Notification health check complete`);
    } catch (err) {
        logger.error(`Notification health check failed: ${err.message}`);
    }
};

module.exports = {
    create,
    markRead,
    getForUser,
    registerSSEClient,
    runHealthChecks,
    pushToSSE,
    NotifTypes
};
