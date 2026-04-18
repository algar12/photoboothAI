/**
 * Metrics Tracker - In-memory metrics for health checks and monitoring
 * Compatible with Prometheus exposition format
 */

'use strict';

class MetricsTracker {
  constructor() {
    this.counters = {};
    this.gauges = {};
    this.timings = [];
    this.startTime = Date.now();
  }

  increment(key, value = 1) {
    this.counters[key] = (this.counters[key] || 0) + value;
  }

  set(key, value) {
    this.gauges[key] = value;
  }

  recordProcessingTime(endMs) {
    this.timings.push(endMs);
    // Keep only last 100 timings
    if (this.timings.length > 100) this.timings.shift();
  }

  getAll() {
    const uptimeMs = Date.now() - this.startTime;
    const totalProcess = this.counters['photos_processed'] || 0;
    const throughput = totalProcess / (uptimeMs / 60000); // per minute

    return {
      uptime_seconds: Math.floor(uptimeMs / 1000),
      throughput_per_minute: Math.round(throughput * 100) / 100,
      counters: { ...this.counters },
      gauges: { ...this.gauges },
      success_rate: this._successRate(),
    };
  }

  _successRate() {
    const total = this.counters['photos_received'] || 0;
    const success = this.counters['photos_processed'] || 0;
    if (total === 0) return 100;
    return Math.round((success / total) * 10000) / 100;
  }

  toPrometheus() {
    const lines = [];
    const prefix = 'photobooth_';

    for (const [key, val] of Object.entries(this.counters)) {
      lines.push(`# TYPE ${prefix}${key} counter`);
      lines.push(`${prefix}${key} ${val}`);
    }
    for (const [key, val] of Object.entries(this.gauges)) {
      lines.push(`# TYPE ${prefix}${key} gauge`);
      lines.push(`${prefix}${key} ${val}`);
    }

    return lines.join('\n');
  }
}

module.exports = { MetricsTracker };
