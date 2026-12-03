'use strict';

// identity.js — Resolve bot self id and X M E E T id from the Snapchat store.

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

const IDENTITY_SCRIPT = `(async () => {
  let req;
  webpackChunk_snapchat_web_calling_app.push([[crypto.randomUUID()], {}, (x) => { req = x; }]);
  const s = req(68047).M.getState();
  const auth = s.auth || {};
  const userId = auth.userId;
  const selfId = idOf(userId);
  const messaging = s.messaging || {};
  const friends = (messaging.friendMap || messaging.friends || []).map((f) => ({
    id: idOf(f && f.id),
    username: f.username || f.display_name || '',
    display_name: f.display_name || f.username || '',
  }));
  return { selfId, friends, hasAuth: Boolean(auth.userId) };
})()`;

async function resolveIdentity(client, cfg = {}) {
  const st = await client.evaluate(IDENTITY_SCRIPT, { timeoutMs: 15000 });
  const selfId = cfg.selfId || (st && st.selfId) || '';
  let xmeetId = cfg.xmeetId || '';
  let xmeetRecord = null;

  if (st && st.friends) {
    const target = (cfg.xmeetUsername || 'xmeeteditzz').toLowerCase();
    xmeetRecord = st.friends.find((f) =>
      f.username.toLowerCase() === target ||
      f.display_name.toLowerCase().includes(target) ||
      f.id === target
    );
    if (xmeetRecord) xmeetId = xmeetRecord.id;
  }

  return {
    selfId,
    xmeetId,
    xmeetUsername: cfg.xmeetUsername || 'xmeeteditzz',
    xmeetRecord,
    friends: st ? st.friends : [],
  };
}

module.exports = { resolveIdentity, idOf };
