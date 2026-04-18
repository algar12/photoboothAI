/**
 * Photo Queue - Priority queue with retry logic and backpressure
 * Uses p-queue for concurrency control
 */

'use strict';

const EventEmitter = require('events');

class PhotoQueue extends EventEmitter {
  constructor({ concurrency, retryAttempts, retryDelay, logger, metrics, processor }) {
    super();
    this.concurrency = concurrency;
    this.retryAttempts = retryAttempts;
    this.retryDelay = retryDelay;
    this.logger = logger;
    this.metrics = metrics;
    this.processor = processor;

    this.queue = [];
    this.running = 0;
    this.started = false;
    this.stats = { total: 0, success: 0, failed: 0, retried: 0 };
  }

  start() {
    this.started = true;
    this._tick();
  }

  add(filePath, priority = 0) {
    this.stats.total++;
    this.queue.push({ filePath, priority, attempts: 0, addedAt: Date.now() });
    // Sort by priority descending
    this.queue.sort((a, b) => b.priority - a.priority);
    this.logger.info(`📋 Queued: ${require('path').basename(filePath)} [Queue size: ${this.queue.length}]`);
    this.metrics.increment('queue_total');
    if (this.started) this._tick();
  }

  _tick() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const item = this.queue.shift();
      this._process(item);
    }
  }

  async _process(item) {
    this.running++;
    this.metrics.set('queue_active', this.running);

    try {
      await this.processor(item.filePath);
      this.stats.success++;
      this.metrics.increment('queue_success');
      this.emit('success', item);
    } catch (err) {
      item.attempts++;
      this.logger.warn(`⚠️  Processing failed (attempt ${item.attempts}/${this.retryAttempts}): ${err.message}`);

      if (item.attempts < this.retryAttempts) {
        this.stats.retried++;
        this.metrics.increment('queue_retried');
        this.logger.info(`🔄 Retrying in ${this.retryDelay}ms: ${require('path').basename(item.filePath)}`);

        setTimeout(() => {
          this.queue.unshift(item); // Put back at front for retry
          this._tick();
        }, this.retryDelay * item.attempts); // Exponential-ish backoff
      } else {
        this.stats.failed++;
        this.metrics.increment('queue_failed');
        this.logger.error(`💀 Permanently failed after ${this.retryAttempts} attempts: ${require('path').basename(item.filePath)}`);
        this._moveToFailed(item.filePath);
        this.emit('failed', item, err);
      }
    } finally {
      this.running--;
      this.metrics.set('queue_active', this.running);
      this._tick();
      this.emit('tick', this.getStats());
    }
  }

  _moveToFailed(filePath) {
    const path = require('path');
    const fs = require('fs');
    const failedDir = path.join(path.dirname(filePath), '..', 'failed');
    if (!fs.existsSync(failedDir)) fs.mkdirSync(failedDir, { recursive: true });
    try {
      const dest = path.join(failedDir, path.basename(filePath));
      fs.renameSync(filePath, dest);
      this.logger.info(`🗂️  Moved to failed: ${dest}`);
    } catch (_) {}
  }

  getStats() {
    return {
      ...this.stats,
      pending: this.queue.length,
      running: this.running,
      concurrency: this.concurrency,
    };
  }

  async drain() {
    return new Promise((resolve) => {
      const check = () => {
        if (this.queue.length === 0 && this.running === 0) return resolve();
        setTimeout(check, 500);
      };
      check();
    });
  }
}

module.exports = { PhotoQueue };
