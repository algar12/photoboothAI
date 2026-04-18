/**
 * src/components/ConnectionStatus.js
 * Indikator status koneksi WebSocket di header
 */

export function ConnectionStatus(el) {
  const states = {
    connected:    { text: 'Live',         dot: '#10b981', pulse: true  },
    disconnected: { text: 'Terputus',     dot: '#f43f5e', pulse: false },
    reconnecting: { text: 'Reconnecting', dot: '#f59e0b', pulse: true  },
  };

  function update(status) {
    const s = states[status] || states.disconnected;
    el.innerHTML = `
      <span class="conn-dot ${s.pulse ? 'conn-pulse' : ''}"
            style="background: ${s.dot}"></span>
      <span class="conn-text">${s.text}</span>
    `;
    el.className = `conn-status conn-status--${status}`;
  }

  update('disconnected');

  return { update };
}
