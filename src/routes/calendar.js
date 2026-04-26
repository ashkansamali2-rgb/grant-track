/**
 * Calendar API Routes
 * Bidirectional calendar sync: export iCal feeds, handle Google Calendar OAuth,
 * and manage WebCal subscriptions for persistent calendar sync.
 */

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { calendarLimiter } = require('../middleware/rateLimiter');
const { getDb, setDb } = require('../services/database');
const { generateToken } = require('../services/encryption');
const { logger } = require('../middleware/logger');

// ─── iCAL GENERATION ──────────────────────────────────────────────────────────

/**
 * Build a VCalendar string from all project milestones and deadlines.
 * @param {object} db
 * @param {string[]} [projectIds] — filter to specific projects, or all if omitted
 * @returns {string} iCal formatted string
 */
const buildICalFeed = (db, projectIds = null) => {
    const projects = (db.projects || []).filter(p =>
        !projectIds || projectIds.includes(p.id)
    );

    const icalLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//FundFlow//Grant Management//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:FundFlow – ${db.org?.name || 'Grants'}`,
        'X-WR-CALDESC:Grant milestones and reporting deadlines from FundFlow',
        'X-WR-TIMEZONE:Europe/Dublin',
        'BEGIN:VTIMEZONE',
        'TZID:Europe/Dublin',
        'BEGIN:STANDARD',
        'DTSTART:19701025T020000',
        'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10',
        'TZOFFSETFROM:+0100',
        'TZOFFSETTO:+0000',
        'TZNAME:GMT',
        'END:STANDARD',
        'BEGIN:DAYLIGHT',
        'DTSTART:19700329T010000',
        'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3',
        'TZOFFSETFROM:+0000',
        'TZOFFSETTO:+0100',
        'TZNAME:IST',
        'END:DAYLIGHT',
        'END:VTIMEZONE'
    ];

    const formatDT = (isoDate) => {
        if (!isoDate) return '';
        const d = new Date(isoDate);
        if (isNaN(d.getTime())) return '';
        return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '';
        return dateStr.replace(/-/g, '') + 'T090000Z';
    };

    const escape = (s) => (s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const now = formatDT(new Date().toISOString());

    projects.forEach(project => {
        // Project deadline event
        if (project.end) {
            const uid = `deadline-${project.id}@fundflow`;
            icalLines.push(
                'BEGIN:VEVENT',
                `UID:${uid}`,
                `DTSTAMP:${now}`,
                `DTSTART;VALUE=DATE:${project.end.replace(/-/g, '')}`,
                `DTEND;VALUE=DATE:${project.end.replace(/-/g, '')}`,
                `SUMMARY:DEADLINE – ${escape(project.name)}`,
                `DESCRIPTION:Grant end date for ${escape(project.name)} funded by ${escape(project.funder || '')}`,
                `CATEGORIES:DEADLINE`,
                `STATUS:CONFIRMED`,
                `TRANSP:TRANSPARENT`,
                'END:VEVENT'
            );
        }

        // Report due date events
        if (project.next_report_due) {
            icalLines.push(
                'BEGIN:VEVENT',
                `UID:report-${project.id}@fundflow`,
                `DTSTAMP:${now}`,
                `DTSTART;VALUE=DATE:${project.next_report_due.replace(/-/g, '')}`,
                `DTEND;VALUE=DATE:${project.next_report_due.replace(/-/g, '')}`,
                `SUMMARY:REPORT DUE – ${escape(project.name)}`,
                `DESCRIPTION:Funder report due for ${escape(project.name)}`,
                `CATEGORIES:REPORT`,
                `STATUS:CONFIRMED`,
                `TRANSP:TRANSPARENT`,
                'END:VEVENT'
            );
        }

        // Milestone events
        (project.milestones || []).forEach((m, idx) => {
            const mDate = m.date || m.due_date;
            if (!mDate) return;
            const uid = `milestone-${project.id}-${m.id || idx}@fundflow`;
            const status = m.completed ? 'COMPLETED' : 'CONFIRMED';
            icalLines.push(
                'BEGIN:VEVENT',
                `UID:${uid}`,
                `DTSTAMP:${now}`,
                `DTSTART;VALUE=DATE:${mDate.replace(/-/g, '')}`,
                `DTEND;VALUE=DATE:${mDate.replace(/-/g, '')}`,
                `SUMMARY:${escape(m.title || m.name || m.text || 'Milestone')} – ${escape(project.name)}`,
                `DESCRIPTION:Milestone for ${escape(project.name)}: ${escape(m.title || m.text || '')}`,
                `CATEGORIES:MILESTONE`,
                `STATUS:${status}`,
                m.completed ? `COMPLETED:${now}` : '',
                `TRANSP:TRANSPARENT`,
                'END:VEVENT'
            ).filter(Boolean);
        });

        // Expenditure approval deadlines
        (project.expenditure || [])
            .filter(e => e.status === 'pending' && e.date)
            .forEach((e, idx) => {
                icalLines.push(
                    'BEGIN:VEVENT',
                    `UID:expense-${project.id}-${e.id || idx}@fundflow`,
                    `DTSTAMP:${now}`,
                    `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`,
                    `DTEND;VALUE=DATE:${e.date.replace(/-/g, '')}`,
                    `SUMMARY:PENDING APPROVAL – ${escape(project.name)} (${db.org?.currency_symbol || '€'}${(e.amount || 0).toFixed(2)})`,
                    `DESCRIPTION:Expenditure pending approval: ${escape(e.description || '')}`,
                    `CATEGORIES:FINANCE`,
                    `STATUS:CONFIRMED`,
                    'END:VEVENT'
                );
            });
    });

    icalLines.push('END:VCALENDAR');
    return icalLines.filter(l => l !== '').join('\r\n');
};

