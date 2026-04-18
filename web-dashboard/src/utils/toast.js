/**
 * src/utils/toast.js
 * Toast notification system — tanpa external library
 */

let container = null;

function getContainer() {
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = `
      position: fixed; top: 20px; right: 20px; z-index: 9999;
      display: flex; flex-direction: column; gap: 10px;
      pointer-events: none; max-width: 380px;
    `;
    document.body.appendChild(container);
  }
  return container;
}

const ICONS = {
  success: '✨',
  error:   '❌',
  warning: '⚠️',
  info:    'ℹ️',
};

const COLORS = {
  success: 'rgba(16,185,129,0.4)',
  error:   'rgba(244,63,94,0.4)',
  warning: 'rgba(245,158,11,0.4)',
  info:    'rgba(99,102,241,0.4)',
};

/**
 * Tampilkan toast notification
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {string} message
 * @param {number} duration - ms (default 4000)
 */
export function showToast(type, message, duration = 4000) {
  const c = getContainer();
  const el = document.createElement('div');

  el.style.cssText = `
    display: flex; align-items: center; gap: 10px;
    padding: 12px 16px;
    background: rgba(18, 20, 30, 0.96);
    border: 1px solid ${COLORS[type] || COLORS.info};
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    font-family: 'Inter', system-ui, sans-serif;
    font-size: 0.82rem;
    color: #f1f5f9;
    pointer-events: all;
    cursor: pointer;
    transition: opacity 0.3s, transform 0.3s;
    opacity: 0;
    transform: translateX(40px);
    backdrop-filter: blur(12px);
  `;

  el.innerHTML = `
    <span style="font-size:1.1rem;flex-shrink:0">${ICONS[type] || '•'}</span>
    <span style="flex:1;line-height:1.4">${message}</span>
    <span style="opacity:0.4;font-size:0.75rem;cursor:pointer" data-dismiss>✕</span>
  `;

  el.querySelector('[data-dismiss]').addEventListener('click', () => dismiss(el));
  el.addEventListener('click', () => dismiss(el));

  c.appendChild(el);

  // Animate in
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateX(0)';
    });
  });

  // Auto dismiss
  const timer = setTimeout(() => dismiss(el), duration);
  el._timer = timer;
}

function dismiss(el) {
  clearTimeout(el._timer);
  el.style.opacity = '0';
  el.style.transform = 'translateX(40px)';
  setTimeout(() => el.remove(), 300);
}

// Shortcut helpers
export const toast = {
  success: (msg, ms) => showToast('success', msg, ms),
  error:   (msg, ms) => showToast('error',   msg, ms),
  warning: (msg, ms) => showToast('warning', msg, ms),
  info:    (msg, ms) => showToast('info',    msg, ms),
};
