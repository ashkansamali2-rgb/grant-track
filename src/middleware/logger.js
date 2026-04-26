/**
 * Winston + Morgan structured logging middleware.
 * Logs to console (dev) and rotating files (production).
 * PII scrubbing ensures no passwords/tokens leak into logs.
 */

const { createLogger, format, transports } = require('winston');
const path = require('path');
const fs = require('fs');

// Ensure logs directory exists
const LOGS_DIR = path.join(__dirname, '../../logs');
if (!fs.existsSync(LOGS_DIR)) {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
}

// Sensitive field names to scrub from log output
const SENSITIVE_FIELDS = ['password', 'token', 'secret', 'api_key', 'authorization', 'cookie', 'x-auth-token'];

/**
 * Recursively redact sensitive keys in an object.
 * @param {any} obj
 * @returns {any}
 */
const scrubSensitive = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(scrubSensitive);
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
        if (SENSITIVE_FIELDS.some(sf => key.toLowerCase().includes(sf))) {
            result[key] = '[REDACTED]';
        } else if (value && typeof value === 'object') {
            result[key] = scrubSensitive(value);
        } else {
            result[key] = value;
        }
    }
    return result;
};

// Custom format: timestamp + level + message + optional meta
const logFormat = format.combine(
    format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    format.errors({ stack: true }),
    format.printf(({ timestamp, level, message, ...meta }) => {
        const scrubbedMeta = Object.keys(meta).length ? JSON.stringify(scrubSensitive(meta)) : '';
        return `[${timestamp}] ${level.toUpperCase().padEnd(5)}: ${message}${scrubbedMeta ? ' ' + scrubbedMeta : ''}`;
    })
);

// Console format with colors for development
const consoleFormat = format.combine(
    format.colorize({ all: true }),
    format.timestamp({ format: 'HH:mm:ss' }),
    format.printf(({ timestamp, level, message }) => `[${timestamp}] ${level}: ${message}`)
);

const logger = createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: logFormat,
    transports: [
        // Always log to console
        new transports.Console({ format: consoleFormat }),
        // Application log (info+)
        new transports.File({
            filename: path.join(LOGS_DIR, 'app.log'),
            maxsize: 10 * 1024 * 1024, // 10MB
            maxFiles: 5,
            tailable: true
        }),
        // Error log (error only)
        new transports.File({
            filename: path.join(LOGS_DIR, 'error.log'),
            level: 'error',
            maxsize: 5 * 1024 * 1024,
            maxFiles: 3,
            tailable: true
        })
    ],
    exitOnError: false
});

/**
 * Morgan-compatible stream for HTTP access logs via Winston.
 */
logger.stream = {
    write: (message) => logger.http(message.trim())
};

/**
 * Express middleware: log every incoming request.
 */
const requestLogger = (req, res, next) => {
    const start = Date.now();
    const { method, url, ip } = req;

    res.on('finish', () => {
        const duration = Date.now() - start;
        const { statusCode } = res;
        const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
        logger[level](`${method} ${url} ${statusCode} ${duration}ms`, {
            ip: ip || req.connection?.remoteAddress,
            userAgent: req.headers['user-agent'],
            userId: req.user?.id || null
        });
    });

    next();
};

/**
 * Express error logging middleware (must be after routes).
 */
const errorLogger = (err, req, res, next) => {
    logger.error(`Unhandled error: ${err.message}`, {
        stack: err.stack,
        method: req.method,
        url: req.url,
        userId: req.user?.id || null
    });
    next(err);
};

/**
 * Express global error handler (must be last middleware).
 */
const errorHandler = (err, req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const isDev = process.env.NODE_ENV !== 'production';
    res.status(status).json({
        error: err.message || 'Internal Server Error',
        ...(isDev && { stack: err.stack })
    });
};

module.exports = { logger, requestLogger, errorLogger, errorHandler, scrubSensitive };
