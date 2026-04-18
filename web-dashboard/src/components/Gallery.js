/**
 * src/components/Gallery.js
 * Komponen galeri foto dengan virtual rendering, lazy loading, dan lightbox
 */

import { formatDate, timeAgo, getStatus, truncate } from '../utils/format.js';

export function Gallery(container) {
  let _photos  = [];
  let _newIds  = new Set();
  let _lightboxPhoto = null;

  // ── DOM setup ──────────────────────────────────────────────────
  container.innerHTML = `
    <div class="gallery-grid" id="gallery-grid"></div>
    <div class="gallery-empty hidden" id="gallery-empty">
      <div class="empty-icon">📭</div>
      <h3>Belum ada foto</h3>
      <p>Foto akan muncul di sini secara real-time setelah diproses oleh AI pipeline.</p>
    </div>
    <div class="gallery-load-more" id="load-more" style="display:none">
      <button id="btn-load-more">Muat lebih banyak</button>
    </div>

    <!-- Lightbox -->
    <div class="lightbox" id="lightbox" aria-modal="true" role="dialog" aria-hidden="true">
      <div class="lightbox-backdrop" id="lb-backdrop"></div>
      <div class="lightbox-panel">
        <div class="lightbox-header">
          <span class="lightbox-title" id="lb-title">Detail Foto</span>
          <button class="lightbox-close" id="lb-close" aria-label="Tutup">✕</button>
        </div>
        <div class="lightbox-body">
          <div class="lightbox-img-wrap">
            <img id="lb-img" src="" alt="Foto" loading="lazy" />
            <div class="lightbox-img-loading" id="lb-loading">⏳</div>
          </div>
          <div class="lightbox-meta" id="lb-meta"></div>
        </div>
        <div class="lightbox-footer">
          <a id="lb-drive-link" href="#" target="_blank" rel="noopener" class="btn-outline">
            Buka di Google Drive ↗
          </a>
        </div>
      </div>
    </div>
  `;

  const grid    = container.querySelector('#gallery-grid');
  const empty   = container.querySelector('#gallery-empty');
  const lightbox = container.querySelector('#lightbox');
  const lbImg   = container.querySelector('#lb-img');
  const lbMeta  = container.querySelector('#lb-meta');
  const lbTitle = container.querySelector('#lb-title');
  const lbLink  = container.querySelector('#lb-drive-link');

  // ── Lightbox ───────────────────────────────────────────────────
  function openLightbox(photo) {
    _lightboxPhoto = photo;
    const status = getStatus(photo.status);

    lbTitle.textContent = truncate(photo.file_name, 50);
    lbImg.src = '';
    container.querySelector('#lb-loading').style.display = 'flex';

    lbImg.onload  = () => { container.querySelector('#lb-loading').style.display = 'none'; };
    lbImg.onerror = () => { lbImg.src = 'https://placehold.co/600x400/12141e/6366f1?text=📸'; };
    lbImg.src = photo.direct_url || '';

    lbMeta.innerHTML = metaHTML(photo, status);
    lbLink.href = photo.web_view_link || '#';
    lbLink.style.display = photo.web_view_link ? '' : 'none';

    lightbox.setAttribute('aria-hidden', 'false');
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    _lightboxPhoto = null;
  }

  // Event listeners
  container.querySelector('#lb-close').addEventListener('click', closeLightbox);
  container.querySelector('#lb-backdrop').addEventListener('click', closeLightbox);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });

  // ── Render ─────────────────────────────────────────────────────
  function render() {
    if (_photos.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    grid.innerHTML = _photos.map(p => photoCardHTML(p, _newIds.has(p.id))).join('');

    // Attach click handlers
    grid.querySelectorAll('.photo-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        const photo = _photos.find(p => p.id === id);
        if (photo) openLightbox(photo);
      });
    });
  }

  // ── Public API ─────────────────────────────────────────────────
  return {
    /**
     * Update seluruh koleksi foto
     */
    setPhotos(photos, newIds = new Set()) {
      _photos = photos;
      _newIds = newIds;
      render();
    },

    /**
     * Tambah/update satu foto (dari WS)
     */
    addPhoto(photo, isNew = false) {
      const idx = _photos.findIndex(p =>
        p.id === photo.id || p.processing_id === photo.processing_id
      );
      if (idx >= 0) {
        _photos[idx] = photo;
      } else {
        _photos.unshift(photo);
      }

      if (isNew) {
        _newIds.add(photo.id);
        setTimeout(() => {
          _newIds.delete(photo.id);
          render();
        }, 5000);
      }
      render();
    },

    removePhoto(id) {
      _photos = _photos.filter(p => p.id !== id);
      _newIds.delete(id);
      render();
      if (_lightboxPhoto?.id === id) closeLightbox();
    },

    clear() {
      _photos = [];
      _newIds.clear();
      render();
    },
  };
}

// ── Template Helpers ───────────────────────────────────────────────
function photoCardHTML(photo, isNew) {
  const status = getStatus(photo.status);
  const time   = photo.completed_at
    ? timeAgo(photo.completed_at)
    : formatDate(photo.created_at, 'time');

  const imgSrc = photo.direct_url ||
    `https://placehold.co/300x400/12141e/6366f1?text=📸`;

  return `
    <div class="photo-card ${isNew ? 'photo-card--new' : ''}"
         data-id="${photo.id}"
         data-status="${photo.status}"
         tabindex="0"
         role="button"
         aria-label="Lihat foto ${photo.file_name}">

      <div class="photo-status-dot" style="background:${status.color}"
           title="${status.label}"></div>

      ${isNew ? '<span class="photo-badge-new">BARU</span>' : ''}

      <img
        class="photo-thumb"
        src="${imgSrc}"
        alt="${photo.file_name}"
        loading="lazy"
        onerror="this.src='https://placehold.co/300x400/12141e/6366f1?text=📸'"
      />

      <div class="photo-info">
        <div class="photo-name">${truncate(photo.file_name, 28)}</div>
        <div class="photo-meta">
          <span class="photo-time">${time}</span>
          <span class="photo-status-label">${status.icon} ${status.label}</span>
        </div>
      </div>
    </div>
  `;
}

function metaHTML(photo, status) {
  const rows = [
    ['File',        photo.file_name || '—'],
    ['Status',      `${status.icon} ${status.label}`],
    ['Event',       photo.event_name || '—'],
    ['AI Engine',   photo.ai_engine || '—'],
    ['Waktu',       formatDate(photo.completed_at)],
    ['Processing ID', `<code>${photo.processing_id || '—'}</code>`],
  ];
  if (photo.error_message) {
    rows.push(['Error', `<span class="error-text">${photo.error_message}</span>`]);
  }
  return rows.map(([k, v]) => `
    <div class="meta-row">
      <span class="meta-key">${k}</span>
      <span class="meta-val">${v}</span>
    </div>
  `).join('');
}
