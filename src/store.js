'use strict';

// store.js — Read Snapchat Web's own Redux store.
// Avoids virtualized DOM / React fiber instability. Reads
// `req(68047).M.getState().messaging.conversations[convId].messages` directly.
//
// Text content is a protobuf byte array:
//   messageContent.content oneof: field 2 = text, field 3 = media, field 4 = snap
//   bJ text: field 1 = the string
//
// Quoted/slide messages expose quotedMessage with senderId + messageId inside.

function idOf(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (typeof v === 'object') {
    if (typeof v.str === 'string') return v.str;
    if (v.value != null) return String(v.value);
    if (v.messageId != null) return idOf(v.messageId);
  }
  return '';
}

function readVarint(buf, pos) {
  let shift = 0, val = 0;
  for (;;) {
    if (pos >= buf.length) return [0, pos];
    const b = buf[pos++];
    val |= (b & 0x7f) << shift;
    if (!(b & 0x80)) return [val >>> 0, pos];
    shift += 7;
    if (shift > 35) return [val >>> 0, pos];
  }
}

function decodeContent(buf) {
  let pos = 0, text = '', kind = 'unknown';
  while (pos < buf.length) {
    const [tag, p1] = readVarint(buf, pos); pos = p1;
    const field = tag >>> 3, wire = tag & 7;
    if (wire === 2) {
      const [len, p2] = readVarint(buf, pos); pos = p2;
      const end = Math.min(buf.length, pos + len);
      if (field === 2) {
        kind = 'text';
        let j = pos;
        while (j < end) {
          const [t2, q1] = readVarint(buf, j); j = q1;
          const f2 = t2 >>> 3, w2 = t2 & 7;
          if (w2 === 2) {
            const [l2, q2] = readVarint(buf, j); j = q2;
            const e2 = Math.min(buf.length, j + l2);
            if (f2 === 1) {
              try { text = new TextDecoder('utf-8').decode(buf.slice(j, e2)); } catch { /* ignore */ }
            }
            j = e2;
          } else if (w2 === 0) { const [, q] = readVarint(buf, j); j = q; }
          else if (w2 === 5) j += 4;
          else if (w2 === 1) j += 8;
          else break;
        }
      } else if (field === 3) { kind = 'media'; }
      else if (field === 4) { kind = 'snap'; }
      pos = end;
    } else if (wire === 0) { const [, p] = readVarint(buf, pos); pos = p; }
    else if (wire === 5) pos += 4;
    else if (wire === 1) pos += 8;
    else break;
  }
  return { text: text.replace(/\s+$/, ''), kind };
}

