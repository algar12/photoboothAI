/**
 * src/utils/api.js
 * Semua HTTP call ke backend REST API
 * Satu tempat untuk ubah base URL atau tambah auth header
 */

const BASE = '';  // kosong = relative ke origin

const API = {
  /**
   * Ambil daftar foto (paginated + filter)
   * @param {Object} opts - { limit, offset, status, event }
   */
  async getPhotos(opts = {}) {
    const params = new URLSearchParams();
    if (opts.limit)  params.set('limit',  opts.limit);
    if (opts.offset) params.set('offset', opts.offset);
    if (opts.status && opts.status !== 'all') params.set('status', opts.status);
    if (opts.event)  params.set('event',  opts.event);

    const res = await fetch(`${BASE}/api/photos?${params}`);
    if (!res.ok) throw new Error(`API error ${res.status}`);
    return res.json();
  },

  /**
   * Ambil statistik sistem
   */
  async getStats() {
    const res = await fetch(`${BASE}/api/stats`);
    if (!res.ok) throw new Error(`Stats error ${res.status}`);
    return res.json();
  },

  /**
   * Ambil detail satu foto
   */
  async getPhoto(id) {
    const res = await fetch(`${BASE}/api/photos/${id}`);
    if (!res.ok) throw new Error(`Photo not found`);
    return res.json();
  },

  /**
   * Hapus foto
   */
  async deletePhoto(id, adminToken) {
    const res = await fetch(`${BASE}/api/photos/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!res.ok) throw new Error(`Delete error ${res.status}`);
    return res.json();
  },
};

export default API;
