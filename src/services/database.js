/**
 * Database Service
 * Persists all application state to a JSON file.
 * Supports optional AES-256 encryption at rest.
 * Implements write-back caching with debounced disk flushes.
 */

const fs = require('fs');
const path = require('path');
const { encrypt, decrypt, hashPassword } = require('./encryption');
const { logger } = require('../middleware/logger');

const DATA_DIR = path.join(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const DB_ENCRYPTED_PATH = path.join(DATA_DIR, 'db.enc');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

// In-memory cache
let _cache = null;
let _dirty = false;
let _flushTimer = null;

const USE_ENCRYPTION = process.env.ENCRYPT_DB === 'true';
const FLUSH_DELAY_MS = 500; // debounce disk writes

/**
 * Ensure required directories exist.
 */
const ensureDirs = () => {
    [DATA_DIR, BACKUP_DIR].forEach(dir => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });
};

/**
 * Default empty database structure.
 * @returns {object}
 */
const defaultDb = () => ({
    org: {
        name: 'My Organisation',
        currency_symbol: '€',
        channels: [],
        calendar_integrations: {},
        user_prefs: {}
    },
    staff: [],
    projects: []
});

/**
 * Load and parse the database from disk.
 * Handles both plain JSON and encrypted blobs.
 * Falls back to an empty default if no file exists.
 * @returns {object}
 */
const loadFromDisk = () => {
    ensureDirs();
    try {
        // Try encrypted file first
        if (USE_ENCRYPTION && fs.existsSync(DB_ENCRYPTED_PATH)) {
            const blob = fs.readFileSync(DB_ENCRYPTED_PATH, 'utf8');
            const json = decrypt(blob);
            logger.info('Database loaded from encrypted store');
            return JSON.parse(json);
        }
        // Fall back to plain JSON
        if (fs.existsSync(DB_PATH)) {
            const raw = fs.readFileSync(DB_PATH, 'utf8');
            const parsed = JSON.parse(raw);
            logger.info('Database loaded from plain JSON');
            return parsed;
        }
        logger.info('No database found — initialising empty store');
        return defaultDb();
    } catch (err) {
        logger.error(`Failed to load database: ${err.message}`, { stack: err.stack });
        return defaultDb();
    }
};

/**
 * Write the database to disk synchronously.
 * Creates a rolling backup before overwriting.
 * @param {object} data
 */
const flushToDisk = (data) => {
    ensureDirs();
    try {
        // Rolling backup (keep last 5)
        if (fs.existsSync(DB_PATH)) {
            const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const backupPath = path.join(BACKUP_DIR, `db-${ts}.json`);
            fs.copyFileSync(DB_PATH, backupPath);
            // Prune old backups — keep max 5
            const backups = fs.readdirSync(BACKUP_DIR)
                .filter(f => f.endsWith('.json'))
                .sort();
            while (backups.length > 5) {
                fs.unlinkSync(path.join(BACKUP_DIR, backups.shift()));
            }
        }

        const json = JSON.stringify(data, null, 2);

        if (USE_ENCRYPTION) {
            const blob = encrypt(json);
            fs.writeFileSync(DB_ENCRYPTED_PATH, blob, 'utf8');
            logger.debug('Database flushed (encrypted)');
        } else {
            fs.writeFileSync(DB_PATH, json, 'utf8');
            logger.debug('Database flushed (plain)');
        }
        _dirty = false;
    } catch (err) {
        logger.error(`Database flush failed: ${err.message}`, { stack: err.stack });
        throw err;
    }
};

/**
 * Schedule a debounced write to disk.
 */
const scheduleSave = () => {
    _dirty = true;
    if (_flushTimer) clearTimeout(_flushTimer);
    _flushTimer = setTimeout(() => {
        if (_dirty && _cache) {
            flushToDisk(_cache);
        }
    }, FLUSH_DELAY_MS);
};

/**
 * Get the full database (from cache or disk).
 * @returns {object}
 */
const getDb = () => {
    if (!_cache) {
        _cache = loadFromDisk();
    }
    return _cache;
};

/**
 * Replace the full database and schedule a save.
 * @param {object} data
 */
const setDb = (data) => {
    _cache = data;
    scheduleSave();
};

