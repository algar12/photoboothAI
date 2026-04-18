/**
 * src/components/StatsBar.js
 * Komponen statistik: 6 stat card dengan animasi angka
 */

import { formatDuration, formatNumber } from '../utils/format.js';

/**
 * Render stat cards ke dalam container element
 * @param {HTMLElement} container
 * @param {Object} stats - dari API /api/stats atau WS stats_update
 */
export function StatsBar(container) {
  // Inisialisasi HTML struktur
  container.innerHTML = createHTML();

  const els = {
    total:       container.querySelector('#stat-total'),
    completed:   container.querySelector('#stat-completed'),
    processing:  container.querySelector('#stat-processing'),
    failed:      container.querySelector('#stat-failed'),
    avgTime:     container.querySelector('#stat-avg-time'),
    lastHour:    container.querySelector('#stat-last-hour'),
    successRate: container.querySelector('#stat-success-rate'),
  };

  /**
   * Update tampilan dengan data statistik baru
   */
  function update(stats) {
    if (!stats) return;
    animateNumber(els.total,      stats.total      || 0);
    animateNumber(els.completed,  stats.completed  || 0);
    animateNumber(els.processing, (stats.processing || 0) + (stats.pending || 0));
    animateNumber(els.failed,     stats.failed     || 0);
    animateNumber(els.lastHour,   stats.photosLastHour || 0);

    if (els.avgTime) {
      els.avgTime.textContent = stats.avgProcessingMs
        ? formatDuration(stats.avgProcessingMs)
        : '—';
    }
    if (els.successRate) {
      els.successRate.textContent = `${stats.successRate ?? 100}% sukses`;
    }
  }

  return { update };
}

// ── Counter animation ──────────────────────────────────────────────
function animateNumber(el, target) {
  if (!el) return;
  const current = parseInt(el.textContent) || 0;
  if (current === target) return;

  const diff   = target - current;
  const steps  = 12;
  let   step   = 0;

  const timer = setInterval(() => {
    step++;
    const progress = step / steps;
    const eased    = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    el.textContent = Math.round(current + diff * eased);
    if (step >= steps) {
      el.textContent = target;
      clearInterval(timer);
    }
  }, 25);
}

function createHTML() {
  const cards = [
    { id: 'total',      label: 'Total Foto',   icon: '📷', color: 'purple', sub: '' },
    { id: 'completed',  label: 'Selesai',      icon: '✅', color: 'green',  sub: '<span id="stat-success-rate">100% sukses</span>' },
    { id: 'processing', label: 'Diproses',     icon: '⚙️', color: 'amber',  sub: 'dalam antrian' },
    { id: 'failed',     label: 'Gagal',        icon: '❌', color: 'red',    sub: 'perlu perhatian' },
    { id: 'avg-time',   label: 'Rata-rata',    icon: '⚡', color: 'cyan',   sub: 'waktu proses' },
    { id: 'last-hour',  label: 'Jam Ini',      icon: '🕐', color: '',       sub: 'foto diproses' },
  ];

  return cards.map(c => `
    <div class="stat-card ${c.color}">
      <div class="stat-label">${c.label}</div>
      <div class="stat-value" id="stat-${c.id}">0</div>
      <div class="stat-sub">${c.sub || '&nbsp;'}</div>
      <span class="stat-icon">${c.icon}</span>
    </div>
  `).join('');
}
