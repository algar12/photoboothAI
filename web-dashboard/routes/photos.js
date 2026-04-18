/**
 * Photos Router - Semua endpoint yang berkaitan dengan foto
 * Dipisah dari server.js agar modular dan testable
 */

'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { photos, activity } = require('../db');
const {
  requireApiToken,
  webhookRateLimit,
  apiRateLimit,
  sanitizeQuery,
} = require('../middleware/security');

const router = express.Router();

// ── GET /api/photos — List foto (paginated, filterable) ───────────
router.get('/', apiRateLimit, sanitizeQuery, (req, res) => {
  const limit  = parseInt(req.query.limit)  || 50;
  const offset = parseInt(req.query.offset) || 0;
  const status = req.query.status || null;
  const event  = req.query.event  || null;

  const list  = photos.list({ limit, offset, status, event });
  const total = photos.count({ status, event });

  res.json({ photos: list, total, limit, offset });
});

// ── GET /api/photos/:id — Detail satu foto ────────────────────────
router.get('/:id', apiRateLimit, (req, res) => {
  const photo = photos.findById(req.params.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found' });
  res.json(photo);
});

// ── POST /api/photos/complete — Dipanggil oleh n8n saat selesai ──
router.post('/complete', requireApiToken, webhookRateLimit, (req, res) => {
  const {
    processingId, originalFileId, processedFileId,
    fileName, webViewLink, directUrl, event,
    completedAt, aiEngine,
  } = req.body;

  if (!processingId || !fileName) {
    return res.status(400).json({ error: 'processingId and fileName are required' });
  }

  const id  = uuidv4();
  const now = new Date().toISOString();

  photos.upsert({
    id, processingId, originalFileId, processedFileId,
    fileName, webViewLink,
    directUrl: directUrl || (processedFileId
      ? `https://drive.google.com/uc?export=view&id=${processedFileId}`
      : null),
    status:    'completed',
    eventName: event || 'photobooth',
    aiEngine:  aiEngine || 'replicate-gfpgan',
    createdAt: now,
    completedAt: completedAt || now,
  });

  const photo = photos.findById(id);

  activity.log('success', `✅ Foto selesai: ${fileName}`, id, { processingId });

  // Broadcast ke semua WebSocket client
  req.app.get('broadcast')('photo_complete', photo);

  res.status(201).json({ success: true, id, photo });
});

// ── POST /api/photos/error — Dipanggil oleh n8n saat error ───────
router.post('/error', requireApiToken, webhookRateLimit, (req, res) => {
  const { processingId, fileId, fileName, error, failedAt } = req.body;

  if (!fileName) return res.status(400).json({ error: 'fileName is required' });

  const id  = uuidv4();
  const now = new Date().toISOString();

  photos.upsert({
    id, processingId,
    originalFileId: fileId,
    fileName,
    status:       'failed',
    errorMessage: error || 'Unknown error',
    createdAt: now,
    completedAt: failedAt || now,
  });

  const photo = photos.findById(id);

  activity.log('error', `❌ Foto gagal: ${fileName} — ${error}`, id, { processingId });

  req.app.get('broadcast')('photo_error', photo);

  res.status(201).json({ success: true, id });
});

// ── DELETE /api/photos/:id — Hapus satu foto ─────────────────────
router.delete('/:id', requireApiToken, (req, res) => {
  const photo = photos.findById(req.params.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found' });

  photos.delete(req.params.id);
  activity.log('info', `🗑️ Foto dihapus: ${photo.file_name}`, null);
  req.app.get('broadcast')('photo_deleted', { id: req.params.id });

  res.json({ success: true });
});

module.exports = router;
