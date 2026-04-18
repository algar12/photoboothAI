/**
 * File Watcher - Monitors directory for new photo files
 * Uses chokidar for reliable cross-platform file watching
 * with debouncing to avoid processing incomplete files
 */

'use strict';

const chokidar = require('chokidar');
const path = require('path');
const fs = require('fs');

class FileWatcher {
  constructor({ watchDir, extensions, logger, onNewFile }) {
    this.watchDir = watchDir;
    this.extensions = extensions;
    this.logger = logger;
    this.onNewFile = onNewFile;
    this.watcher = null;
    this.pendingFiles = new Map(); // debounce tracking
    this.DEBOUNCE_MS = 1000; // Wait 1s after last change event
  }

  async start() {
    // Ensure watch dir exists
    if (!fs.existsSync(this.watchDir)) {
      fs.mkdirSync(this.watchDir, { recursive: true });
    }

    const ignored = [
      /(^|[/\\])\../, // dot files
      /archive\//,     // archive subdirectory
      /failed\//,      // failed subdirectory
      /\.tmp$/,        // temp files
      /~$/,            // temp files
    ];

    this.watcher = chokidar.watch(this.watchDir, {
      persistent: true,
      ignoreInitial: false, // Process files already in directory on start
      awaitWriteFinish: {
        stabilityThreshold: 800,  // Wait 800ms after last write
        pollInterval: 100,
      },
      ignored,
      depth: 0, // Only watch top-level directory
    });

    this.watcher
      .on('add', (filePath) => this._handleFile(filePath))
      .on('error', (error) => this.logger.error(`Watcher error: ${error.message}`));

    return new Promise((resolve) => {
      this.watcher.once('ready', () => {
        this.logger.info('👁️  File watcher initialized');
        resolve();
      });
    });
  }

  async stop() {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
      this.logger.info('File watcher stopped');
    }
  }

  _handleFile(filePath) {
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    if (!this.extensions.includes(ext)) {
      return; // Not a supported image format
    }

    // Debounce: clear any pending timer for this file
    if (this.pendingFiles.has(filePath)) {
      clearTimeout(this.pendingFiles.get(filePath));
    }

    // Set timer to process after stability
    const timer = setTimeout(() => {
      this.pendingFiles.delete(filePath);
      if (fs.existsSync(filePath)) {
        this.onNewFile(filePath);
      }
    }, this.DEBOUNCE_MS);

    this.pendingFiles.set(filePath, timer);
  }
}

module.exports = { FileWatcher };
