/**
 * Export & Reporting API Routes
 * Auto-generates funder-ready reports, CSV exports, and financial summaries.
 * Supports: CSV, JSON, and text-based report formats.
 *
 * Routes:
 *   GET /api/export/csv/expenditure/:projectId
 *   GET /api/export/csv/staff
 *   GET /api/export/json/full
 *   GET /api/export/report/:projectId
 *   GET /api/export/financial-summary
 */

const express = require('express');
const router = express.Router();
const { requireAuth, requireAdmin, requireManager } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');
const { getDb } = require('../services/database');
const { log, Actions } = require('../services/auditLog');
const { logger } = require('../middleware/logger');

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * Escape a CSV cell value — handles commas, quotes, newlines.
 * @param {any} val
 * @returns {string}
 */
const csvCell = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

/**
 * Convert array of objects to CSV string.
 * @param {object[]} rows
 * @param {string[]} columns — ordered column keys
 * @param {string[]} [headers] — display headers matching columns order
 * @returns {string}
 */
const toCsv = (rows, columns, headers = null) => {
    const headerRow = (headers || columns).map(csvCell).join(',');
    const dataRows = rows.map(row =>
        columns.map(col => csvCell(row[col])).join(',')
    );
    return [headerRow, ...dataRows].join('\r\n');
};

/**
 * Format a number as currency string.
 * @param {number} n
 * @param {string} symbol
 * @returns {string}
 */
const fmt = (n, symbol = '€') => `${symbol}${(parseFloat(n) || 0).toFixed(2)}`;

/**
 * Set response headers for file download.
 * @param {object} res
 * @param {string} filename
 * @param {string} contentType
 */
const setDownloadHeaders = (res, filename, contentType) => {
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
};

// ─── ROUTES ───────────────────────────────────────────────────────────────────

/**
 * GET /api/export/csv/expenditure/:projectId
 * Export all expenditure for a project as CSV.
 */
