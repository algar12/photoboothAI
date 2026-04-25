/**
 * AI Photobooth - Camera Agent
 * Main entry point: watches a directory for new photos,
 * uploads ke Google Drive, lalu trigger n8n webhook.
 *
 * Architecture (simplified):
 *   Camera → Watch Dir → Queue → Resize/Optimize → Google Drive (INPUT)
 *              → n8n Webhook → [n8n handle AI via Replicate API] → Drive (PROCESSED)
 *
 * NOTE: AI processing sepenuhnya dilakukan oleh n8n via Replicate API.
 *       Camera Agent hanya bertanggung jawab: deteksi, optimasi, upload, trigger.
 */

'use strict';

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const http = require('http');

const { setupLogger } = require('./lib/logger');
const { PhotoQueue } = require('./lib/queue');
const { DriveUploader} = require('./lib/drive');
const { ImageProcessor } = require('./lib/imageProcessor');
const { FileWatcher } = require('./lib/watcher');
const { WebhookNotifier } = require('./lib/webhook');
const { FileNamer } = require('./lib/fileNamer');
const { MetricsTracker } = require('./lib/metrics');

// ─── Globals ─────────────────────────────────────────────────────────────────
const logger = setupLogger();
const metrics = new MetricsTracker();

// ─── Ensure directories ───────────────────────────────────────────────────────
const watchDir = process.env.WATCH_DIR || path.join(process.cwd(), 'captures');
const logDir = process.env.LOG_DIR || path.join(process.cwd(), 'logs');
const tempDir = path.join(process.cwd(), '.tmp');
[watchDir, logDir, tempDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    logger.info(`Created directory: ${dir}`);
  }
});

// ─── Drive Uploader Removed ───────────────────────────────────────────────────
// DriveUploader disabled because we use n8n for uploading to bypass Service Account quota issues.

const imageProcessor = new ImageProcessor({
  tempDir,
  autoResize: process.env.AUTO_RESIZE === 'true',
  resizeWidth: parseInt(process.env.RESIZE_WIDTH) || 2048,
  resizeHeight: parseInt(process.env.RESIZE_HEIGHT) || 2048,
  resizeFit: process.env.RESIZE_FIT || 'inside',
  jpegQuality: parseInt(process.env.JPEG_QUALITY) || 90,
  addWatermark: process.env.ADD_WATERMARK === 'true',
  watermarkText: process.env.WATERMARK_TEXT || 'AI Photobooth',
});

const fileNamer = new FileNamer({
  pattern: process.env.FILE_NAMING_PATTERN || '{event}_{date}_{time}_{uuid}',
  defaultEvent: process.env.DEFAULT_EVENT_NAME || 'photobooth',
});

const webhookNotifier = new WebhookNotifier({
  url: process.env.N8N_WEBHOOK_URL,
  secret: process.env.N8N_WEBHOOK_SECRET,
});

// ─── Queue Setup ──────────────────────────────────────────────────────────────
const queue = new PhotoQueue({
  concurrency: parseInt(process.env.QUEUE_CONCURRENCY) || 2,
  retryAttempts: parseInt(process.env.QUEUE_RETRY_ATTEMPTS) || 3,
  retryDelay: parseInt(process.env.QUEUE_RETRY_DELAY) || 5000,
  logger,
  metrics,
  processor: processPhoto,
});

