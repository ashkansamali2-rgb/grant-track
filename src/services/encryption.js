/**
 * AES-256-GCM Encryption Service
 * Provides authenticated encryption for sensitive data at rest.
 * Key derivation uses PBKDF2 with a randomly generated salt.
 */

const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16;  // 128 bits
const SALT_LENGTH = 32;
const TAG_LENGTH = 16;
const PBKDF2_ITERATIONS = 100000;
const PBKDF2_DIGEST = 'sha512';

/**
 * Derive a 256-bit key from a passphrase and salt using PBKDF2.
 * @param {string} passphrase
 * @param {Buffer} salt
 * @returns {Buffer}
 */
const deriveKey = (passphrase, salt) => {
    return crypto.pbkdf2Sync(passphrase, salt, PBKDF2_ITERATIONS, KEY_LENGTH, PBKDF2_DIGEST);
};

/**
 * Get or generate the master encryption key.
 * In production, ENCRYPTION_KEY env var should be a 64-char hex string.
 * @returns {string}
 */
const getMasterPassphrase = () => {
    if (process.env.ENCRYPTION_KEY) {
        return process.env.ENCRYPTION_KEY;
    }
    // Development fallback — deterministic for local use
    return 'fundflow-dev-key-2026-do-not-use-in-production-replace-with-env-var';
};

/**
 * Encrypt a UTF-8 string using AES-256-GCM.
 * Returns a base64-encoded payload: salt || iv || tag || ciphertext
 * @param {string} plaintext
 * @returns {string} base64-encoded encrypted payload
 */
const encrypt = (plaintext) => {
    try {
        const salt = crypto.randomBytes(SALT_LENGTH);
        const iv = crypto.randomBytes(IV_LENGTH);
        const key = deriveKey(getMasterPassphrase(), salt);
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });

        const encrypted = Buffer.concat([
            cipher.update(plaintext, 'utf8'),
            cipher.final()
        ]);
        const tag = cipher.getAuthTag();

        // Compose: salt(32) + iv(16) + tag(16) + ciphertext
        const payload = Buffer.concat([salt, iv, tag, encrypted]);
        return payload.toString('base64');
    } catch (err) {
        throw new Error(`Encryption failed: ${err.message}`);
    }
};

/**
 * Decrypt a base64-encoded AES-256-GCM payload.
 * @param {string} encryptedPayload base64 string
 * @returns {string} original plaintext
 */
const decrypt = (encryptedPayload) => {
    try {
        const payload = Buffer.from(encryptedPayload, 'base64');
        const salt = payload.subarray(0, SALT_LENGTH);
        const iv = payload.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
        const tag = payload.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + TAG_LENGTH);
        const ciphertext = payload.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH);

        const key = deriveKey(getMasterPassphrase(), salt);
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
        decipher.setAuthTag(tag);

        const decrypted = Buffer.concat([
            decipher.update(ciphertext),
            decipher.final()
        ]);
        return decrypted.toString('utf8');
    } catch (err) {
        throw new Error(`Decryption failed: ${err.message}`);
    }
};

/**
 * Hash a password using bcrypt-compatible PBKDF2.
 * Returns a storable hash string.
 * @param {string} password
 * @returns {string}
 */
const hashPassword = (password) => {
    const salt = crypto.randomBytes(SALT_LENGTH);
    const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, PBKDF2_DIGEST);
    return `pbkdf2:${PBKDF2_ITERATIONS}:${salt.toString('hex')}:${hash.toString('hex')}`;
};

/**
 * Verify a password against a stored hash.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
const verifyPassword = (password, storedHash) => {
    try {
        if (!storedHash || !storedHash.startsWith('pbkdf2:')) {
            // Legacy plain passwords (development seed data) — migrate on next save
            return password === storedHash;
        }
        const parts = storedHash.split(':');
        if (parts.length !== 4) return false;
        const iterations = parseInt(parts[1], 10);
        const salt = Buffer.from(parts[2], 'hex');
        const storedKey = Buffer.from(parts[3], 'hex');
        const derivedKey = crypto.pbkdf2Sync(password, salt, iterations, 64, PBKDF2_DIGEST);
        return crypto.timingSafeEqual(derivedKey, storedKey);
    } catch {
        return false;
    }
};

/**
 * Generate a cryptographically secure random token.
 * @param {number} byteLength
 * @returns {string} hex token
 */
const generateToken = (byteLength = 32) => {
    return crypto.randomBytes(byteLength).toString('hex');
};

/**
 * Encrypt only specified sensitive fields in an object (deep).
 * @param {object} obj
 * @param {string[]} sensitiveFields — field names to encrypt
 * @returns {object} new object with encrypted fields
 */
const encryptSensitiveFields = (obj, sensitiveFields = ['password', 'token', 'secret', 'api_key']) => {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(item => encryptSensitiveFields(item, sensitiveFields));

    const result = { ...obj };
    for (const [key, value] of Object.entries(result)) {
        if (sensitiveFields.includes(key) && typeof value === 'string' && value && !value.startsWith('ENC:')) {
            result[key] = 'ENC:' + encrypt(value);
        } else if (value && typeof value === 'object') {
            result[key] = encryptSensitiveFields(value, sensitiveFields);
        }
    }
    return result;
};

/**
 * Encrypt a full database payload.
 * @param {string} jsonString
 * @returns {string} base64-encoded encrypted blob
 */
const encryptDatabase = (jsonString) => {
    return encrypt(jsonString);
};

/**
 * Decrypt a full database payload.
 * @param {string} encryptedBlob
 * @returns {string} JSON string
 */
const decryptDatabase = (encryptedBlob) => {
    return decrypt(encryptedBlob);
};

module.exports = {
    encrypt,
    decrypt,
    hashPassword,
    verifyPassword,
    generateToken,
    encryptSensitiveFields,
    encryptDatabase,
    decryptDatabase,
    getMasterPassphrase
};
