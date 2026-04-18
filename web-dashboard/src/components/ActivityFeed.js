/**
 * src/components/ActivityFeed.js
 * Log aktivitas real-time dengan auto-scroll dan color coding
 */

import { formatDate, getStatus } from '../utils/format.js';

const MAX_ITEMS = 100; // batas item agar DOM tidak berat

export function ActivityFeed(container) {
  container.innerHTML = `
    <div class="activity-header">
      <span class="activity-title">📋 Log Aktivitas</span>
      <label class="activity-follow-label">
        <input type="checkbox" id="follow-scroll" checked />
        <span>Auto-scroll</span>
      </label>
    </div>
    <div class="activity-list" id="activity-list">
      <div class="activity-empty">Menunggu aktivitas...</div>
    </div>
  `;

  const list = container.querySelector('#activity-list');
  const followChk = container.querySelector('#follow-scroll');

  let _items = [];

  function render() {
    if (_items.length === 0) {
      list.innerHTML = '<div class="activity-empty">Menunggu aktivitas...</div>';
      return;
    }

    // Render terbaru di atas
    list.innerHTML = _items
      .slice()
      .reverse()
      .slice(0, MAX_ITEMS)
      .map(itemHTML)
      .join('');

    if (followChk.checked) {
      list.scrollTop = 0;
    }
  }

  return {
    /**
     * Seed dari snapshot
     */
    setItems(items) {
      _items = items || [];
      render();
    },

    /**
     * Tambah item baru (dari WS event)
     */
    addItem(level, message, timestamp) {
      _items.push({
        level:      level || 'info',
        message:    message,
        created_at: timestamp || new Date().toISOString(),
      });

      // Buang yang terlalu lama
      if (_items.length > MAX_ITEMS) {
        _items = _items.slice(-MAX_ITEMS);
      }

      render();
    },

    /**
     * Tambah dari WS foto event
     */
    addFromPhotoEvent(event, photo) {
      const map = {
        photo_complete: { level: 'success', msg: `✅ Selesai: ${photo.file_name}` },
        photo_error:    { level: 'error',   msg: `❌ Gagal: ${photo.file_name} — ${photo.error_message || ''}` },
        photo_deleted:  { level: 'info',    msg: `🗑️ Dihapus: ${photo.file_name || photo.id}` },
      };
      const entry = map[event];
      if (entry) this.addItem(entry.level, entry.msg);
    },

    clear() {
      _items = [];
      render();
    },
  };
}

// ── Template ───────────────────────────────────────────────────────
const LEVEL_STYLES = {
  success: { icon: '✅', color: 'var(--green)' },
  error:   { icon: '❌', color: 'var(--red)' },
  warning: { icon: '⚠️', color: 'var(--amber)' },
  info:    { icon: 'ℹ️', color: 'var(--indigo)' },
};

function itemHTML(item) {
  const style = LEVEL_STYLES[item.level] || LEVEL_STYLES.info;
  const time  = formatDate(item.created_at, 'time');
  return `
    <div class="activity-item activity-item--${item.level}">
      <span class="activity-icon">${style.icon}</span>
      <span class="activity-msg">${escapeHtml(item.message)}</span>
      <span class="activity-time">${time}</span>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