// ─── Core Processing Logic ────────────────────────────────────────────────────
async function processPhoto(filePath) {
  const originalName = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase().replace('.', '');

  logger.info(`🎬 Processing photo: ${originalName}`);
  metrics.increment('photos_received');

  // Step 1: Generate standardized filename
  const newName = fileNamer.generate(ext);
  const tempPath = path.join(tempDir, newName);

  try {
    // Step 2: Process image (resize, watermark, optimize)
    const processedPath = await imageProcessor.process(filePath, tempPath);
    logger.info(`✅ Image processed → ${path.basename(processedPath)}`);

    // Step 3 & 4: Upload directly to n8n webhook
    // n8n akan meng-upload ke Google Drive dan meruskan ke Replicate API.
    const payload = {
      event: 'photo_ready',
      fileName: newName,
      originalName,
      uploadedAt: new Date().toISOString(),
      config: {
        inputFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID,
        processedFolderId: process.env.GOOGLE_DRIVE_PROCESSED_FOLDER_ID,
        geminiApiKey: process.env.GEMINI_API_KEY,
        geminiModel: process.env.GEMINI_MODEL,
        dashboardUrl: process.env.DASHBOARD_API_URL,
        dashboardApiToken: process.env.DASHBOARD_API_TOKEN
      },
      metadata: {
        size: fs.statSync(processedPath).size,
        extension: ext,
        eventName: process.env.DEFAULT_EVENT_NAME || 'photobooth',
      },
    };

    logger.info(`☁️  Uploading directly to n8n webhook...`);
    await webhookNotifier.notifyWithFile(payload, processedPath);
    logger.info(`📡 n8n webhook triggered for: ${newName}`);

    // Step 5: Cleanup temp file
    fs.unlinkSync(processedPath);

    // Step 6: Move original to archive or delete
    const archiveMode = process.env.ARCHIVE_ORIGINALS === 'true';
    if (archiveMode) {
      const archiveDir = path.join(watchDir, 'archive');
      if (!fs.existsSync(archiveDir)) fs.mkdirSync(archiveDir, { recursive: true });
      fs.renameSync(filePath, path.join(archiveDir, originalName));
    } else {
      fs.unlinkSync(filePath);
    }

    metrics.increment('photos_processed');
    metrics.recordProcessingTime(Date.now());

    logger.info(`🎉 Complete: ${originalName} → ${newName} [Sent to n8n]`);
    return { success: true, newName };

  } catch (err) {
    metrics.increment('photos_failed');
    // Cleanup temp if it exists
    if (fs.existsSync(tempPath)) {
      try { fs.unlinkSync(tempPath); } catch (_) {}
    }
    throw err;
  }
}

// ─── File Watcher ─────────────────────────────────────────────────────────────
const supportedExtensions = (process.env.SUPPORTED_EXTENSIONS || 'jpg,jpeg,png')
  .split(',').map(e => e.trim().toLowerCase());

const watcher = new FileWatcher({
  watchDir,
  extensions: supportedExtensions,
  logger,
  onNewFile: (filePath) => {
    logger.info(`📸 New file detected: ${path.basename(filePath)}`);
    queue.add(filePath);
  },
});

// ─── Health Check HTTP Server ─────────────────────────────────────────────────
const HEALTH_PORT = parseInt(process.env.HEALTH_CHECK_PORT) || 3001;
const healthServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    const health = {
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      queue: queue.getStats(),
      metrics: metrics.getAll(),
      watching: watchDir,
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(health, null, 2));
  } else if (req.url === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(metrics.getAll(), null, 2));
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

// ─── Startup ──────────────────────────────────────────────────────────────────
async function start() {
  logger.info('');
  logger.info('════════════════════════════════════════════');
  logger.info('   🤖  AI Photobooth Camera Agent v1.0.0   ');
  logger.info('════════════════════════════════════════════');

  // Validation Drive removed since n8n handles the Drive integration.
  logger.info('✅ Camera agent operating in n8n-direct mode');

  // Start file watcher
  await watcher.start();
  logger.info(`👁️  Watching: ${watchDir}`);
  logger.info(`📋 Extensions: ${supportedExtensions.join(', ')}`);

  // Start queue
  queue.start();
  logger.info(`⚙️  Queue started (concurrency: ${process.env.QUEUE_CONCURRENCY || 2})`);

  // Start health server
  healthServer.listen(HEALTH_PORT, () => {
    logger.info(`🏥 Health check: http://localhost:${HEALTH_PORT}/health`);
  });

  logger.info('');
  logger.info('🚀 Camera Agent is RUNNING. Waiting for photos...');
  logger.info('════════════════════════════════════════════');
}

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
async function shutdown(signal) {
  logger.info(`\n⚠️  Received ${signal}. Graceful shutdown initiated...`);
  await watcher.stop();
  await queue.drain();
  healthServer.close();
  logger.info('👋 Camera Agent stopped cleanly.');
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  logger.error(`💥 Uncaught Exception: ${err.message}`, { stack: err.stack });
  metrics.increment('uncaught_errors');
});
process.on('unhandledRejection', (reason) => {
  logger.error(`💥 Unhandled Rejection: ${reason}`);
  metrics.increment('uncaught_errors');
});

start().catch(err => {
  logger.error(`Failed to start: ${err.message}`);
  process.exit(1);
});
