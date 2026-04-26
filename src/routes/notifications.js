/**
 * Notifications & Audit Log API Routes
 * - GET  /api/notifications          — list for current user
 * - POST /api/notifications/read     — mark as read
 * - GET  /api/notifications/stream   — SSE live push
 * - GET  /api/audit                  — full audit log (admin)
 * - GET  /api/audit/summary          — compliance summary (admin)
 * - GET  /api/audit/project/:id      — project-specific audit
 */

const express = require('express');
const router = express.Router();
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');
const notif = require('../services/notifications');
const audit = require('../services/auditLog');
const { logger } = require('../middleware/logger');

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────

/**
 * GET /api/notifications
 * Returns up to 50 most recent notifications for the current user.
 */
router.get('/', requireAuth, (req, res) => {
    const unreadOnly = req.query.unread === 'true';
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const items = notif.getForUser(req.user.id, { unreadOnly, limit });
    const unreadCount = notif.getForUser(req.user.id, { unreadOnly: true, limit: 200 }).length;
    res.json({ notifications: items, unreadCount, total: items.length });
});

/**
 * POST /api/notifications/read
 * Mark notifications as read.
 * Body: { ids: string[] } — omit for all.
 */
router.post('/read', requireAuth, (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
    notif.markRead(req.user.id, ids);
    res.json({ success: true });
});

/**
 * GET /api/notifications/stream
 * Server-Sent Events endpoint for real-time notification push.
 */
router.get('/stream', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    res.flushHeaders();

    // Send initial connected event
    res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.user.id, ts: new Date().toISOString() })}\n\n`);

    notif.registerSSEClient(req.user.id, res);

    logger.info(`SSE stream opened`, { userId: req.user.id });
});

/**
 * POST /api/notifications/check
 * Trigger a manual health check to generate fresh notifications.
 */
router.post('/check', requireAuth, (req, res) => {
    notif.runHealthChecks();
    const items = notif.getForUser(req.user.id, { unreadOnly: true, limit: 20 });
    res.json({ checked: true, newNotifications: items.length, notifications: items });
});

// ─── AUDIT LOG ────────────────────────────────────────────────────────────────

/**
 * GET /api/audit
 * Full audit log — admin/ceo only.
 * Query params: userId, action, targetId, targetType, since, limit
 */
router.get('/audit', requireAdmin, (req, res) => {
    const { userId, action, targetId, targetType, since, limit } = req.query;
    const entries = audit.query({
        userId, action, targetId, targetType,
        since,
        limit: Math.min(parseInt(limit) || 100, 500)
    });
    res.json({ entries, total: entries.length });
});

/**
 * GET /api/audit/summary
 * 90-day compliance summary — admin/ceo only.
 */
router.get('/audit/summary', requireAdmin, (req, res) => {
    const summary = audit.complianceSummary();
    res.json(summary);
});

/**
 * GET /api/audit/project/:id
 * Audit trail for a specific project — admin/manager.
 */
router.get('/audit/project/:id', requireAuth, (req, res) => {
    if (!['admin', 'ceo', 'manager'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
    }
    const entries = audit.projectReport(req.params.id);
    res.json({ entries, total: entries.length, projectId: req.params.id });
});

module.exports = router;
