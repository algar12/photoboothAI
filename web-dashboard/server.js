/**
 * AI Photobooth Web Dashboard - Server
 * Lean entry point: setup middleware, mount routes, mulai server
 * Business logic ada di: routes/, db/, middleware/
 */

'use strict';

require('dotenv').config();

const express    = require('express');
const expressWs  = require('express-ws');
const helmet     = require('helmet');
const cors       = require('cors');
const morgan     = require('morgan');
const bodyParser = require('body-parser');
const path       = require('path');
const winston    = require('winston');

// ── Internal modules ──────────────────────────────────────────────
const { photos, activity } = require('./db');
const photosRouter  = require('./routes/photos');
const adminRouter   = require('./routes/admin');
const { apiRateLimit } = require('./middleware/security');

// ── Logger ────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: process.env.LOG_FORMAT === 'json'
    ? winston.format.combine(winston.format.timestamp(), winston.format.json())
    : winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        winston.format.printf(({ timestamp, level, message }) =>
          `[${timestamp}] ${level}: ${message}`)
      ),
  transports: [new winston.transports.Console()],
});

// ── Express App ───────────────────────────────────────────────────
const app = express();
const wsInstance = expressWs(app);

// ── Security Headers (Helmet) ─────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'", "fonts.googleapis.com"],
      styleSrc:   ["'self'", "'unsafe-inline'", "fonts.googleapis.com", "fonts.gstatic.com"],
      imgSrc:     ["'self'", "data:", "https://drive.google.com", "https://lh3.googleusercontent.com",
                   "https://picsum.photos", "https://placehold.co"],
      connectSrc: ["'self'", "ws:", "wss:"],
      fontSrc:    ["'self'", "fonts.gstatic.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// ── CORS ──────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Photobooth-Signature', 'X-Photobooth-Timestamp'],
}));

// ── Body Parsing ─────────────────────────────────────────────────
app.use(bodyParser.json({ limit: '1mb' }));  // Limit request body

// ── HTTP Logging ─────────────────────────────────────────────────
app.use(morgan('combined', {
  stream: { write: (msg) => logger.info(msg.trim()) },
  skip: (req) => req.url === '/health', // Skip health check spam
}));

// ── Trust Proxy (untuk Nginx reverse proxy) ───────────────────────
app.set('trust proxy', 1);

// ── WebSocket Broadcast (shared via app) ─────────────────────────
const wsClients = new Set();

function broadcast(event, data) {
  const msg = JSON.stringify({ event, data, ts: Date.now() });
  const dead = new Set();
  for (const ws of wsClients) {
    try {
      if (ws.readyState === 1) ws.send(msg);
      else dead.add(ws);
    } catch (_) { dead.add(ws); }
  }
  dead.forEach(ws => wsClients.delete(ws));
}

// Expose broadcast ke routes melalui app
app.set('broadcast', broadcast);

// ── WebSocket Endpoint ────────────────────────────────────────────
app.ws('/ws', (ws, req) => {
  wsClients.add(ws);
  logger.info(`WS connected (total: ${wsClients.size}) from ${req.ip}`);

  // Kirim snapshot saat koneksi pertama
  try {
    const snapshot = {
      photos: photos.list({ limit: 20 }),
      stats:  photos.stats(),
      activity: activity.recent(20),
    };
    ws.send(JSON.stringify({ event: 'init', data: snapshot, ts: Date.now() }));
  } catch (err) {
    logger.error(`WS init error: ${err.message}`);
  }

  ws.on('close', () => {
    wsClients.delete(ws);
    logger.info(`WS disconnected (total: ${wsClients.size})`);
  });

  ws.on('error', () => wsClients.delete(ws));
});

// ── Routes ────────────────────────────────────────────────────────
// Health check (tidak perlu auth)
app.get('/health', (req, res) => {
  res.json({
    status:    'ok',
    service:   'photobooth-dashboard',
    version:   '1.0.0',
    uptime:    process.uptime(),
    wsClients: wsClients.size,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'production',
  });
});

// Stats (publik, tapi rate limited)
app.get('/api/stats', apiRateLimit, (req, res) => {
  res.json({
    ...photos.stats(),
    activeClients: wsClients.size,
  });
});

// Mount routers
app.use('/api/photos', photosRouter);
app.use('/api/admin',  adminRouter);

// Static files (dashboard UI)
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  etag: true,
}));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Global Error Handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(`Unhandled error: ${err.message}`, { url: req.url, stack: err.stack });
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong',
  });
});

// ── Broadcast stats setiap 30 detik ──────────────────────────────
setInterval(() => {
  if (wsClients.size > 0) {
    broadcast('stats_update', { ...photos.stats(), activeClients: wsClients.size });
  }
}, 30000);

// ── Start ─────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT) || 3000;

app.listen(PORT, '0.0.0.0', () => {
  logger.info('');
  logger.info('═══════════════════════════════════════════');
  logger.info('  📊 AI Photobooth Dashboard v1.0.0');
  logger.info(`  🌐 http://localhost:${PORT}`);
  logger.info(`  🔌 WebSocket: ws://localhost:${PORT}/ws`);
  logger.info(`  🔧 ENV: ${process.env.NODE_ENV || 'production'}`);
  logger.info('═══════════════════════════════════════════');
});

// ── Graceful Shutdown ─────────────────────────────────────────────
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  // Tutup semua WS connections
  for (const ws of wsClients) {
    try { ws.close(1001, 'Server shutting down'); } catch (_) {}
  }
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.message}`, { stack: err.stack });
  process.exit(1);
});

module.exports = app; // untuk testing
