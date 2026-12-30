import crypto from 'node:crypto';
import { config } from '../config.js';
import { db, logAudit } from '../db.js';

const COOKIE_NAME = 'ops_session';
const loginAttempts = new Map(); // ip -> { count, resetAt }

export function signSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', config.sessionSecret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySession(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', config.sessionSecret).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(res, user) {
  const ttlMs = config.sessionTtlHours * 3600 * 1000;
  const token = signSession({
    id: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + ttlMs,
  });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: ttlMs,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (entry && now < entry.resetAt && entry.count >= 10) {
    logAudit('anonymous', 'LOGIN_RATE_LIMITED', ip, null, ip);
    return res.status(429).json({ error: 'Too many login attempts. Try again in 15 minutes.' });
  }
  if (!entry || now >= entry.resetAt) {
    loginAttempts.set(ip, { count: 0, resetAt: now + 15 * 60 * 1000 });
  }
  res.locals.recordFailedLogin = () => {
    const cur = loginAttempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    cur.count += 1;
    loginAttempts.set(ip, cur);
  };
  res.locals.clearFailedLogin = () => loginAttempts.delete(ip);
  return next();
}

export function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  const session = verifySession(token);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(session.id);
  if (!user) {
    return res.status(401).json({ error: 'Session invalid' });
  }
  req.user = user;
  return next();
}

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (req.user.role !== role) {
      return res.status(403).json({ error: `Requires ${role} role` });
    }
    return next();
  };
}
