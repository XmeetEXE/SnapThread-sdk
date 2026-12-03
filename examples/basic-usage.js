#!/usr/bin/env node
'use strict';

/**
 * examples/basic-usage.js
 *
 * Demonstrates using Snapchat-API as a library:
 *   - Connect to Chrome CDP
 *   - Resolve identity (self + X M E E T)
 *   - Read messages from store
 *   - Send plain + quoted replies
 */

const { CDPClient } = require('../src/cdp');
const { StoreReader } = require('../src/store');
const { Sender } = require('../src/sender');
const { resolveIdentity } = require('../src/identity');

(async () => {
  const CONV_ID = process.env.SNAP_CONV || 'your-conversation-uuid';
  const CDP_URL = process.env.SNAP_CDP || 'http://127.0.0.1:9222';

  console.log('[Example] Connecting to CDP...');
  const client = new CDPClient({ cdpUrl: CDP_URL });
  await client.connect({ timeoutMs: 20000 });
  console.log('[Example] Connected.');

  console.log('[Example] Resolving identity...');
  const ident = await resolveIdentity(client, {
    cdp: CDP_URL,
    convId: CONV_ID,
    xmeetUsername: process.env.SNAP_XMEET_USERNAME || 'xmeeteditzz',
  });
  console.log('[Example] Identity:', {
    self: ident.selfId,
    xmeet: ident.xmeetId,
    friends: ident.friends.length,
  });

  const reader = new StoreReader(client);
  const sender = new Sender(client);

  console.log('[Example] Reading messages...');
  const state = await reader.readMessages(CONV_ID);
  console.log('[Example] Messages:', state.items.length, 'via:', state.via);

  const last5 = state.items.slice(-5);
  for (const m of last5) {
    console.log(`   ${m.sender} | ${m.kind} | ${m.text.slice(0, 60)}`);
  }

  // Example: send a plain reply (uncomment to actually send)
  /*
  const res = await sender.sendText(CONV_ID, 'Hello from Snapchat-API! 🙂', null);
  console.log('[Example] Send result:', res);
  */

  // Example: send a quoted reply (uncomment to actually send)
  /*
  const res2 = await sender.sendText(CONV_ID, 'Replying to your snap! 💔', '1064');
  console.log('[Example] Quote send result:', res2);
  */

  client.close();
  console.log('[Example] Done.');
})().catch((err) => {
  console.error('[Example] Error:', err.message);
  process.exit(1);
});
