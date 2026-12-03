'use strict';

// sender.js — Send plain or quoted/slide messages via Snapchat's store API.
// messageId must be BigInt for numeric ids — passing a string makes the native
// send queue forever (onQueued never resolves to onSuccess).

const SEND_SCRIPT = (convId, text, quotedId) => {
  let opts = 'undefined';
  const q = quotedId == null ? '' : String(quotedId);
  if (q) {
    const literal = /^\d+$/.test(q) ? `BigInt(${JSON.stringify(q)})` : JSON.stringify(q);
    opts = `{messageId: ${literal}}`;
  }
  return `(async () => {
    let req;
    webpackChunk_snapchat_web_calling_app.push([[crypto.randomUUID()], {}, (x) => { req = x; }]);
    const store = req(68047).M;
    const uuid = req(74918);
    const api = store.getState().messaging;
    if (!api || typeof api.sendTextMessage !== 'function') throw new Error('sendTextMessage is unavailable');
    await api.sendTextMessage(uuid.Bh(${JSON.stringify(String(convId))}), ${JSON.stringify(String(text))}, ${opts});
    return { ok: true, quoted: ${q ? JSON.stringify(q) : 'null'} };
  })()`;
};

class Sender {
  constructor(cdp) {
    this.cdp = cdp;
  }

  async sendText(convId, text, quotedId = null, { timeoutMs = 20000 } = {}) {
    const script = SEND_SCRIPT(convId, text, quotedId);
    return this.cdp.evaluate(script, { timeoutMs });
  }
}

module.exports = { Sender, SEND_SCRIPT };
