/**
 * File Namer - Generates standardized filenames using configurable patterns
 * Supports: {date}, {time}, {datetime}, {uuid}, {counter}, {event}, {ext}
 */

'use strict';

const { v4: uuidv4 } = require('uuid');
const path = require('path');

class FileNamer {
  constructor({ pattern, defaultEvent }) {
    this.pattern = pattern || '{event}_{date}_{time}_{uuid}';
    this.defaultEvent = defaultEvent || 'photobooth';
    this._counter = 0;
  }

  /**
   * Generate a new filename based on the configured pattern
   * @param {string} ext - File extension (without dot)
   * @param {object} overrides - Override specific tokens
   */
  generate(ext = 'jpg', overrides = {}) {
    this._counter++;
    const now = new Date();

    const pad = (n, len = 2) => String(n).padStart(len, '0');

    const tokens = {
      date: `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
      time: `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
      datetime: `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
      uuid: uuidv4().replace(/-/g, '').substring(0, 12),
      counter: pad(this._counter, 6),
      event: (overrides.event || this.defaultEvent).replace(/\s+/g, '-').toLowerCase(),
      ext: ext.toLowerCase().replace(/^\./, ''),
      year: String(now.getFullYear()),
      month: pad(now.getMonth() + 1),
      day: pad(now.getDate()),
      hour: pad(now.getHours()),
      minute: pad(now.getMinutes()),
      second: pad(now.getSeconds()),
      ...overrides,
    };

    let filename = this.pattern;
    for (const [key, value] of Object.entries(tokens)) {
      filename = filename.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    }

    // Sanitize: remove any remaining tokens or invalid chars
    filename = filename.replace(/\{[^}]+\}/g, '').replace(/[^a-zA-Z0-9_\-]/g, '_');

    // Add extension
    const cleanExt = tokens.ext || 'jpg';
    return `${filename}.${cleanExt}`;
  }

  /**
   * Parse a generated filename back into its components
   */
  static parse(filename) {
    const base = path.basename(filename, path.extname(filename));
    const parts = base.split('_');
    return { base, parts, ext: path.extname(filename).replace('.', '') };
  }

  /**
   * Reset counter (e.g., daily reset)
   */
  resetCounter() {
    this._counter = 0;
  }
}

module.exports = { FileNamer };
