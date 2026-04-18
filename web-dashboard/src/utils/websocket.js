/**
 * src/utils/websocket.js
 * WebSocket manager dengan auto-reconnect, event emitter, dan heartbeat
 */

export class PhotoboothWS {
  constructor(onMessage) {
    this.onMessage   = onMessage;
    this.ws          = null;
    this.reconnectMs = 2000;
    this.maxReconnect = 30000;
    this.listeners   = {};
    this._manualClose = false;
    this._pingInterval = null;
  }

  connect() {
    this._manualClose = false;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}/ws`);

    this.ws.onopen = () => {
      this.reconnectMs = 2000; // reset backoff
      this._emit('status', 'connected');
      this._startPing();
    };

    this.ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        this._emit('message', msg);
        if (this.onMessage) this.onMessage(msg);
      } catch (_) {}
    };

    this.ws.onclose = () => {
      this._stopPing();
      this._emit('status', 'disconnected');
      if (!this._manualClose) this._scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws.close();
    };
  }

  disconnect() {
    this._manualClose = true;
    this._stopPing();
    if (this.ws) this.ws.close();
  }

  on(event, fn) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(fn);
    return () => this.off(event, fn); // return unsubscribe fn
  }

  off(event, fn) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(f => f !== fn);
    }
  }

  _emit(event, data) {
    (this.listeners[event] || []).forEach(fn => fn(data));
  }

  _scheduleReconnect() {
    setTimeout(() => {
      if (!this._manualClose) {
        this._emit('status', 'reconnecting');
        this.connect();
      }
    }, this.reconnectMs);
    // Exponential backoff: 2s → 4s → 8s ... max 30s
    this.reconnectMs = Math.min(this.reconnectMs * 2, this.maxReconnect);
  }

  _startPing() {
    this._pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);
  }

  _stopPing() {
    clearInterval(this._pingInterval);
  }

  get isConnected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
