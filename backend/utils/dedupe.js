const crypto = require('crypto');

/**
 * Normalize a value for comparison: trim whitespace, lowercase strings.
 */
function normalizeValue(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
}

/**
 * Produce a stable hash of an entire record's data, regardless of key order.
 */
function hashRecord(data) {
  const sortedKeys = Object.keys(data).sort();
  const normalized = sortedKeys.map((k) => `${k}:${normalizeValue(data[k])}`).join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Try to auto-detect a sensible key field from a record (email, id, phone, etc.)
 * Falls back to null if nothing obvious is found.
 */
function detectKeyField(data) {
  const candidates = ['email', 'id', 'userid', 'user_id', 'phone', 'username'];
  const keys = Object.keys(data);
  for (const candidate of candidates) {
    const match = keys.find((k) => k.toLowerCase() === candidate);
    if (match) return match;
  }
  return null;
}

module.exports = { normalizeValue, hashRecord, detectKeyField };
