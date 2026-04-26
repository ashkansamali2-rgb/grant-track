/**
 * FundFlow Express Application
 * Full-stack charity grant management platform.
 *
 * Architecture:
 *  - Express.js with Helmet security headers
 *  - JWT authentication with refresh tokens
 *  - AES-256-GCM database encryption
 *  - Winston structured logging
 *  - Express-rate-limit on all API routes
 *  - Chokidar file watcher for hot-reload in development
 */

'use strict';

const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const fs = require('fs');

const { logger, requestLogger, errorLogger, errorHandler } = require('./middleware/logger');
const { rateLimitInfo, apiLimiter } = require('./middleware/rateLimiter');
const apiRouter = require('./routes/api');
const calendarRouter = require('./routes/calendar');
const notifRouter = require('./routes/notifications');
const exportRouter = require('./routes/export');
const { runHealthChecks } = require('./services/notifications');
const { log, Actions } = require('./services/auditLog');

const ROOT_DIR = path.join(__dirname, '..');
const PORT = parseInt(process.env.PORT || '3002', 10);
const HOST = process.env.HOST || 'localhost';
const isDev = process.env.NODE_ENV !== 'production';

const app = express();

// ─── SECURITY HEADERS ─────────────────────────────────────────────────────────
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: [
                "'self'",
                "'unsafe-inline'",        // Required for inline handlers in current frontend
                "'unsafe-eval'",          // Required for Chart.js and dynamic code execution
                'https://cdn.jsdelivr.net', // Chart.js
                'https://fonts.googleapis.com'
            ],
            styleSrc: [
                "'self'",
                "'unsafe-inline'",
                'https://fonts.googleapis.com'
            ],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https://accounts.google.com'],
            frameSrc: ["'none'"],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: isDev ? null : []
        }
    },
    hsts: isDev ? false : { maxAge: 31536000, includeSubDomains: true },
    crossOriginEmbedderPolicy: false // Needed for Chart.js CDN
}));

// ─── CORS ─────────────────────────────────────────────────────────────────────
const corsOptions = {
    origin: isDev ? '*' : (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
    maxAge: 86400
};
app.use(cors(corsOptions));

// ─── BODY PARSING ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// ─── REQUEST LOGGING ──────────────────────────────────────────────────────────
app.use(requestLogger);
app.use(rateLimitInfo);

// ─── API ROUTES ───────────────────────────────────────────────────────────────
app.use('/api', apiLimiter, apiRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/notifications', notifRouter);
app.use('/api/export', exportRouter);

// ─── DATA DIRECTORY ───────────────────────────────────────────────────────────
app.use('/data', express.static(path.join(ROOT_DIR, 'data')));

// ─── STATIC FILE SERVING ──────────────────────────────────────────────────────
const MIME_TYPES = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.ics': 'text/calendar'
};

app.use((req, res, next) => {
    // Don't serve /api paths as static
    if (req.path.startsWith('/api/')) return next();

    let urlPath = req.url.split('?')[0];
    let filePath = urlPath === '/' ? '/index.html' : urlPath;
    filePath = path.join(ROOT_DIR, filePath);

    // Path traversal guard
    if (!filePath.startsWith(ROOT_DIR)) {
        return res.status(403).json({ error: 'Forbidden' });
    }

    fs.stat(filePath, (err, stats) => {
        if (err || !stats) {
            const ext = path.extname(urlPath);
            if (ext && ext !== '.html') {
                return res.status(404).send(`404 – Not found: ${urlPath}`);
            }
            // SPA fallback
            return res.sendFile(path.join(ROOT_DIR, 'index.html'));
        }

        if (stats.isDirectory()) {
            filePath = path.join(filePath, 'index.html');
        }

        const ext = path.extname(filePath);
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const cacheControl = ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=3600';

        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', cacheControl);
        res.sendFile(filePath, (fileErr) => {
            if (fileErr) next(fileErr);
        });
    });
});

// ─── ERROR HANDLING ───────────────────────────────────────────────────────────
app.use(errorLogger);
app.use(errorHandler);

// ─── SERVER STARTUP ───────────────────────────────────────────────────────────
const server = app.listen(PORT, HOST, () => {
    // Run initial health check to populate notifications
    setTimeout(() => {
        try {
            runHealthChecks();
            log({ action: Actions.SYSTEM, meta: { event: 'startup', version: '2.0.0' } });
        } catch (_) { /* non-fatal */ }
    }, 2000);

    logger.info(`FundFlow v2.0.0 started`, {
        url: `http://${HOST}:${PORT}`,
        environment: process.env.NODE_ENV || 'development',
        encryption: process.env.ENCRYPT_DB === 'true' ? 'AES-256-GCM' : 'none (set ENCRYPT_DB=true)'
    });
    console.log(`\n  🚀 FundFlow is running at http://${HOST}:${PORT}`);
    console.log(`  🔐 Auth: JWT (HS256, 24h expiry)`);
    console.log(`  📊 API: http://${HOST}:${PORT}/api/health\n`);
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        logger.error(`Port ${PORT} is already in use`);
        console.error(`❌ Port ${PORT} is already in use. Kill the process or change PORT env var.`);
    } else {
        logger.error(`Server error: ${err.message}`);
    }
    process.exit(1);
});

// ─── DEV FILE WATCHER (auto-restart on source changes) ────────────────────────
if (isDev) {
    try {
        const chokidar = require('chokidar');
        const watchPaths = [
            path.join(ROOT_DIR, 'src/**/*.js'),
            path.join(ROOT_DIR, '.env')
        ];

        const watcher = chokidar.watch(watchPaths, {
            ignored: /node_modules/,
            persistent: true,
            ignoreInitial: true
        });

        watcher.on('change', (changedPath) => {
            logger.info(`Source change detected — restarting: ${path.relative(ROOT_DIR, changedPath)}`);
            // Gracefully close server and exit (process manager will restart)
            server.close(() => process.exit(0));
        });
    } catch {
        // chokidar optional in dev — silently skip if not available
    }
}

// ─── GRACEFUL SHUTDOWN ────────────────────────────────────────────────────────
const gracefulShutdown = (signal) => {
    logger.info(`${signal} received — shutting down gracefully`);
    server.close(() => {
        logger.info('Server closed');
        process.exit(0);
    });
    setTimeout(() => {
        logger.error('Forced shutdown after 10s timeout');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

module.exports = app;
