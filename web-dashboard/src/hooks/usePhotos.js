/**
 * src/hooks/usePhotos.js
 * State management untuk koleksi foto
 * Pattern: observable state dengan callback subscribers
 */

import API from '../utils/api.js';

export class PhotoStore {
  constructor() {
    this._photos = [];        // Array foto terurut (terbaru di depan)
    this._newIds  = new Set(); // ID foto baru (hilang setelah 5 detik)
    this._subscribers = [];
    this._filter  = 'all';
    this._loading = false;
  }

  // ── Subscriptions ──────────────────────────────────────────────
  subscribe(fn) {
    this._subscribers.push(fn);
    return () => {
      this._subscribers = this._subscribers.filter(f => f !== fn);
    };
  }

  _notify() {
    const state = this.getState();
    this._subscribers.forEach(fn => fn(state));
  }

  // ── State ──────────────────────────────────────────────────────
  getState() {
    const filtered = this._filter === 'all'
      ? this._photos
      : this._photos.filter(p => p.status === this._filter);

    return {
      photos:   filtered,
      total:    this._photos.length,
      filter:   this._filter,
      loading:  this._loading,
      newIds:   new Set(this._newIds),
    };
  }

  // ── Actions ────────────────────────────────────────────────────
  /**
   * Load foto dari REST API (initial load atau refresh)
   */
  async load(opts = {}) {
    this._loading = true;
    this._notify();
    try {
      const { photos } = await API.getPhotos({ limit: 100, ...opts });
      this._photos = photos;
    } catch (err) {
      console.error('PhotoStore.load error:', err);
    } finally {
      this._loading = false;
      this._notify();
    }
  }

  /**
   * Seed dari snapshot WebSocket (lebih cepat dari REST call)
   */
  seedFromWS(photos) {
    this._photos = photos || [];
    this._notify();
  }

  /**
   * Tambah/update foto dari WebSocket event
   */
  addOrUpdate(photo) {
    const idx = this._photos.findIndex(
      p => p.id === photo.id || p.processing_id === photo.processing_id
    );

    if (idx >= 0) {
      this._photos[idx] = photo;
    } else {
      this._photos.unshift(photo); // terbaru di depan
    }

    // Tandai sebagai "baru" selama 5 detik
    if (photo.id) {
      this._newIds.add(photo.id);
      setTimeout(() => {
        this._newIds.delete(photo.id);
        this._notify();
      }, 5000);
    }

    this._notify();
  }

  /**
   * Hapus foto dari store
   */
  remove(id) {
    this._photos = this._photos.filter(p => p.id !== id);
    this._newIds.delete(id);
    this._notify();
  }

  /**
   * Ubah filter aktif
   */
  setFilter(filter) {
    this._filter = filter;
    this._notify();
  }

  /**
   * Reset semua state
   */
  reset() {
    this._photos = [];
    this._newIds.clear();
    this._notify();
  }
}
