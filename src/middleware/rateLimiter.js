/**
 * API Rate Limiting Middleware
 * Protects endpoints from abuse using a sliding window algorithm.
 * Multiple tiers: strict (auth), standard (API), relaxed (static).
 */

const rateLimit = require('express-rate-limit');
const { logger } = require('./logger');

// IPv6-safe IP extractor (required by express-rate-limit v7+)
const getIp = (req) => {
    const raw = req.ip || req.socket?.remoteAddress || 'unknown';
    // Normalise ::ffff: prefixed IPv4-mapped IPv6 addresses
    return raw.replace(/^::ffff:/, '');
};

/**
 * Create a standardized rate limit response.
 */
const rateLimitHandler = (req, res, _next, options) => {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    logger.warn(`Rate limit exceeded`, {
        ip,
        url: req.url,
        method: req.method,
        limit: options.max,
        windowMs: options.windowMs
    });
    res.status(429).json({
        error: 'Too many requests. Please slow down.',
        retryAfter: Math.ceil(options.windowMs / 1000),
        code: 'RATE_LIMIT_EXCEEDED'
    });
};

/**
 * Strict rate limiter for authentication endpoints.
 * 10 attempts per 15 minutes per IP.
 */
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
    keyGenerator: (req) => getIp(req),
    validate: { trustProxy: false, xForwardedForHeader: false },
    skip: (req) => process.env.NODE_ENV === 'test'
});

/**
 * Standard API rate limiter.
 * 200 requests per minute per IP.
 */
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
    keyGenerator: (req) => req.user?.id || getIp(req),
    validate: { trustProxy: false, xForwardedForHeader: false },
    skip: (req) => process.env.NODE_ENV === 'test'
});

/**
 * Write rate limiter for data mutation endpoints.
 * 60 writes per minute per user.
 */
const writeLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
    keyGenerator: (req) => req.user?.id || getIp(req),
    validate: { trustProxy: false, xForwardedForHeader: false },
    skip: (req) => process.env.NODE_ENV === 'test'
});

/**
 * Calendar export limiter — prevent bulk calendar scraping.
 * 30 per hour.
 */
const calendarLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
    keyGenerator: (req) => getIp(req),
    validate: { trustProxy: false, xForwardedForHeader: false },
    skip: (req) => process.env.NODE_ENV === 'test'
});

/**
 * Middleware that adds rate limit metadata to all responses.
 */
const rateLimitInfo = (req, res, next) => {
    res.setHeader('X-Service', 'FundFlow');
    res.setHeader('X-Version', '2.0.0');
    next();
};

module.exports = { authLimiter, apiLimiter, writeLimiter, calendarLimiter, rateLimitInfo };
