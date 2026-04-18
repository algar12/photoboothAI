/**
 * src/hooks/useWebSocket.js
 * Custom hook pattern untuk WebSocket — vanilla JS (bukan React)
 * Digunakan dengan pattern: const ws = useWebSocket(handlers)
 */

import { PhotoboothWS } from '../utils/websocket.js';

/**
 * @param {Object} handlers
 * @param {Function} handlers.onInit       - saat koneksi pertama, terima snapshot
 * @param {Function} handlers.onPhotoComplete  - foto baru selesai diproses
 * @param {Function} handlers.onPhotoError     - foto gagal
 * @param {Function} handlers.onPhotoDeleted   - foto dihapus
 * @param {Function} handlers.onStatsUpdate    - update statistik periodic
 * @param {Function} handlers.onReset          - data di-reset
 * @param {Function} handlers.onStatusChange   - 'connected'|'disconnected'|'reconnecting'
 * @returns {PhotoboothWS}
 */
export function useWebSocket(handlers = {}) {
  const ws = new PhotoboothWS((msg) => {
    const { event, data } = msg;

    switch (event) {
      case 'init':
        handlers.onInit?.(data);
        break;
      case 'photo_complete':
        handlers.onPhotoComplete?.(data);
        break;
      case 'photo_error':
        handlers.onPhotoError?.(data);
        break;
      case 'photo_deleted':
        handlers.onPhotoDeleted?.(data);
        break;
      case 'stats_update':
        handlers.onStatsUpdate?.(data);
        break;
      case 'reset':
        handlers.onReset?.(data);
        break;
      default:
        // event tidak dikenal — abaikan
        break;
    }
  });

  ws.on('status', (status) => {
    handlers.onStatusChange?.(status);
  });

  ws.connect();

  return ws;
}
