#!/usr/bin/env node
'use strict';

const { CDPClient, StoreReader, Sender, resolveIdentity } = require('../src');

(async () => {
  const conversationId = process.env.SNAP_CONV;
  const cdpUrl = process.env.SNAP_CDP || 'http://127.0.0.1:9222';

  if (!conversationId) {
    throw new Error('Set SNAP_CONV to a conversation ID before running this example.');
  }

  const client = new CDPClient({ cdpUrl });
  try {
    console.log('[SnapThread] Connecting to an open Snapchat Web tab...');
    await client.connect();
    console.log('[SnapThread] Connected.');

    const identity = await resolveIdentity(client, {
      xmeetUsername: process.env.SNAP_XMEET_USERNAME || 'xmeeteditzz',
    });
    console.log('[SnapThread] Identity:', {
      selfId: identity.selfId || '(not available)',
      matchedFriend: identity.xmeetRecord ? identity.xmeetRecord.username : '(not found)',
      friendCount: identity.friends.length,
    });

    const reader = new StoreReader(client);
    const state = await reader.readMessages(conversationId);
    if (!state.listFound) throw new Error(state.error || 'Could not read this conversation.');

    console.log(`[SnapThread] Read ${state.items.length} messages.`);
    for (const message of state.items.slice(-5)) {
      console.log(`  ${message.senderName || message.senderId || 'Unknown'} | ${message.kind} | ${message.text.slice(0, 60)}`);
    }

    // Sending is deliberately opt-in. Set SNAP_SEND_TEXT to send one message.
    if (process.env.SNAP_SEND_TEXT) {
      const sender = new Sender(client);
      const result = await sender.sendText(conversationId, process.env.SNAP_SEND_TEXT);
      console.log('[SnapThread] Send result:', result);
    } else {
      console.log('[SnapThread] Read-only example. Set SNAP_SEND_TEXT to explicitly send one message.');
    }
  } finally {
    client.close();
  }
})().catch((error) => {
  console.error('[SnapThread] Error:', error.message);
  process.exitCode = 1;
});