const STORE_SCRIPT = (convId) => `(async () => {
  let req;
  try {
    webpackChunk_snapchat_web_calling_app.push([[crypto.randomUUID()], {}, (x) => { req = x; }]);
  } catch (e) {
    return { ok: false, reason: 'not snapchat web: ' + e.message };
  }
  const idOf = (v) => {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'bigint') return String(v);
    if (typeof v === 'object') {
      if (typeof v.str === 'string') return v.str;
      if (v.value != null) return String(v.value);
      if (v.messageId != null) return idOf(v.messageId);
    }
    return '';
  };
  const readVarint = (buf, pos) => {
    let shift = 0, val = 0;
    for (;;) {
      if (pos >= buf.length) return [0, pos];
      const b = buf[pos++];
      val |= (b & 0x7f) << shift;
      if (!(b & 0x80)) return [val >>> 0, pos];
      shift += 7;
      if (shift > 35) return [val >>> 0, pos];
    }
  };
  const decodeContent = (buf) => {
    let pos = 0, text = '', kind = 'unknown';
    while (pos < buf.length) {
      const [tag, p1] = readVarint(buf, pos); pos = p1;
      const field = tag >>> 3, wire = tag & 7;
      if (wire === 2) {
        const [len, p2] = readVarint(buf, pos); pos = p2;
        const end = Math.min(buf.length, pos + len);
        if (field === 2) {
          kind = 'text';
          let j = pos;
          while (j < end) {
            const [t2, q1] = readVarint(buf, j); j = q1;
            const f2 = t2 >>> 3, w2 = t2 & 7;
            if (w2 === 2) {
              const [l2, q2] = readVarint(buf, j); j = q2;
              const e2 = Math.min(buf.length, j + l2);
              if (f2 === 1) { try { text = new TextDecoder('utf-8').decode(buf.slice(j, e2)); } catch {} }
              j = e2;
            } else if (w2 === 0) { const [, q] = readVarint(buf, j); j = q; }
            else if (w2 === 5) j += 4;
            else if (w2 === 1) j += 8;
            else break;
          }
        } else if (field === 3) { kind = 'media'; }
        else if (field === 4) { kind = 'snap'; }
        pos = end;
      } else if (wire === 0) { const [, p] = readVarint(buf, pos); pos = p; }
      else if (wire === 5) pos += 4;
      else if (wire === 1) pos += 8;
      else break;
    }
    return { text: text.replace(/\\s+$/, ''), kind };
  };
  let conv = null;
  try {
    const s = req(68047).M.getState();
    const convs = s.messaging && s.messaging.conversations;
    if (convs instanceof Map) conv = convs.get(${JSON.stringify(String(convId))});
    else if (convs && typeof convs === 'object') conv = convs[${JSON.stringify(String(convId))}];
  } catch (e) {
    return { ok: false, reason: 'store error: ' + e.message };
  }
  if (!conv) return { ok: false, reason: 'conversation not loaded in store' };
  if (!conv.messages) return { ok: false, reason: 'conversation has no messages' };

  const values = conv.messages instanceof Map ? conv.messages.values() : Object.values(conv.messages);
  const items = [];
  for (const m of values) {
    if (!m || !m.descriptor) continue;
    const md = m.metadata || {};
    if (md.tombstone) continue;
    const mc = m.messageContent || {};
    let dec = { text: '', kind: 'unknown' };
    const c = mc.content;
    if (c && typeof c === 'object' && c.$case) {
      dec.kind = c.$case;
      if (c.$case === 'text') dec.text = (c.text && c.text.text) || '';
      else if (c.$case === 'snapReply' && c.snapReply && c.snapReply.replyContent && c.snapReply.replyContent.$case === 'replyText') {
        dec.kind = 'text';
        dec.text = (c.snapReply.replyContent.replyText && c.snapReply.replyContent.replyText.text) || '';
      }
    } else if (c && typeof c.length === 'number' && c.length > 0) {
      dec = decodeContent(c);
    }
    const q = mc.quotedMessage;
    items.push({
      id: idOf(m.descriptor.messageId),
      senderId: idOf(m.senderId),
      senderName: '',
      time: md.createdAt != null ? String(idOf(md.createdAt)) : '',
      text: dec.text,
      kind: dec.kind,
      quotedId: q ? (idOf(q.content && q.content.messageId) || idOf(q.messageId) || '') : '',
      quotedSenderId: q ? idOf(q.content && q.content.senderId) : '',
      via: 'store',
    });
  }
  items.sort((a, b) => Number(a.time || 0) - Number(b.time || 0));
  return { ok: true, via: 'store', items };
})()`;

class StoreReader {
  constructor(cdp) {
    this.cdp = cdp;
  }

  async readMessages(convId, { timeoutMs = 12000 } = {}) {
    const st = await this.cdp.evaluate(STORE_SCRIPT(convId), { timeoutMs });
    if (!st || !st.ok) {
      return { listFound: false, via: 'store', items: [], error: st && st.reason };
    }
    return {
      listFound: true,
      via: 'store',
      reactCount: 0,
      domCount: 0,
      items: (st.items || []).map((x) => ({ ...x })),
    };
  }
}

module.exports = { StoreReader, STORE_SCRIPT, idOf, decodeContent };
