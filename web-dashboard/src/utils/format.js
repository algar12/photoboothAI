/**
 * src/utils/format.js
 * Helper fungsi formatting: tanggal, angka, status, file size
 */

const LOCALE = 'id-ID';

/**
 * Format tanggal ke string lokal Indonesia
 * @param {string|Date} date
 * @param {'date'|'time'|'datetime'|'relative'} mode
 */
export function formatDate(date, mode = 'datetime') {
  if (!date) return '—';
  const d = new Date(date);
  if (isNaN(d)) return '—';

  if (mode === 'relative') return timeAgo(d);

  const opts = {
    date:     { day: '2-digit', month: 'short', year: 'numeric' },
    time:     { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false },
    datetime: { day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit', hour12: false },
  };

  return d.toLocaleString(LOCALE, opts[mode] || opts.datetime);
}

/**
 * Waktu relatif: "2 menit lalu", "baru saja"
 */
export function timeAgo(date) {
  const now  = Date.now();
  const diff = now - new Date(date).getTime();

  if (diff < 5000)   return 'baru saja';
  if (diff < 60000)  return `${Math.floor(diff / 1000)}d lalu`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)} mnt lalu`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} jam lalu`;
  return `${Math.floor(diff / 86400000)} hari lalu`;
}

/**
 * Format durasi ms ke string yang mudah dibaca
 */
export function formatDuration(ms) {
  if (!ms && ms !== 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

/**
 * Format file size bytes ke KB/MB
 */
export function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024)      return `${bytes} B`;
  if (bytes < 1048576)   return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

/**
 * Format angka dengan pemisah ribuan (IDR style)
 */
export function formatNumber(n) {
  if (n == null) return '—';
  return n.toLocaleString(LOCALE);
}

/**
 * Warna dan label untuk status foto
 */
export const STATUS_MAP = {
  completed:  { label: 'Selesai',    color: '#10b981', icon: '✅' },
  processing: { label: 'Memproses',  color: '#f59e0b', icon: '⚙️' },
  failed:     { label: 'Gagal',      color: '#f43f5e', icon: '❌' },
  pending:    { label: 'Menunggu',   color: '#6366f1', icon: '⏳' },
};

export function getStatus(status) {
  return STATUS_MAP[status] || { label: status, color: '#94a3b8', icon: '•' };
}

/**
 * Truncate string dengan ellipsis
 */
export function truncate(str, maxLen = 40) {
  if (!str) return '';
  return str.length > maxLen ? `${str.substring(0, maxLen)}…` : str;
}
