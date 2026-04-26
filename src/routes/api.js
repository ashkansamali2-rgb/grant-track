/**
 * Main REST API Routes
 * Handles auth, data persistence, user management, and project operations.
 * All sensitive routes require JWT authentication.
 */

const express = require('express');
const router = express.Router();
const { signToken, signRefreshToken, verifyToken, requireAuth, requireAdmin } = require('../middleware/auth');
const { authLimiter, writeLimiter } = require('../middleware/rateLimiter');
const { getDb, setDb, authenticateUser, createUser, updateLastLogin } = require('../services/database');
const { hashPassword, generateToken } = require('../services/encryption');
const { logger } = require('../middleware/logger');

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

/**
 * POST /api/auth/login
 * Authenticate with email + password. Returns JWT + refresh token.
 */
router.post('/auth/login', authLimiter, (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    // Basic input validation
    if (typeof email !== 'string' || email.length > 320) {
        return res.status(400).json({ error: 'Invalid email format' });
    }
    if (typeof password !== 'string' || password.length > 128) {
        return res.status(400).json({ error: 'Invalid password' });
    }

    const user = authenticateUser(email.trim(), password);
    if (!user) {
        logger.warn(`Failed login attempt`, { email: email.toLowerCase(), ip: req.ip });
        return res.status(401).json({ error: 'Incorrect email or password' });
    }

    updateLastLogin(user.id);
    const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
    const refreshToken = signRefreshToken(user.id);

    logger.info(`User logged in`, { userId: user.id, email: user.email });

    res.json({
        token,
        refreshToken,
        user,
        expiresIn: 86400 // 24h in seconds
    });
});

/**
 * POST /api/auth/signup
 * Register a new user account.
 */
router.post('/auth/signup', authLimiter, (req, res) => {
    const { name, email, password, role, org, title } = req.body || {};

    // Validation
    if (!name || !email || !password) {
        return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (typeof name !== 'string' || name.trim().length < 2 || name.length > 100) {
        return res.status(400).json({ error: 'Name must be 2–100 characters' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email address' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be 8–128 characters' });
    }
    const validRoles = ['ceo', 'admin', 'manager', 'worker'];
    if (role && !validRoles.includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
    }

    const result = createUser({ name: name.trim(), email: email.toLowerCase().trim(), password, role, org, title });
    if (!result.success) {
        return res.status(409).json({ error: result.error });
    }

    const token = signToken({
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        name: result.user.name
    });

    logger.info(`New user registered`, { userId: result.user.id, email: result.user.email });
    res.status(201).json({ token, user: result.user });
});

/**
 * POST /api/auth/refresh
 * Exchange refresh token for a new access token.
 */
router.post('/auth/refresh', (req, res) => {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });

    const { valid, decoded } = verifyToken(refreshToken);
    if (!valid || decoded?.type !== 'refresh') {
        return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const db = getDb();
    const user = (db.staff || []).find(s => s.id === decoded.id);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
    res.json({ token, expiresIn: 86400 });
});

/**
 * GET /api/auth/me
 * Get current user profile.
 */
router.get('/auth/me', requireAuth, (req, res) => {
    const db = getDb();
    const user = (db.staff || []).find(s => s.id === req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { password: _pw, ...safeUser } = user;
    res.json(safeUser);
});

// ─── DATA ROUTES ──────────────────────────────────────────────────────────────

/**
 * GET /api/data
 * Return full database for the authenticated session.
 */
router.get('/data', requireAuth, (req, res) => {
    const db = getDb();
    // Strip passwords from staff records
    const safeDb = {
        ...db,
        staff: (db.staff || []).map(({ password: _pw, ...s }) => s)
    };
    res.json(safeDb);
});

/**
 * POST /api/save  (legacy compat) + POST /api/data
 * Save the full database state.
 */
const handleSave = (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Invalid data payload' });
    }

    // Never overwrite server-managed password hashes with plain text from client
    const existingDb = getDb();
    const incoming = body;

    const mergedStaff = (incoming.staff || []).map(incomingUser => {
        const existing = (existingDb.staff || []).find(s => s.id === incomingUser.id);
        if (existing) {
            // Preserve server-side password hash
            return { ...incomingUser, password: existing.password };
        }
        // New user from client — hash plain password if present
        if (incomingUser.password && !incomingUser.password.startsWith('pbkdf2:')) {
            return { ...incomingUser, password: hashPassword(incomingUser.password) };
        }
        return incomingUser;
    });

    const safeData = { ...incoming, staff: mergedStaff };
    setDb(safeData);

    logger.info(`Database saved`, { userId: req.user?.id, staffCount: mergedStaff.length });
    res.json({ status: 'success', timestamp: new Date().toISOString() });
};

router.post('/save', requireAuth, writeLimiter, handleSave);
router.post('/data', requireAuth, writeLimiter, handleSave);

// ─── STAFF / USER MANAGEMENT ──────────────────────────────────────────────────

/**
 * GET /api/staff
 * List all staff (passwords excluded).
 */
router.get('/staff', requireAuth, (req, res) => {
    const db = getDb();
    const staff = (db.staff || []).map(({ password: _pw, ...s }) => s);
    res.json(staff);
});

