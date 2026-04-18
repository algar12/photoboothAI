/**
 * Admin Router - Operasi sensitif (reset, purge, maintenance)
 * Hanya bisa diakses dengan ADMIN_TOKEN
 */

'use strict';

const express = require('express');
const { photos, activity, runMaintenance } = require('../db');
const { requireAdminToken, strictRateLimit } = require('../middleware/security');

const router = express.Router();

// Semua route admin memerlukan admin token + strict rate limit
router.use(strictRateLimit, requireAdminToken);

// ── POST /api/admin/reset — Hapus semua data ──────────────────────
router.post('/reset', (req, res) => {
  const { db } = require('../db');
  db.exec('DELETE FROM photos; DELETE FROM activity_log;');
  activity.log('warn', '⚠️ Database di-reset oleh admin');
  req.app.get('broadcast')('reset', { timestamp: new Date().toISOString() });
  res.json({ success: true, message: 'All data cleared' });
});

// ── POST /api/admin/maintenance — Jalankan maintenance manual ─────
router.post('/maintenance', (req, res) => {
  runMaintenance();
  activity.log('info', '🔧 Manual maintenance dijalankan');
  res.json({ success: true, message: 'Maintenance complete' });
});

// ── GET /api/admin/activity — Activity log ────────────────────────
router.get('/activity', (req, res) => {
  const limit = parseInt(req.query.limit) || 100;
  res.json(activity.recent(Math.min(limit, 500)));
});

// ── GET /api/admin/db-info — Info database ────────────────────────
router.get('/db-info', (req, res) => {
  const { db } = require('../db');
  const info = {
    pageCount:  db.pragma('page_count', { simple: true }),
    pageSize:   db.pragma('page_size',  { simple: true }),
    journalMode: db.pragma('journal_mode', { simple: true }),
    walCheckpointed: db.pragma('wal_checkpoint(PASSIVE)', { simple: true }),
  };
  info.sizeBytes = info.pageCount * info.pageSize;
  info.sizeMB = (info.sizeBytes / 1024 / 1024).toFixed(2);
  res.json(info);
});

module.exports = router;
