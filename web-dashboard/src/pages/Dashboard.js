/**
 * src/pages/Dashboard.js
 * Halaman utama — mengkoordinasikan semua komponen
 *
 * Pola: inisialisasi komponen → subscribe ke store → handle WS events
 */

import { useWebSocket }      from '../hooks/useWebSocket.js';
import { PhotoStore }        from '../hooks/usePhotos.js';
import { StatsBar }          from '../components/StatsBar.js';
import { Gallery }           from '../components/Gallery.js';
import { ActivityFeed }      from '../components/ActivityFeed.js';
import { ConnectionStatus }  from '../components/ConnectionStatus.js';
import { toast }             from '../utils/toast.js';

export function DashboardPage() {
  // ── DOM references ────────────────────────────────────────────
  const statsEl    = document.getElementById('stats-bar');
  const galleryEl  = document.getElementById('gallery');
  const activityEl = document.getElementById('activity-feed');
  const connEl     = document.getElementById('conn-status');
  const filterBtns = document.querySelectorAll('[data-filter]');
  const searchEl   = document.getElementById('search-query');

  if (!statsEl || !galleryEl) {
    console.error('DashboardPage: required DOM elements not found');
    return;
  }

  // ── Komponen ──────────────────────────────────────────────────
  const stats      = StatsBar(statsEl);
  const gallery    = Gallery(galleryEl);
  const activity   = activityEl ? ActivityFeed(activityEl) : null;
  const connStatus = connEl ? ConnectionStatus(connEl) : null;

  // ── State ─────────────────────────────────────────────────────
  const store = new PhotoStore();

  store.subscribe(({ photos, filter, newIds }) => {
    gallery.setPhotos(photos, newIds);
    updateFilterBadges(store._photos); // _photos = unfiltered
  });

  // ── Filter ────────────────────────────────────────────────────
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      store.setFilter(btn.dataset.filter);
    });
  });

  // ── Search ────────────────────────────────────────────────────
  if (searchEl) {
    let searchTimer;
    searchEl.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => applySearch(searchEl.value), 200);
    });
  }

  function applySearch(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      store.setFilter(store._filter);
      return;
    }
    const matched = store._photos.filter(p =>
      p.file_name?.toLowerCase().includes(q) ||
      p.event_name?.toLowerCase().includes(q)
    );
    gallery.setPhotos(matched);
  }

  // ── WebSocket ─────────────────────────────────────────────────
  const ws = useWebSocket({
    onStatusChange(status) {
      connStatus?.update(status);
    },

    onInit({ photos, stats: statsData, activity: acts }) {
      store.seedFromWS(photos);
      if (statsData) this_stats.update(statsData);
      if (acts && activity) activity.setItems(acts);
      toast.info('📡 Dashboard terhubung live');
    },

    onPhotoComplete(photo) {
      store.addOrUpdate(photo);
      gallery.addPhoto(photo, true);
      activity?.addFromPhotoEvent('photo_complete', photo);
      toast.success(`✅ Foto selesai: ${photo.file_name}`);
    },

    onPhotoError(photo) {
      store.addOrUpdate(photo);
      gallery.addPhoto(photo, true);
      activity?.addFromPhotoEvent('photo_error', photo);
      toast.error(`❌ Gagal: ${photo.file_name}`, 6000);
    },

    onPhotoDeleted({ id }) {
      store.remove(id);
      gallery.removePhoto(id);
      activity?.addItem('info', `🗑️ Foto dihapus`);
    },

    onStatsUpdate(newStats) {
      stats.update(newStats);
    },

    onReset() {
      store.reset();
      gallery.clear();
      activity?.clear();
      toast.warning('⚠️ Semua data di-reset');
    },
  });

  // Referensi stats untuk dipakai di closure
  let this_stats = stats;

  // ── Filter badge count ────────────────────────────────────────
  function updateFilterBadges(allPhotos) {
    const counts = { all: allPhotos.length, completed: 0, processing: 0, failed: 0 };
    allPhotos.forEach(p => {
      if (counts[p.status] !== undefined) counts[p.status]++;
    });

    filterBtns.forEach(btn => {
      const filter = btn.dataset.filter;
      const badge  = btn.querySelector('.filter-badge');
      if (badge) badge.textContent = counts[filter] ?? 0;
    });
  }

  // ── Cleanup on page unload ────────────────────────────────────
  window.addEventListener('beforeunload', () => ws.disconnect());
}
