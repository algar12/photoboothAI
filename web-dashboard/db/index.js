/**
 * Database Abstraction Layer
 * Memusatkan semua operasi SQLite dalam satu modul
 * → mudah diganti ke PostgreSQL saat scaling
 */

'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'photobooth.db');

// Pastikan direktori ada
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const db = new Database(DB_PATH, {
  // WAL mode: lebih cepat untuk concurrent reads + single write
  verbose: process.env.LOG_LEVEL === 'debug' ? console.log : null,
});

// ── Konfigurasi SQLite ────────────────────────────────────────────
db.pragma('journal_mode = WAL');       // Write-Ahead Logging: performa lebih baik
db.pragma('foreign_keys = ON');        // Enforce referential integrity
db.pragma('synchronous = NORMAL');     // Balanced antara safety dan speed
db.pragma('cache_size = -64000');      // 64MB cache di RAM
db.pragma('temp_store = MEMORY');      // Temp table di RAM

// ── Schema Migration ──────────────────────────────────────────────
function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_versions (
      version   INTEGER PRIMARY KEY,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS photos (
      id                TEXT PRIMARY KEY,
      processing_id     TEXT UNIQUE,
      original_file_id  TEXT,
      processed_file_id TEXT,
      file_name         TEXT NOT NULL,
      web_view_link     TEXT,
      direct_url        TEXT,
      status            TEXT NOT NULL DEFAULT 'pending'
                        CHECK(status IN ('pending','processing','completed','failed')),
      event_name        TEXT NOT NULL DEFAULT 'photobooth',
      error_message     TEXT,
      ai_engine         TEXT DEFAULT 'replicate-gfpgan',
      created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at      DATETIME,
      duration_ms       REAL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      level       TEXT NOT NULL DEFAULT 'info'
                  CHECK(level IN ('info','warn','error','success')),
      message     TEXT NOT NULL,
      photo_id    TEXT REFERENCES photos(id) ON DELETE SET NULL,
      metadata    TEXT,               -- JSON blob
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_photos_status     ON photos(status);
    CREATE INDEX IF NOT EXISTS idx_photos_created    ON photos(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_photos_event      ON photos(event_name);
    CREATE INDEX IF NOT EXISTS idx_activity_created  ON activity_log(created_at DESC);
  `);
}

migrate();

// ── Photo Queries ─────────────────────────────────────────────────
const photos = {
  /**
   * Insert atau replace foto baru
   */
  upsert(data) {
    return db.prepare(`
      INSERT OR REPLACE INTO photos
        (id, processing_id, original_file_id, processed_file_id, file_name,
         web_view_link, direct_url, status, event_name, error_message,
         ai_engine, created_at, completed_at, duration_ms)
      VALUES
        (@id, @processingId, @originalFileId, @processedFileId, @fileName,
         @webViewLink, @directUrl, @status, @eventName, @errorMessage,
         @aiEngine, @createdAt, @completedAt, @durationMs)
    `).run({
      id:              data.id,
      processingId:    data.processingId || null,
      originalFileId:  data.originalFileId || null,
      processedFileId: data.processedFileId || null,
      fileName:        data.fileName,
      webViewLink:     data.webViewLink || null,
      directUrl:       data.directUrl || null,
      status:          data.status || 'pending',
      eventName:       data.eventName || data.event || 'photobooth',
      errorMessage:    data.errorMessage || data.error || null,
      aiEngine:        data.aiEngine || 'replicate-gfpgan',
      createdAt:       data.createdAt || new Date().toISOString(),
      completedAt:     data.completedAt || null,
      durationMs:      data.durationMs || null,
    });
  },

  findById(id) {
    return db.prepare(
      'SELECT * FROM photos WHERE id = ? OR processing_id = ?'
    ).get(id, id);
  },

  list({ limit = 50, offset = 0, status = null, event = null } = {}) {
    let q = 'SELECT * FROM photos WHERE 1=1';
    const params = [];
    if (status) { q += ' AND status = ?'; params.push(status); }
    if (event)  { q += ' AND event_name = ?'; params.push(event); }
    q += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(Math.min(limit, 200), offset);
    return db.prepare(q).all(...params);
  },

  count(where = {}) {
    let q = 'SELECT COUNT(*) as c FROM photos WHERE 1=1';
    const params = [];
    if (where.status) { q += ' AND status = ?'; params.push(where.status); }
    if (where.event)  { q += ' AND event_name = ?'; params.push(where.event); }
    return db.prepare(q).get(...params).c;
  },

  delete(id) {
    return db.prepare('DELETE FROM photos WHERE id = ?').run(id);
  },

  stats() {
    const total     = photos.count();
    const completed = photos.count({ status: 'completed' });
    const failed    = photos.count({ status: 'failed' });
    const processing = photos.count({ status: 'processing' });

    const avgRow = db.prepare(`
      SELECT AVG(duration_ms) as avg
      FROM photos
      WHERE status = 'completed' AND duration_ms IS NOT NULL
    `).get();

    const lastHour = db.prepare(`
      SELECT COUNT(*) as c FROM photos
      WHERE created_at > datetime('now', '-1 hour') AND status = 'completed'
    `).get().c;

    return {
      total, completed, failed, processing,
      pending: total - completed - failed - processing,
      successRate: total > 0 ? Math.round((completed / total) * 10000) / 100 : 100,
      avgProcessingMs: avgRow.avg ? Math.round(avgRow.avg) : 0,
      photosLastHour: lastHour,
    };
  },

  purgeOlderThan(days = 30) {
    return db.prepare(`
      DELETE FROM photos
      WHERE created_at < datetime('now', '-' || ? || ' days')
      AND status IN ('completed', 'failed')
    `).run(days);
  },
};

// ── Activity Log Queries ──────────────────────────────────────────
const activity = {
  log(level, message, photoId = null, metadata = null) {
    db.prepare(`
      INSERT INTO activity_log (level, message, photo_id, metadata)
      VALUES (?, ?, ?, ?)
    `).run(level, message, photoId, metadata ? JSON.stringify(metadata) : null);
  },

  recent(limit = 100) {
    return db.prepare(
      'SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?'
    ).all(limit);
  },

  purgeOlderThan(days = 7) {
    return db.prepare(
      "DELETE FROM activity_log WHERE created_at < datetime('now', '-' || ? || ' days')"
    ).run(days);
  },
};

// ── Maintenance ───────────────────────────────────────────────────
function runMaintenance() {
  const now = new Date().toISOString();
  photos.purgeOlderThan(parseInt(process.env.DATA_RETENTION_DAYS) || 30);
  activity.purgeOlderThan(7);
  db.exec('VACUUM;');  // Defrag SQLite file
}

// Jalankan maintenance sekali sehari
setInterval(runMaintenance, 24 * 60 * 60 * 1000);

module.exports = { db, photos, activity, runMaintenance };
