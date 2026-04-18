/**
 * Security Middleware
 * Memusatkan: API auth, rate limiting, request validation, security headers
 * Best practice: validasi di middleware layer, bukan di route
 */

'use strict';

const crypto = require('crypto');

// ── API Token Authentication ──────────────────────────────────────
/**
 * Middleware: verifikasi Bearer token untuk endpoint internal
 * Digunakan oleh: n8n, camera agent, admin panel
 */
function requireApiToken(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header diperlukan: Bearer <token>',
    });
  }

  const validToken = process.env.DASHBOARD_API_TOKEN || '';
  if (!validToken) {
    return res.status(500).json({ error: 'Server misconfiguration: DASHBOARD_API_TOKEN not set' });
  }

  // timingSafeEqual: mencegah timing attack
  try {
    const a = Buffer.from(token.padEnd(64));
    const b = Buffer.from(validToken.padEnd(64));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Forbidden', message: 'Invalid API token' });
    }
  } catch {
    return res.status(403).json({ error: 'Forbidden' });
  }

  next();
}

// ── Admin Token Authentication ────────────────────────────────────
function requireAdminToken(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  const adminToken = process.env.ADMIN_TOKEN || '';
  if (!adminToken || !token) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const a = Buffer.from(token.padEnd(64));
    const b = Buffer.from(adminToken.padEnd(64));
    if (!crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  } catch {
    return res.status(403).json({ error: 'Forbidden' });
  }

  next();
}

// ── Webhook Signature Verification ───────────────────────────────
/**
 * Verifikasi HMAC-SHA256 signature dari camera agent
 * Header: X-Photobooth-Signature: sha256=<hex>
 */
function verifyWebhookSignature(req, res, next) {
  const secret = process.env.N8N_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || '';
  if (!secret) return next(); // Skip jika tidak dikonfigurasi

  const signature = req.headers['x-photobooth-signature'] || '';
  const timestamp = req.headers['x-photobooth-timestamp'] || '';

  // Tolak request lebih dari 5 menit yang lalu (replay attack prevention)
  const now = Date.now();
  const ts = parseInt(timestamp);
  if (ts && Math.abs(now - ts) > 5 * 60 * 1000) {
    return res.status(401).json({ error: 'Request expired (replay attack prevention)' });
  }

  // Verifikasi signature
  const body = JSON.stringify(req.body);
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

  try {
    const a = Buffer.from(signature.padEnd(80));
    const b = Buffer.from(expected.padEnd(80));
    if (!crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid signature' });
    }
  } catch {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  next();
}

// ── In-Memory Rate Limiter ────────────────────────────────────────
/**
 * Simple sliding window rate limiter (gunakan Redis di production scale)
 * Lebih ringan dari express-rate-limit untuk use case ini
 */
class RateLimiter {
  constructor({ windowMs = 60000, max = 60, keyPrefix = 'rl' }) {
    this.windowMs = windowMs;
    this.max = max;
    this.keyPrefix = keyPrefix;
    this.store = new Map();

    // Cleanup setiap 5 menit
    setInterval(() => {
      const cutoff = Date.now() - this.windowMs;
      for (const [key, data] of this.store) {
        if (data.resetAt < cutoff) this.store.delete(key);
      }
    }, 5 * 60 * 1000);
  }

  middleware() {
    return (req, res, next) => {
      const key = `${this.keyPrefix}:${req.ip}`;
      const now = Date.now();

      let data = this.store.get(key);
      if (!data || data.resetAt <= now) {
        data = { count: 0, resetAt: now + this.windowMs };
        this.store.set(key, data);
      }

      data.count++;

      res.setHeader('X-RateLimit-Limit', this.max);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, this.max - data.count));
      res.setHeader('X-RateLimit-Reset', Math.ceil(data.resetAt / 1000));

      if (data.count > this.max) {
        return res.status(429).json({
          error: 'Too Many Requests',
          retryAfter: Math.ceil((data.resetAt - now) / 1000),
        });
      }

      next();
    };
  }
}

// ── Input Sanitization ────────────────────────────────────────────
function sanitizeQuery(req, res, next) {
  // Limit, offset, dan query param harus number/alphanum
  const { limit, offset, status, event } = req.query;
  if (limit  && !/^\d+$/.test(limit))  return res.status(400).json({ error: 'Invalid limit' });
  if (offset && !/^\d+$/.test(offset)) return res.status(400).json({ error: 'Invalid offset' });
  if (status && !/^[a-z]+$/.test(status)) return res.status(400).json({ error: 'Invalid status' });
  if (event  && !/^[\w-]+$/.test(event))  return res.status(400).json({ error: 'Invalid event' });
  next();
}

// ── Pre-configured instances ──────────────────────────────────────
const apiRateLimit     = new RateLimiter({ windowMs: 60000, max: 120, keyPrefix: 'api' });
const webhookRateLimit = new RateLimiter({ windowMs: 60000, max: 60,  keyPrefix: 'webhook' });
const strictRateLimit  = new RateLimiter({ windowMs: 60000, max: 10,  keyPrefix: 'strict' });

module.exports = {
  requireApiToken,
  requireAdminToken,
  verifyWebhookSignature,
  apiRateLimit:     apiRateLimit.middleware(),
  webhookRateLimit: webhookRateLimit.middleware(),
  strictRateLimit:  strictRateLimit.middleware(),
  sanitizeQuery,
};
