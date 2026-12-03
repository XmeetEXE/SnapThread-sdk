'use strict';

// Minimal Chrome DevTools Protocol client for a locally running Chrome page.
const http = require('http');
const WebSocket = require('ws');

class CDPClient {
  constructor({ cdpUrl = 'http://127.0.0.1:9222', tabUrlPredicate = (url) => url.includes('web.snapchat.com') } = {}) {
    this.cdpUrl = cdpUrl.replace(/\/$/, '');
    this.tabUrlPredicate = tabUrlPredicate;
    this.wsUrl = null;
    this._ws = null;
    this._nextId = 1;
    this._pending = new Map();
    this._connected = false;
  }

  async connect({ timeoutMs = 20000 } = {}) {
    if (this.connected) return this;

    const tabs = await this._httpGet('/json/list', timeoutMs);
    if (!Array.isArray(tabs)) throw new Error('CDP: /json/list returned an invalid response');

    const pages = tabs.filter((tab) => tab && tab.type === 'page' && tab.webSocketDebuggerUrl);
    const match = pages.find((tab) => this.tabUrlPredicate(tab.url || '', tab));
    if (!match) {
      throw new Error('CDP: no matching page tab found. Open Snapchat Web and check the debugging port.');
    }

    this.wsUrl = match.webSocketDebuggerUrl;
    await this._openWebSocket(timeoutMs);
    return this;
  }

  _httpGet(path, timeoutMs) {
    return new Promise((resolve, reject) => {
      const url = new URL(path, this.cdpUrl);
      const req = http.get(url, { timeout: timeoutMs }, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`CDP HTTP ${path}: status ${res.statusCode}`));
            return;
          }
          try { resolve(JSON.parse(data)); }
          catch { reject(new Error(`CDP HTTP ${path}: invalid JSON`)); }
        });
      });
      req.on('timeout', () => req.destroy(new Error(`CDP HTTP ${path}: timeout`)));
      req.on('error', reject);
    });
  }

  _openWebSocket(timeoutMs) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        ws.terminate();
        reject(new Error(`CDP: connection timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      ws.once('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._ws = ws;
        this._connected = true;
        resolve();
      });

      ws.on('error', (error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`CDP websocket error: ${error.message}`));
        }
      });

      ws.on('close', () => {
        this._connected = false;
        this._ws = null;
        for (const [id, pending] of this._pending) {
          clearTimeout(pending.timer);
          pending.reject(new Error('CDP websocket closed before the command completed'));
          this._pending.delete(id);
        }
      });

      ws.on('message', (raw) => {
        let msg;
        try { msg = JSON.parse(raw.toString()); } catch { return; }
        if (msg.id === undefined) return;

        const pending = this._pending.get(msg.id);
        if (!pending) return;
        this._pending.delete(msg.id);
        clearTimeout(pending.timer);

        if (msg.error) {
          pending.reject(new Error(msg.error.message || 'CDP command failed'));
          return;
        }

        const result = msg.result || {};
        if (result.exceptionDetails) {
          const detail = result.exceptionDetails;
          pending.reject(new Error(detail.exception && detail.exception.description || detail.text || 'Page evaluation failed'));
          return;
        }

        const remote = result.result || {};
        if (Object.prototype.hasOwnProperty.call(remote, 'value')) pending.resolve(remote.value);
        else if (remote.unserializableValue !== undefined) pending.resolve(remote.unserializableValue);
        else pending.resolve(undefined);
      });
    });
  }

  close() {
    const ws = this._ws;
    this._ws = null;
    this._connected = false;
    if (ws && ws.readyState < WebSocket.CLOSING) ws.close();

    for (const [id, pending] of this._pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error('CDP client closed'));
      this._pending.delete(id);
    }
  }

  get connected() {
    return this._connected && this._ws && this._ws.readyState === WebSocket.OPEN;
  }

  evaluate(expression, { timeoutMs = 15000, awaitPromise = true } = {}) {
    if (!this.connected) return Promise.reject(new Error('CDP: not connected'));
    if (typeof expression !== 'string' || !expression.trim()) {
      return Promise.reject(new TypeError('CDP evaluate() expects a non-empty JavaScript expression'));
    }

    const id = this._nextId++;
    const params = { expression, returnByValue: true, awaitPromise, userGesture: true };
    if (timeoutMs > 0) params.timeout = timeoutMs;

    return new Promise((resolve, reject) => {
      const timer = timeoutMs > 0 ? setTimeout(() => {
        this._pending.delete(id);
        reject(new Error(`CDP Runtime.evaluate timed out after ${timeoutMs}ms`));
      }, timeoutMs) : null;

      this._pending.set(id, { resolve, reject, timer });
      try {
        this._ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }), (error) => {
          if (!error) return;
          const pending = this._pending.get(id);
          if (!pending) return;
          this._pending.delete(id);
          if (pending.timer) clearTimeout(pending.timer);
          reject(error);
        });
      } catch (error) {
        this._pending.delete(id);
        if (timer) clearTimeout(timer);
        reject(error);
      }
    });
  }

  async waitFor(conditionExpr, { intervalMs = 500, timeoutMs = 30000 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        if (await this.evaluate(`(async () => Boolean(${conditionExpr}))()`, { timeoutMs: Math.min(5000, timeoutMs) })) {
          return true;
        }
      } catch { /* retry until timeout */ }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    return false;
  }
}

module.exports = { CDPClient };
