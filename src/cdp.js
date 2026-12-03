'use strict';

// cdp.js — Minimal Chrome DevTools Protocol (CDP) client.
// Connects to Chrome's /json/version and /json/list endpoints, picks a page
// tab, and exposes Runtime.evaluate with automatic timeout handling.
// Node built-ins only (http + native WebSocket).

const http = require('http');

class CDPClient {
  constructor({ cdpUrl = 'http://127.0.0.1:9222', tabUrlPredicate = () => true } = {}) {
    this.cdpUrl = cdpUrl.replace(/\/$/, '');
    this.tabUrlPredicate = tabUrlPredicate;
    this.wsUrl = null;
    this._ws = null;
    this._nextId = 1;
    this._pending = new Map();
    this._connected = false;
  }

  async connect({ timeoutMs = 20000 } = {}) {
    const version = await this._httpGet('/json/version', timeoutMs);
    if (!version || !version.webSocketDebuggerUrl) {
      const tabs = await this._httpGet('/json/list', timeoutMs);
      if (!Array.isArray(tabs) || tabs.length === 0) {
        throw new Error('CDP: no tabs available');
      }
      const match = tabs.find((t) => t.type === 'page' && this.tabUrlPredicate(t.url));
      if (!match) {
        throw new Error('CDP: no matching page tab found');
      }
      this.wsUrl = match.webSocketDebuggerUrl;
    } else {
      this.wsUrl = version.webSocketDebuggerUrl;
    }

    await this._openWebSocket(timeoutMs);
    return this;
  }

  _httpGet(path, timeoutMs) {
    return new Promise((resolve, reject) => {
      const url = new URL(path, this.cdpUrl);
      const req = http.get(url, { timeout: timeoutMs }, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { reject(new Error(`CDP HTTP ${path}: invalid JSON`)); }
        });
      });
      req.on('timeout', () => { req.destroy(new Error(`CDP HTTP ${path}: timeout`)); });
      req.on('error', (e) => reject(e));
    });
  }

  _openWebSocket(timeoutMs) {
    return new Promise((resolve, reject) => {
      let WebSocket;
      try { WebSocket = require('ws'); } catch { WebSocket = globalThis.WebSocket; }

      if (!WebSocket) {
        return reject(new Error('CDP: no WebSocket implementation available. Install `ws` or use Node >=18.'));
      }

      const ws = new WebSocket(this.wsUrl);
      let settled = false;

      const onOpen = () => {
        settled = true;
        this._ws = ws;
        this._connected = true;
        resolve();
      };
      const onError = (e) => {
        if (!settled) { settled = true; reject(new Error(`CDP websocket error: ${e.message}`)); }
      };
      const onClose = () => {
        this._connected = false;
        this._ws = null;
      };
      const onMessage = (raw) => {
        let msg;
        try { msg = JSON.parse(raw); } catch { return; }
        if (msg.id !== undefined) {
          const cb = this._pending.get(msg.id);
          if (cb) {
            this._pending.delete(msg.id);
            if (msg.error) cb(new Error(msg.error.message || 'CDP error'));
            else cb(null, msg.result);
          }
        }
      };

      ws.on('open', onOpen);
      ws.on('error', onError);
      ws.on('close', onClose);
      ws.on('message', onMessage);

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch { /* ignore */ }
          reject(new Error(`CDP: connection timeout after ${timeoutMs}ms`));
        }
      }, timeoutMs);
      timer.unref ? timer.unref() : null;
    });
  }

  close() {
    if (this._ws) {
      try { this._ws.close(); } catch { /* ignore */ }
    }
    this._connected = false;
    this._ws = null;
    this._pending.clear();
  }

  get connected() {
    return this._connected && this._ws && this._ws.readyState === 1;
  }

  evaluate(expression, { timeoutMs = 15000, awaitPromise = true } = {}) {
    if (!this.connected) {
      return Promise.reject(new Error('CDP: not connected'));
    }
    const id = this._nextId++;
    const params = {
      expression,
      returnByValue: true,
      userGesture: true,
      awaitPromise,
    };
    if (timeoutMs > 0) {
      params.timeout = timeoutMs;
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        reject(new Error(`CDP Runtime.evaluate timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      timer.unref ? timer.unref() : null;

      this._pending.set(id, { resolve, reject, timer });
      this._ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }));
    });
  }

  async waitFor(conditionExpr, { intervalMs = 500, timeoutMs = 30000 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const res = await this.evaluate(`(async () => { return ${conditionExpr}; })()`, { timeoutMs: 5000 });
        if (res === true || (res && res.value === true)) return true;
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    return false;
  }
}

module.exports = { CDPClient };