/**
 * Save immediately (bypass debounce).
 * @param {object} [data] — optional replacement data
 */
const saveNow = (data) => {
    if (data) _cache = data;
    if (_flushTimer) clearTimeout(_flushTimer);
    if (_cache) flushToDisk(_cache);
};

/**
 * Authenticate a user against the database.
 * Supports the legacy org-password + per-user-password scheme from the
 * existing frontend app, as well as the new PBKDF2-hashed staff.password field.
 *
 * Auth priority:
 *  1. staff.password (PBKDF2 hash) — new accounts created via /api/auth/signup
 *  2. db.org.user_passwords[email] — per-user plain/hashed password
 *  3. db.org.password — shared org password (fallback)
 *
 * @param {string} email
 * @param {string} password
 * @returns {object|null} staff record without password fields, or null
 */
const authenticateUser = (email, password) => {
    const db = getDb();
    const lowerEmail = email?.toLowerCase?.() || '';
    const user = (db.staff || []).find(s => s.email?.toLowerCase() === lowerEmail);
    if (!user) return null;

    const { verifyPassword } = require('./encryption');
    let authenticated = false;

    // Priority 1: PBKDF2 hash on staff record (new signup flow)
    if (user.password && user.password.startsWith('pbkdf2:')) {
        authenticated = verifyPassword(password, user.password);
    }

    // Priority 2: per-user password in db.org.user_passwords
    if (!authenticated) {
        const perUserPwd = db.org?.user_passwords?.[lowerEmail]
            || db.org?.user_passwords?.[user.email];
        if (perUserPwd) {
            authenticated = perUserPwd.startsWith('pbkdf2:')
                ? verifyPassword(password, perUserPwd)
                : (password === perUserPwd);
        }
    }

    // Priority 3: shared org password fallback
    if (!authenticated) {
        const orgPwd = db.org?.password || 'grant2024';
        authenticated = (password === orgPwd);
    }

    if (!authenticated) return null;

    // Return user without password fields
    const { password: _pw, ...safeUser } = user;
    return safeUser;
};

/**
 * Create a new user in the database.
 * @param {object} userData — { name, email, password, role, org, title }
 * @returns {{ success: boolean, user?: object, error?: string }}
 */
const createUser = (userData) => {
    const db = getDb();
    const existing = (db.staff || []).find(s => s.email?.toLowerCase() === userData.email?.toLowerCase());
    if (existing) {
        return { success: false, error: 'Email already registered' };
    }

    const initials = userData.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    const colors = ['#1A3A52', '#2D5A7B', '#2D5A3D', '#9B6B2E', '#8B3A3A', '#4A2D7B'];
    const color = colors[db.staff.length % colors.length];

    const newUser = {
        id: 'usr_' + Date.now(),
        name: userData.name,
        email: userData.email,
        password: hashPassword(userData.password),
        role: userData.role || 'worker',
        title: userData.title || '',
        org: userData.org || db.org?.name || 'My Organisation',
        initials,
        color,
        createdAt: new Date().toISOString(),
        lastLogin: null
    };

    if (!db.staff) db.staff = [];
    db.staff.push(newUser);
    setDb(db);

    // If this is the first user, set as org admin
    if (db.staff.length === 1) {
        db.org.name = userData.org || db.org.name;
        setDb(db);
    }

    const { password: _pw, ...safeUser } = newUser;
    return { success: true, user: safeUser };
};

/**
 * Update a user's last login timestamp.
 * @param {string} userId
 */
const updateLastLogin = (userId) => {
    const db = getDb();
    const user = (db.staff || []).find(s => s.id === userId);
    if (user) {
        user.lastLogin = new Date().toISOString();
        setDb(db);
    }
};

/**
 * Force flush on process exit.
 */
process.on('beforeExit', () => {
    if (_dirty && _cache) {
        try { flushToDisk(_cache); } catch (_) { /* ignore */ }
    }
});

process.on('SIGTERM', () => {
    if (_dirty && _cache) {
        try { flushToDisk(_cache); } catch (_) { /* ignore */ }
    }
});

module.exports = {
    getDb,
    setDb,
    saveNow,
    authenticateUser,
    createUser,
    updateLastLogin,
    defaultDb
};
