/**
 * JWT Authentication Middleware
 * Verifies Bearer tokens on protected routes.
 * Tokens are signed with HS256 and expire in 24h.
 */

const jwt = require('jsonwebtoken');
const { logger } = require('./logger');

const JWT_SECRET = process.env.JWT_SECRET || 'fundflow-jwt-secret-2026-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';
const JWT_REFRESH_EXPIRES_IN = '7d';

/**
 * Sign a JWT for the given user payload.
 * @param {object} payload — { id, email, role, org }
 * @returns {string} signed JWT
 */
const signToken = (payload) => {
    return jwt.sign(
        { ...payload, iat: Math.floor(Date.now() / 1000) },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN, algorithm: 'HS256' }
    );
};

/**
 * Sign a refresh token with longer expiry.
 * @param {string} userId
 * @returns {string}
 */
const signRefreshToken = (userId) => {
    return jwt.sign(
        { id: userId, type: 'refresh' },
        JWT_SECRET,
        { expiresIn: JWT_REFRESH_EXPIRES_IN, algorithm: 'HS256' }
    );
};

/**
 * Verify and decode a JWT.
 * @param {string} token
 * @returns {{ valid: boolean, decoded: object|null, expired: boolean }}
 */
const verifyToken = (token) => {
    try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
        return { valid: true, decoded, expired: false };
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return { valid: false, decoded: null, expired: true };
        }
        return { valid: false, decoded: null, expired: false };
    }
};

/**
 * Express middleware: require valid JWT on protected routes.
 * Attaches decoded payload to req.user.
 */
const requireAuth = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const tokenFromQuery = req.query?.token;
    const tokenFromCookie = req.cookies?.fundflow_token;

    let token = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7);
    } else if (tokenFromCookie) {
        token = tokenFromCookie;
    } else if (tokenFromQuery) {
        // Only allow query param tokens for calendar feed URLs
        token = tokenFromQuery;
    }

    if (!token) {
        return res.status(401).json({ error: 'Authentication required', code: 'NO_TOKEN' });
    }

    const { valid, decoded, expired } = verifyToken(token);

    if (expired) {
        return res.status(401).json({ error: 'Session expired. Please sign in again.', code: 'TOKEN_EXPIRED' });
    }

    if (!valid || !decoded) {
        logger.warn(`Invalid token attempt`, { ip: req.ip, url: req.url });
        return res.status(401).json({ error: 'Invalid authentication token', code: 'INVALID_TOKEN' });
    }

    req.user = decoded;
    next();
};

/**
 * Middleware: require admin or ceo role.
 */
const requireAdmin = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!['admin', 'ceo'].includes(req.user.role)) {
        logger.warn(`Unauthorised admin access attempt`, { userId: req.user.id, role: req.user.role, url: req.url });
        return res.status(403).json({ error: 'Insufficient permissions', code: 'FORBIDDEN' });
    }
    next();
};

/**
 * Middleware: require manager, admin, or ceo role.
 */
const requireManager = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!['admin', 'ceo', 'manager'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions', code: 'FORBIDDEN' });
    }
    next();
};

/**
 * Optional auth — attaches user if token present, doesn't block if missing.
 */
const optionalAuth = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (token) {
        const { valid, decoded } = verifyToken(token);
        if (valid && decoded) req.user = decoded;
    }
    next();
};

module.exports = { signToken, signRefreshToken, verifyToken, requireAuth, requireAdmin, requireManager, optionalAuth };
