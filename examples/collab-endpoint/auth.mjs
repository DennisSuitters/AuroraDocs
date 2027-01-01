// Authentication and room-access helpers for the AuroraDocs collaboration relay example.
// Passwords are hashed with scrypt (Node built-ins); shared secrets are compared in constant
// time. Plain `password` entries exist for local tests and demos only; use `passwordHash` in a
// real deployment.
import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.@-]{0,63}$/;
const ROOM_PATTERN_LENGTH = 128;
const ROLES = new Set(['admin', 'editor', 'viewer']);

export function isLoopbackHost(host) {
  const value = String(host || '').toLowerCase();
  return value === 'localhost' || value === '::1' || value === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(value);
}

/** Constant-time string comparison that does not leak the length of either value. */
export function timingEqual(left, right) {
  const a = crypto.createHash('sha256').update(String(left == null ? '' : left), 'utf8').digest();
  const b = crypto.createHash('sha256').update(String(right == null ? '' : right), 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

/** Returns a stored `passwordHash` value: scrypt$N$r$p$saltHex$hashHex. */
export function hashPassword(password, salt) {
  const saltBytes = salt || crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(password), saltBytes, SCRYPT_KEYLEN, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM
  });
  return 'scrypt$' + SCRYPT_N + '$' + SCRYPT_R + '$' + SCRYPT_P + '$'
    + saltBytes.toString('hex') + '$' + derived.toString('hex');
}

/** Verifies a password against a user entry with `passwordHash` or a local-only `password`. */
export function verifyPassword(password, entry) {
  if (!entry || typeof password !== 'string') return false;
  if (typeof entry.passwordHash === 'string' && entry.passwordHash) {
    const parts = entry.passwordHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
    if (n < 1024 || n > 1048576 || r < 1 || r > 32 || p < 1 || p > 4) return false;
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    if (!salt.length || !expected.length) return false;
    try {
      const derived = crypto.scryptSync(password, salt, expected.length, {
        N: n, r, p, maxmem: SCRYPT_MAXMEM
      });
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    } catch (err) {
      return false;
    }
  }
  if (typeof entry.password === 'string') return timingEqual(password, entry.password);
  return false;
}

/** Validates room name syntax. Returns the room or null when invalid. */
export function validRoom(value) {
  const room = typeof value === 'string' ? value.trim() : '';
  if (!room || room.length > ROOM_PATTERN_LENGTH) return null;
  if (/[\u0000-\u001F\u007F]/.test(room)) return null;
  return room;
}

/**
 * Parses a users document: `{ "alice": { "passwordHash": "scrypt$...", "role": "editor",
 * "rooms": ["team-*"] } }`. A top-level `{ "users": { ... } }` wrapper is accepted too.
 * Returns a Map keyed by username. Throws on an invalid shape or weak configuration.
 */
export function parseUsers(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch (err) {
      throw new Error('users JSON is not valid: ' + err.message);
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data) && data.users && typeof data.users === 'object') {
    data = data.users;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('users must be an object mapping usernames to account entries');
  }
  const users = new Map();
  for (const [username, value] of Object.entries(data)) {
    if (!USERNAME_PATTERN.test(username)) throw new Error('invalid username: ' + username);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('account ' + username + ' must be an object');
    }
    const role = value.role === undefined ? 'editor' : value.role;
    if (!ROLES.has(role)) throw new Error('account ' + username + ' has an unknown role');
    const entry = {
      username,
      role,
      rooms: [],
      passwordHash: typeof value.passwordHash === 'string' ? value.passwordHash : undefined,
      password: typeof value.password === 'string' ? value.password : undefined,
      token: typeof value.token === 'string' && value.token ? value.token : undefined
    };
    if (!entry.passwordHash && !entry.password) {
      throw new Error('account ' + username + ' needs a passwordHash (or a local-only password)');
    }
    if (value.rooms !== undefined) {
      if (!Array.isArray(value.rooms) || value.rooms.some((r) => typeof r !== 'string' || !r.trim())) {
        throw new Error('account ' + username + ' rooms must be an array of room names or prefixes');
      }
      entry.rooms = value.rooms.map((r) => r.trim()).filter((r) => r.length <= ROOM_PATTERN_LENGTH);
    }
    users.set(username, entry);
  }
  if (!users.size) throw new Error('users must contain at least one account');
  return users;
}

/** Parses a comma-separated room pattern list, for example `docs,team-*`. */
export function parseRoomPatterns(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return null;
  return text.split(',').map((part) => part.trim()).filter(Boolean);
}

function roomPatternMatches(pattern, room) {
  if (pattern === '*') return true;
  if (pattern.endsWith('*')) return room.startsWith(pattern.slice(0, -1));
  return pattern === room;
}

/**
 * True when the principal may use the room. Admins may use every room. Other accounts use
 * only the patterns in `principal.rooms`: an exact name or a trailing `*` prefix.
 */
export function roomAllowed(principal, room) {
  if (!principal) return false;
  if (principal.role === 'admin') return true;
  const patterns = Array.isArray(principal.rooms) ? principal.rooms : [];
  return patterns.some((pattern) => roomPatternMatches(pattern, room));
}

/** The public account shape returned by /login and /session. */
export function publicUser(entry) {
  return { username: entry.username, role: entry.role, rooms: Array.isArray(entry.rooms) ? entry.rooms.slice() : [] };
}