// ─── ROUTES ───────────────────────────────────────────────────────────────────

/**
 * GET /api/calendar/ical
 * Download a full iCal file (requires auth).
 */
router.get('/ical', requireAuth, calendarLimiter, (req, res) => {
    const db = getDb();
    const ical = buildICalFeed(db);

    const filename = `fundflow-${(db.org?.name || 'grants').toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.ics`;

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send(ical);

    logger.info(`iCal exported`, { userId: req.user.id, eventCount: (db.projects || []).length });
});

/**
 * GET /api/calendar/feed/:token
 * WebCal subscription endpoint — persistent URL for calendar apps.
 * Token is a per-user calendar token stored in org.calendar_tokens.
 */
router.get('/feed/:token', calendarLimiter, (req, res) => {
    const { token } = req.params;
    const db = getDb();

    const tokenRecord = (db.org?.calendar_tokens || []).find(t => t.token === token);
    if (!tokenRecord) {
        return res.status(401).json({ error: 'Invalid calendar token' });
    }

    // Check token expiry (optional — calendar tokens are long-lived)
    if (tokenRecord.expiresAt && new Date(tokenRecord.expiresAt) < new Date()) {
        return res.status(401).json({ error: 'Calendar token expired' });
    }

    const ical = buildICalFeed(db, tokenRecord.projectIds || null);

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="fundflow.ics"');
    res.setHeader('Cache-Control', 'max-age=3600'); // 1h cache for calendar apps
    res.send(ical);

    logger.debug(`Calendar feed served`, { token: token.slice(0, 8) + '...', userId: tokenRecord.userId });
});

/**
 * POST /api/calendar/token
 * Generate a persistent calendar subscription token.
 */