router.get('/csv/expenditure/:projectId', requireAuth, (req, res) => {
    const db = getDb();
    const project = (db.projects || []).find(p => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const symbol = db.org?.currency_symbol || '€';
    const budgetLineMap = {};
    (project.budget_lines || []).forEach(bl => { budgetLineMap[bl.id] = bl.name; });

    const rows = (project.expenditure || []).map(e => ({
        date: e.date || '',
        description: e.description || '',
        budget_line: budgetLineMap[e.budget_line] || e.budget_line || '',
        amount: (e.amount || 0).toFixed(2),
        status: e.status || 'pending',
        reference: e.reference || '',
        supplier: e.supplier || '',
        approved_by: e.approved_by || '',
        notes: e.notes || ''
    }));

    const csv = toCsv(rows,
        ['date', 'description', 'budget_line', 'amount', 'status', 'reference', 'supplier', 'approved_by', 'notes'],
        ['Date', 'Description', 'Budget Line', `Amount (${symbol})`, 'Status', 'Reference', 'Supplier', 'Approved By', 'Notes']
    );

    const filename = `${project.name.replace(/[^a-z0-9]/gi, '_')}_expenditure_${new Date().toISOString().split('T')[0]}.csv`;
    setDownloadHeaders(res, filename, 'text/csv; charset=utf-8');
    res.send('\uFEFF' + csv); // BOM for Excel compatibility

    log({ action: Actions.REPORT_EXPORTED, userId: req.user.id, userName: req.user.name,
        targetId: project.id, targetType: 'project', meta: { format: 'csv', type: 'expenditure' } });
});

/**
 * GET /api/export/csv/hours/:projectId
 * Export all logged hours for a project as CSV.
 */
router.get('/csv/hours/:projectId', requireAuth, (req, res) => {
    const db = getDb();
    const project = (db.projects || []).find(p => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const staffMap = {};
    (db.staff || []).forEach(s => { staffMap[s.id] = s.name; });

    const rows = (project.hours || []).map(h => ({
        date: h.date || '',
        staff: staffMap[h.staff_id] || h.staff_id || '',
        hours: (h.hours || 0).toFixed(2),
        rate: (h.rate || 0).toFixed(2),
        cost: ((h.hours || 0) * (h.rate || 0)).toFixed(2),
        description: h.description || '',
        approved: h.approved ? 'Yes' : 'No'
    }));

    const csv = toCsv(rows,
        ['date', 'staff', 'hours', 'rate', 'cost', 'description', 'approved'],
        ['Date', 'Staff Member', 'Hours', 'Hourly Rate', 'Total Cost', 'Description', 'Approved']
    );

    const filename = `${project.name.replace(/[^a-z0-9]/gi, '_')}_hours_${new Date().toISOString().split('T')[0]}.csv`;
    setDownloadHeaders(res, filename, 'text/csv; charset=utf-8');
    res.send('\uFEFF' + csv);

    log({ action: Actions.REPORT_EXPORTED, userId: req.user.id, userName: req.user.name,
        targetId: project.id, targetType: 'project', meta: { format: 'csv', type: 'hours' } });
});

/**
 * GET /api/export/csv/staff
 * Export staff directory as CSV.
 */
router.get('/csv/staff', requireAuth, requireManager, (req, res) => {
    const db = getDb();
    const rows = (db.staff || []).map(s => ({
        name: s.name || '',
        email: s.email || '',
        role: s.role || '',
        title: s.title || '',
        joined: s.createdAt ? s.createdAt.split('T')[0] : '',
        last_login: s.lastLogin ? s.lastLogin.split('T')[0] : s.last_login || ''
    }));

    const csv = toCsv(rows,
        ['name', 'email', 'role', 'title', 'joined', 'last_login'],
        ['Name', 'Email', 'Role', 'Title', 'Joined', 'Last Login']
    );

    const filename = `staff_directory_${new Date().toISOString().split('T')[0]}.csv`;
    setDownloadHeaders(res, filename, 'text/csv; charset=utf-8');
    res.send('\uFEFF' + csv);
});

/**
 * GET /api/export/json/full
 * Export entire database as JSON (admin only). Strips passwords.
 */
router.get('/json/full', requireAdmin, (req, res) => {
    const db = getDb();
    const safe = {
        ...db,
        staff: (db.staff || []).map(({ password: _p, ...s }) => s),
        org: {
            ...db.org,
            user_passwords: undefined, // Remove plain passwords
            calendar_tokens: undefined // Remove calendar tokens
        },
        exportedAt: new Date().toISOString(),
        exportedBy: req.user.email
    };

    const filename = `fundflow_export_${new Date().toISOString().split('T')[0]}.json`;
    setDownloadHeaders(res, filename, 'application/json');
    res.send(JSON.stringify(safe, null, 2));

    log({ action: Actions.DATABASE_EXPORTED, userId: req.user.id, userName: req.user.name,
        meta: { format: 'json' }, ip: req.ip });
});

/**
 * GET /api/export/report/:projectId
 * Generate a structured funder-ready text report for a project.
 */
router.get('/report/:projectId', requireAuth, (req, res) => {
    const db = getDb();
    const p = (db.projects || []).find(pr => pr.id === req.params.projectId);
    if (!p) return res.status(404).json({ error: 'Project not found' });

    const symbol = db.org?.currency_symbol || '€';
    const orgName = db.org?.name || 'Organisation';
    const approvedSpend = (p.expenditure || [])
        .filter(e => e.status === 'approved')
        .reduce((s, e) => s + (e.amount || 0), 0);
    const pctUsed = p.total > 0 ? ((approvedSpend / p.total) * 100).toFixed(1) : 0;
    const milestonesDone = (p.milestones || []).filter(m => m.completed).length;
    const totalMilestones = (p.milestones || []).length;
    const staffMap = {};
    (db.staff || []).forEach(s => { staffMap[s.id] = s.name; });
    const team = (p.team || []).map(id => staffMap[id] || id).join(', ');

    const lines = [
        `FUNDFLOW — GRANT PROGRESS REPORT`,
        `Generated: ${new Date().toLocaleString('en-IE')}`,
        `Organisation: ${orgName}`,
        `=`.repeat(60),
        ``,
        `PROJECT: ${p.name}`,
        `Funder: ${p.funder || 'N/A'}`,
        `Reference: ${p.reference || 'N/A'}`,
        `Status: ${p.status_override || 'Auto'}`,
        `Period: ${p.start || 'N/A'} to ${p.end || 'N/A'}`,
        `Team: ${team || 'N/A'}`,
        ``,
        `FINANCIAL SUMMARY`,
        `-`.repeat(40),
        `Total Grant Award:  ${fmt(p.total, symbol)}`,
        `Approved Expenditure: ${fmt(approvedSpend, symbol)} (${pctUsed}%)`,
        `Remaining Balance:  ${fmt((p.total || 0) - approvedSpend, symbol)}`,
        `Pending Approval:   ${fmt((p.expenditure || []).filter(e => e.status === 'pending').reduce((s, e) => s + e.amount, 0), symbol)}`,
        ``,
        `BUDGET LINE BREAKDOWN`,
        `-`.repeat(40),
        ...(p.budget_lines || []).map(bl => {
            const spent = (p.expenditure || [])
                .filter(e => e.status === 'approved' && e.budget_line === bl.id)
                .reduce((s, e) => s + e.amount, 0);
            const blPct = bl.amount > 0 ? ((spent / bl.amount) * 100).toFixed(0) : 0;
            return `  ${(bl.name || 'Unnamed').padEnd(30)} ${fmt(spent, symbol).padStart(12)} / ${fmt(bl.amount, symbol).padStart(12)}  (${blPct}%)`;
        }),
        ``,
        `MILESTONES: ${milestonesDone}/${totalMilestones} completed`,
        `-`.repeat(40),
        ...(p.milestones || []).map(m => {
            const d = m.date || m.due_date || 'N/A';
            const status = m.completed ? '✓ DONE' : '○ OPEN';
            return `  [${status}] ${(m.title || m.text || 'Milestone').padEnd(40)} ${d}`;
        }),
        ``,
        `APPROVED EXPENDITURE LOG`,
        `-`.repeat(40),
        ...(p.expenditure || []).filter(e => e.status === 'approved').map(e =>
            `  ${(e.date || 'N/A').padEnd(12)} ${(e.description || '').substring(0, 35).padEnd(36)} ${fmt(e.amount, symbol).padStart(10)}`
        ),
        ``,
        `=`.repeat(60),
        `Report generated by FundFlow v2.0.0`,
        `Printed: ${new Date().toISOString()}`,
        ``
    ];

    const reportText = lines.join('\n');
    const filename = `${p.name.replace(/[^a-z0-9]/gi, '_')}_report_${new Date().toISOString().split('T')[0]}.txt`;
    setDownloadHeaders(res, filename, 'text/plain; charset=utf-8');
    res.send(reportText);

    log({ action: Actions.REPORT_GENERATED, userId: req.user.id, userName: req.user.name,
        targetId: p.id, targetType: 'project', meta: { format: 'text' } });
});

/**
 * GET /api/export/financial-summary
 * Organisation-wide financial overview (CSV).
 */
router.get('/financial-summary', requireAuth, requireManager, (req, res) => {
    const db = getDb();
    const symbol = db.org?.currency_symbol || '€';

    const rows = (db.projects || []).map(p => {
        const approved = (p.expenditure || [])
            .filter(e => e.status === 'approved')
            .reduce((s, e) => s + (e.amount || 0), 0);
        const pending = (p.expenditure || [])
            .filter(e => e.status === 'pending')
            .reduce((s, e) => s + (e.amount || 0), 0);
        const pct = p.total > 0 ? ((approved / p.total) * 100).toFixed(1) : '0.0';
        return {
            project: p.name,
            funder: p.funder || '',
            budget: p.total?.toFixed(2) || '0.00',
            approved: approved.toFixed(2),
            pending: pending.toFixed(2),
            remaining: ((p.total || 0) - approved).toFixed(2),
            utilisation_pct: pct,
            status: p.status_override || 'Auto',
            start: p.start || '',
            end: p.end || ''
        };
    });

    const csv = toCsv(rows,
        ['project', 'funder', 'budget', 'approved', 'pending', 'remaining', 'utilisation_pct', 'status', 'start', 'end'],
        ['Project', 'Funder', `Budget (${symbol})`, `Approved (${symbol})`, `Pending (${symbol})`, `Remaining (${symbol})`, 'Utilisation %', 'Status', 'Start Date', 'End Date']
    );

    const filename = `financial_summary_${new Date().toISOString().split('T')[0]}.csv`;
    setDownloadHeaders(res, filename, 'text/csv; charset=utf-8');
    res.send('\uFEFF' + csv);

    log({ action: Actions.DATABASE_EXPORTED, userId: req.user.id, userName: req.user.name,
        meta: { format: 'csv', type: 'financial_summary' } });
});

module.exports = router;
