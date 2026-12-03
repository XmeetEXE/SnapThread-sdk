'use strict';

// Resolve the signed-in user's ID and friend records from the page's store.
function idOf(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return String(value);
  if (typeof value === 'object') {
    if (typeof value.str === 'string') return value.str;
    if (value.value != null) return String(value.value);
    if (value.id != null) return idOf(value.id);
    if (value.userId != null) return idOf(value.userId);
    if (value.messageId != null) return idOf(value.messageId);
  }
  return '';
}

const IDENTITY_SCRIPT = `(async () => {
  const idOf = (value) => {
    if (value == null) return '';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return String(value);
    if (typeof value === 'object') {
      if (typeof value.str === 'string') return value.str;
      if (value.value != null) return String(value.value);
      if (value.id != null) return idOf(value.id);
      if (value.userId != null) return idOf(value.userId);
      if (value.messageId != null) return idOf(value.messageId);
    }
    return '';
  };

  let req;
  try {
    webpackChunk_snapchat_web_calling_app.push([[crypto.randomUUID()], {}, (runtime) => { req = runtime; }]);
    if (typeof req !== 'function') throw new Error('Webpack runtime was not exposed');
    const state = req(68047).M.getState();
    const auth = state.auth || {};
    const messaging = state.messaging || {};
    const source = messaging.friendMap || messaging.friends || [];
    let entries = [];

    if (source instanceof Map) entries = Array.from(source.entries());
    else if (Array.isArray(source)) entries = source.map((friend, index) => [index, friend]);
    else if (source && typeof source === 'object') entries = Object.entries(source);

    const friends = entries.map(([key, friend]) => ({
      id: idOf(friend && (friend.id || friend.userId)) || String(key || ''),
      username: String(friend && (friend.username || friend.user_name) || ''),
      display_name: String(friend && (friend.display_name || friend.displayName || friend.username) || '')
    })).filter((friend) => friend.id || friend.username || friend.display_name);

    return { selfId: idOf(auth.userId), friends, hasAuth: Boolean(auth.userId) };
  } catch (error) {
    return { ok: false, reason: error && error.message ? error.message : String(error), selfId: '', friends: [], hasAuth: false };
  }
})()`;

async function resolveIdentity(client, config = {}) {
  const state = await client.evaluate(IDENTITY_SCRIPT, { timeoutMs: 15000 });
  if (state && state.ok === false) throw new Error(`Identity lookup failed: ${state.reason}`);

  const selfId = config.selfId || (state && state.selfId) || '';
  let xmeetId = config.xmeetId || '';
  let xmeetRecord = null;

  if (state && Array.isArray(state.friends)) {
    const target = String(config.xmeetUsername || 'xmeeteditzz').toLowerCase();
    xmeetRecord = state.friends.find((friend) =>
      String(friend.username || '').toLowerCase() === target ||
      String(friend.display_name || '').toLowerCase().includes(target) ||
      String(friend.id || '').toLowerCase() === target
    ) || null;
    if (xmeetRecord && !config.xmeetId) xmeetId = xmeetRecord.id;
  }

  return {
    selfId,
    xmeetId,
    xmeetUsername: config.xmeetUsername || 'xmeeteditzz',
    xmeetRecord,
    friends: state && Array.isArray(state.friends) ? state.friends : [],
  };
}

module.exports = { resolveIdentity, idOf, IDENTITY_SCRIPT };