/**
 * PATCH /api/staff/:id
 * Update a staff member (admin only, or own profile).
 */
router.patch('/staff/:id', requireAuth, writeLimiter, (req, res) => {
    const { id } = req.params;
    // Only allow self-edit or admin
    if (req.user.id !== id && !['admin', 'ceo'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Cannot modify other users' });
    }

    const db = getDb();
    const idx = (db.staff || []).findIndex(s => s.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Staff member not found' });

    const allowedFields = ['name', 'title', 'preferred_name', 'color', 'initials'];
    // Admins can also change role
    if (['admin', 'ceo'].includes(req.user.role)) allowedFields.push('role', 'email');

    const updates = {};
    for (const field of allowedFields) {
        if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    // Password change requires current password verification
    if (req.body.newPassword) {
        const { verifyPassword } = require('../services/encryption');
        if (!verifyPassword(req.body.currentPassword, db.staff[idx].password)) {
            return res.status(400).json({ error: 'Current password is incorrect' });
        }
        if (req.body.newPassword.length < 8) {
            return res.status(400).json({ error: 'New password must be at least 8 characters' });
        }
        updates.password = hashPassword(req.body.newPassword);
    }

    db.staff[idx] = { ...db.staff[idx], ...updates, updatedAt: new Date().toISOString() };
    setDb(db);

    const { password: _pw, ...safeUser } = db.staff[idx];
    res.json(safeUser);
});

/**
 * DELETE /api/staff/:id
 * Remove a staff member (admin only).
 */
router.delete('/staff/:id', requireAuth, requireAdmin, writeLimiter, (req, res) => {
    const { id } = req.params;
    if (id === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
    const db = getDb();
    const before = (db.staff || []).length;
    db.staff = (db.staff || []).filter(s => s.id !== id);
    if (db.staff.length === before) return res.status(404).json({ error: 'Staff member not found' });
    setDb(db);
    logger.info(`Staff member deleted`, { deletedId: id, byUserId: req.user.id });
    res.json({ success: true });
});

// ─── PROJECT ROUTES ───────────────────────────────────────────────────────────

/**
 * GET /api/projects
 * List all projects.
 */
router.get('/projects', requireAuth, (req, res) => {
    const db = getDb();
    res.json(db.projects || []);
});

/**
 * POST /api/projects
 * Create a new project.
 */
router.post('/projects', requireAuth, writeLimiter, (req, res) => {
    if (!['admin', 'ceo', 'manager'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions to create projects' });
    }

    const { name, funder, total, start, end } = req.body || {};
    if (!name || !funder) {
        return res.status(400).json({ error: 'Project name and funder are required' });
    }

    const db = getDb();
    const project = {
        id: 'proj_' + Date.now(),
        name: name.trim(),
        funder: funder.trim(),
        total: parseFloat(total) || 0,
        start: start || new Date().toISOString().split('T')[0],
        end: end || '',
        budget_lines: [],
        expenditure: [],
        milestones: [],
        hours: [],
        team: [req.user.id],
        status_override: 'Auto',
        color: '#1A3A52',
        createdAt: new Date().toISOString(),
        createdBy: req.user.id
    };

    if (!db.projects) db.projects = [];
    db.projects.push(project);
    setDb(db);

    logger.info(`Project created`, { projectId: project.id, name: project.name, userId: req.user.id });
    res.status(201).json(project);
});

// ─── ANALYTICS ROUTES ─────────────────────────────────────────────────────────

/**
 * GET /api/analytics/summary
 * High-level financial summary across all projects.
 */
router.get('/analytics/summary', requireAuth, (req, res) => {
    const db = getDb();
    const projects = db.projects || [];

    const totalBudget = projects.reduce((s, p) => s + (p.total || 0), 0);
    const totalSpent = projects.reduce((s, p) => {
        return s + (p.expenditure || [])
            .filter(e => e.status === 'approved')
            .reduce((sum, e) => sum + (e.amount || 0), 0);
    }, 0);
    const activeProjects = projects.filter(p => p.status_override !== 'Completed' && p.status_override !== 'Cancelled').length;
    const overdueProjects = projects.filter(p => p.end && new Date(p.end) < new Date() && p.status_override !== 'Completed').length;

    const pendingExpenditure = projects.reduce((s, p) => {
        return s + (p.expenditure || [])
            .filter(e => e.status === 'pending')
            .reduce((sum, e) => sum + (e.amount || 0), 0);
    }, 0);

    res.json({
        totalBudget,
        totalSpent,
        remaining: totalBudget - totalSpent,
        utilisation: totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0,
        activeProjects,
        overdueProjects,
        pendingExpenditure,
        staffCount: (db.staff || []).length,
        generatedAt: new Date().toISOString()
    });
});

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────

router.get('/health', (req, res) => {
    const db = getDb();
    res.json({
        status: 'ok',
        version: '2.0.0',
        uptime: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        database: {
            projects: (db.projects || []).length,
            staff: (db.staff || []).length
        },
        environment: process.env.NODE_ENV || 'development'
    });
});

module.exports = router;
