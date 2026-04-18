/**
 * Webhook Notifier - Sends events to n8n and optional external endpoints
 * Includes HMAC signature for security
 */

'use strict';

const axios = require('axios');
const crypto = require('crypto');

class WebhookNotifier {
  constructor({ url, secret }) {
    this.url = url;
    this.secret = secret;
    this.timeout = 10000; // 10 seconds
  }

  /**
   * Send a webhook notification to n8n
   */
  async notify(payload) {
    if (!this.url) return null;

    const body = JSON.stringify(payload);
    const signature = this._sign(body);
    const timestamp = Date.now();

    try {
      const response = await axios.post(this.url, payload, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json',
          'X-Photobooth-Signature': signature,
          'X-Photobooth-Timestamp': timestamp,
          'X-Photobooth-Event': payload.event || 'photo_ready',
          'User-Agent': 'AI-Photobooth-Agent/1.0',
        },
      });

      return {
        status: response.status,
        data: response.data,
      };
    } catch (err) {
      const detail = err.response
        ? `HTTP ${err.response.status}: ${JSON.stringify(err.response.data)}`
        : err.message;
      throw new Error(`Webhook failed: ${detail}`);
    }
  }

  /**
   * Send a webhook notification with an attached file
   */
  async notifyWithFile(payload, filePath) {
    if (!this.url) return null;

    const FormData = require('form-data');
    const fs = require('fs');
    const form = new FormData();

    // Attach all payload fields
    for (const [key, value] of Object.entries(payload)) {
      if (typeof value === 'object') {
        form.append(key, JSON.stringify(value));
      } else {
        form.append(key, value);
      }
    }

    // Attach the actual file binary
    form.append('data', fs.createReadStream(filePath));

    // Sign the event payload (without file stream for simplicity)
    const signature = this._sign(JSON.stringify(payload));
    const timestamp = Date.now();

    try {
      const response = await axios.post(this.url, form, {
        timeout: 60000, // 60 seconds (for file upload)
        headers: {
          ...form.getHeaders(),
          'X-Photobooth-Signature': signature,
          'X-Photobooth-Timestamp': timestamp,
          'X-Photobooth-Event': payload.event || 'photo_ready',
          'User-Agent': 'AI-Photobooth-Agent/1.0',
        },
      });

      return {
        status: response.status,
        data: response.data,
      };
    } catch (err) {
      const detail = err.response
        ? `HTTP ${err.response.status}: ${JSON.stringify(err.response.data)}`
        : err.message;
      throw new Error(`Webhook File Upload failed: ${detail}`);
    }
  }

  /**
   * Send to multiple URLs (fan-out notifications)
   */
  async notifyAll(urls, payload) {
    const results = await Promise.allSettled(
      urls.map(url => {
        const notifier = new WebhookNotifier({ url, secret: this.secret });
        return notifier.notify(payload);
      })
    );
    return results;
  }

  _sign(body) {
    if (!this.secret) return 'unsigned';
    return `sha256=${crypto.createHmac('sha256', this.secret).update(body).digest('hex')}`;
  }

  /**
   * Verify incoming webhook signature (for use on receiving end)
   */
  static verify(body, signature, secret) {
    const expected = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  }
}

module.exports = { WebhookNotifier };