router.post('/token', requireAuth, (req, res) => {
    const db = getDb();
    const token = generateToken(24);

    if (!db.org.calendar_tokens) db.org.calendar_tokens = [];

    // Remove any existing token for this user
    db.org.calendar_tokens = db.org.calendar_tokens.filter(t => t.userId !== req.user.id);

    const record = {
        token,
        userId: req.user.id,
        createdAt: new Date().toISOString(),
        projectIds: req.body?.projectIds || null // null = all projects
    };
    db.org.calendar_tokens.push(record);
    setDb(db);

    const host = req.get('host');
    const protocol = req.secure ? 'https' : 'http';
    const webcalUrl = `webcal://${host}/api/calendar/feed/${token}`;
    const httpsUrl = `${protocol}://${host}/api/calendar/feed/${token}`;

    logger.info(`Calendar token generated`, { userId: req.user.id });
    res.json({ token, webcalUrl, httpsUrl });
});

/**
 * DELETE /api/calendar/token
 * Revoke the current user's calendar token.
 */
router.delete('/token', requireAuth, (req, res) => {
    const db = getDb();
    const before = (db.org.calendar_tokens || []).length;
    db.org.calendar_tokens = (db.org.calendar_tokens || []).filter(t => t.userId !== req.user.id);
    if (db.org.calendar_tokens.length < before) {
        setDb(db);
        logger.info(`Calendar token revoked`, { userId: req.user.id });
    }
    res.json({ success: true });
});

/**
 * POST /api/calendar/google/connect
 * Store Google Calendar OAuth credentials.
 * In a full production deployment, this would initiate the OAuth2 flow.
 * Here we store the integration config and mark it as connected.
 */
router.post('/google/connect', requireAuth, (req, res) => {
    const { email, accessToken, refreshToken, calendarId } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Google account email required' });

    const db = getDb();
    if (!db.org.calendar_integrations) db.org.calendar_integrations = {};

    db.org.calendar_integrations.google = {
        connected: true,
        email,
        calendarId: calendarId || 'primary',
        connectedAt: new Date().toISOString(),
        connectedBy: req.user.id,
        // In production: store encrypted OAuth tokens
        hasToken: !!(accessToken || refreshToken)
    };
    setDb(db);

    logger.info(`Google Calendar connected`, { userId: req.user.id, googleEmail: email });
    res.json({ success: true, integration: db.org.calendar_integrations.google });
});

/**
 * DELETE /api/calendar/google/disconnect
 * Remove Google Calendar integration.
 */
router.delete('/google/disconnect', requireAuth, (req, res) => {
    const db = getDb();
    if (db.org.calendar_integrations?.google) {
        delete db.org.calendar_integrations.google;
        setDb(db);
    }
    logger.info(`Google Calendar disconnected`, { userId: req.user.id });
    res.json({ success: true });
});

/**
 * GET /api/calendar/events
 * Return all calendar events from the database (milestones + deadlines).
 */
router.get('/events', requireAuth, (req, res) => {
    const db = getDb();
    const events = [];

    (db.projects || []).forEach(p => {
        (p.milestones || []).forEach(m => {
            const d = m.date || m.due_date;
            if (d) events.push({
                id: `milestone-${p.id}-${m.id || events.length}`,
                title: (m.title || m.name || m.text || 'Milestone') + ' — ' + p.name,
                date: d,
                type: 'milestone',
                project: { id: p.id, name: p.name, color: p.color },
                completed: !!m.completed
            });
        });

        if (p.end) events.push({
            id: `deadline-${p.id}`,
            title: 'DEADLINE: ' + p.name,
            date: p.end,
            type: 'deadline',
            project: { id: p.id, name: p.name, color: '#ef4444' },
            completed: p.status_override === 'Completed'
        });

        if (p.next_report_due) events.push({
            id: `report-${p.id}`,
            title: 'Report Due: ' + p.name,
            date: p.next_report_due,
            type: 'report',
            project: { id: p.id, name: p.name, color: '#f59e0b' },
            completed: false
        });
    });

    events.sort((a, b) => a.date > b.date ? 1 : -1);
    res.json(events);
});

module.exports = router;
