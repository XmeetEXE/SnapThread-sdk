<!-- SnapThread README hero -->
<div align="center">

<img src="assets/snapthread-banner.svg" alt="SnapThread SDK" width="100%" />

<br />

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-111827?style=for-the-badge&logo=nodedotjs&logoColor=7CDA8A)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-111827?style=for-the-badge)](LICENSE)
[![Browser](https://img.shields.io/badge/Browser-Chrome%20%2F%20Chromium-111827?style=for-the-badge&logo=googlechrome&logoColor=F4B400)](https://www.google.com/chrome/)
[![Status](https://img.shields.io/badge/Status-Experimental-111827?style=for-the-badge)](#-limitations)

**A browser-driven Snapchat Web toolkit for Node.js.**

[Overview](#what-this-is--what-it-is-not) · [Architecture](#how-it-works) · [Install](#-installation) · [Quick start](#-quick-start) · [API](#-api-reference) · [Troubleshooting](#-troubleshooting)

</div>

---


Clean, standalone **Snapchat Web automation API** over **Chrome DevTools Protocol (CDP)**.

Read messages straight from Snapchat's own in-page Redux store (no DOM / React fiber scraping), send **plain** and **quote/slide** replies, and resolve user identities — all without touching Snapchat's private HTTP endpoints.

No AI, no Groq, no external dependencies — Node built-ins only. Use this library to build your own Snapchat Web tools.

> ⚠️ **Educational / personal use only.** Automating Snapchat Web may violate Snapchat's Terms of Service. Use at your own risk.

---

## What this is — and what it is NOT

**This is:** a small library that drives the real Snapchat Web page running in your own Chrome, through Chrome's debugging protocol. It reads from the page's own store and sends through the page's own send function — the same code the UI itself uses.

**This is NOT:** a raw HTTP API client. There is no replayable per-message HTTP request to send a message (see [Why no raw HTTP?](#why-no-raw-http) below). If you need a pure-HTTP client, this library is not it — and neither is anything else that claims to send messages without a browser, unless it re-implements Snapchat's full sync envelope.

---

## How it works

```
Your code → CDP (ws://127.0.0.1:9222) → Chrome tab (web.snapchat.com)
        → Runtime.evaluate(JS in the page)
        → Snapchat's own store / send functions
```

### 1. CDP connection (`src/cdp.js`)

Connects to an already-signed-in Chrome tab on `https://web.snapchat.com` via the debugging port (`--remote-debugging-port=9222`) and exposes `Runtime.evaluate` with timeout handling. Node built-ins only (`http` + native `WebSocket`).

### 2. Reading — the Redux store, not the DOM (`src/store.js`)

Snapchat Web's chat list is virtualized and its CSS classes are deploy hashes, so DOM scraping is fragile. Instead, this library grabs the webpack `require` function and reads the store directly:

```js
webpackChunk_snapchat_web_calling_app.push([[crypto.randomUUID()], {}, (x) => { req = x; }]);
const state = req(68047).M.getState();
const conv = state.messaging.conversations.get(convId); // or plain-object access
```

Messages live in `conv.messages`. Each message's `messageContent.content` is a protobuf byte array:

| Field | Meaning |
|-------|---------|
| field 2 | text |
| field 3 | media |
| field 4 | snap |

Text is field 1 inside the nested message. The library ships a tiny hand-written protobuf varint decoder (`decodeContent`) — no `protobufjs` dependency. Quoted/slide messages expose `quotedMessage` with the original sender + message ID.

### 3. Sending — the page's own send function (`src/sender.js`)

```js
await store.getState().messaging.sendTextMessage(convUuid, text, { messageId: BigInt(id) });
```

That is the same `sendTextMessage` the UI calls. The browser/WASM layer underneath does the actual network send — this library never builds the network request itself.

**The BigInt gotcha:** numeric message IDs **must** be passed as `BigInt`. Passing a string makes the native send queue hang forever (`onQueued` never resolves to `onSuccess`). Quote/slide replies pass the quoted message's ID as `messageId`.

### 4. Identity (`src/identity.js`)

Resolves your own user ID (`state.auth.userId`) and looks up a friend by username in the store's friend map — so a bot can tell its own messages apart from others'.

---

## Why no raw HTTP?

During the reverse-engineering behind this library, the send path was traced end-to-end:

- **No per-message HTTP request exists to replay.** Sends batch into a periodic `POST https://web.snapchat.com/graphene/web` sync envelope (~20s cadence, opaque nested protobuf, auth via the `x-snapchat-web-client-auth` header). There is no `Authorization` / `Cookie` header on the requests.
- **The send path is native/WASM-backed.** `store.messaging.sendTextMessage` → protobuf encode → `getConversationManager().sendMessageWithContent(...)`. The gRPC `CreateContentMessage` endpoint that older unofficial clients model **does not occur in the live bundle**.
- **DMs add another layer** (EEL encryption), and web sessions expire roughly every 45–60 minutes, so even a replayed envelope would need the full framing + auth lifecycle, not just a captured request.

Bottom line: the fastest reliable way to send is the in-page call this library uses. A raw-HTTP replay would be a large RE job with account-flag risk for ~1–2s of gain.

---

## 📦 Installation

```bash
git clone https://github.com/XmeetEXE/SnapThread-sdk.git
cd SnapThread-sdk
npm install
```

No runtime dependencies — uses Node built-ins (`http`, `fs`, `path`, `events`). WebSocket is native in Node 18+.

---

## 🚀 Quick Start

### 1. Start Chrome with remote debugging

```powershell
# Windows PowerShell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="C:\snap-chrome-profile"
```

Sign in to Snapchat Web (`https://web.snapchat.com`) in that Chrome window.

### 2. Use the library

```js
const { CDPClient } = require('./src/cdp');
const { StoreReader } = require('./src/store');
const { Sender } = require('./src/sender');
const { resolveIdentity } = require('./src/identity');

(async () => {
  const client = new CDPClient({ cdpUrl: 'http://127.0.0.1:9222' });
  await client.connect({ timeoutMs: 20000 });

  // Resolve who we are and who the other person is
  const ident = await resolveIdentity(client, {
    cdp: 'http://127.0.0.1:9222',
    convId: 'your-conversation-uuid',
    xmeetUsername: 'xmeeteditzz',
  });
  console.log('Self:', ident.selfId);

  // Read messages from Snapchat's store
  const reader = new StoreReader(client);
  const state = await reader.readMessages('your-conversation-uuid');
  console.log('Messages:', state.items.length);
  for (const m of state.items.slice(-5)) {
    console.log(`${m.sender} @ ${m.time}: ${m.text}`);
  }

  // Send a plain reply
  const sender = new Sender(client);
  await sender.sendText('your-conversation-uuid', 'Hello from SnapThread! 🙂');

  // Send a quote / slide reply (messageId sent as BigInt)
  await sender.sendText('your-conversation-uuid', 'Replying to your snap! 💔', '1064');

  client.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

Or run the bundled example (set `SNAP_CONV` to your conversation UUID first — see `.env.example`):

```bash
node examples/basic-usage.js
```

---

## 📖 API Reference

### `CDPClient`

Connects to Chrome's debugging port and exposes `Runtime.evaluate`.

```js
const client = new CDPClient({ cdpUrl: 'http://127.0.0.1:9222' });
await client.connect({ timeoutMs: 20000 });
const result = await client.evaluate('(async () => { return 1 + 1; })()', { timeoutMs: 10000 });
client.close();
```

**Methods:**
- `connect({ timeoutMs })` — connect to Chrome CDP websocket
- `evaluate(expression, { timeoutMs, awaitPromise })` — run JS in the page
- `close()` — close the connection
- `connected` — boolean getter

### `StoreReader`

Read messages from Snapchat's Redux store via `req(68047).M.getState().messaging.conversations[convId].messages`.

```js
const reader = new StoreReader(client);
const state = await reader.readMessages(convId, { timeoutMs: 12000 });
// { listFound: true, via: 'store', items: [...] }
```

Each item has:
| Field | Description |
|-------|-------------|
| `id` | Message ID (string/BigInt) |
| `senderId` | Sender's Snapchat ID |
| `senderName` | Sender's display name |
| `time` | Timestamp (string) |
| `text` | Decoded message text |
| `kind` | `text`, `media`, `snap`, `unknown` |
| `quotedId` | ID of quoted/slide message (if any) |
| `quotedSenderId` | Sender of the quoted message (if any) |
| `via` | Always `'store'` |

### `Sender`

Send plain or quoted/slide messages via Snapchat's store API.

> **Important:** Numeric message IDs must be sent as `BigInt`. Passing a string makes the native send queue forever (`onQueued` never resolves to `onSuccess`).

```js
const sender = new Sender(client);

// Plain reply
await sender.sendText(convId, 'Hello! 🙂');

// Quote / slide reply
await sender.sendText(convId, 'Replying to your snap! 💔', '1064');
```

`sendText(convId, text, quotedId, { timeoutMs })` returns `{ ok: true, quoted: id|null }`.

### `resolveIdentity`

Resolve the bot's self ID and a friend's ID from the store.

```js
const { resolveIdentity } = require('./src/identity');

const ident = await resolveIdentity(client, {
  cdp: 'http://127.0.0.1:9222',
  convId: 'your-conversation-uuid',
  xmeetUsername: 'xmeeteditzz',
  xmeetId: 'optional-known-id',
  selfId: 'optional-known-id',
});
// { selfId, xmeetId, xmeetUsername, xmeetRecord, friends: [...] }
```

---

## 🛠 Troubleshooting

| Problem | Likely cause / fix |
|---|---|
| `CDP: no tabs available` | Chrome isn't running with `--remote-debugging-port=9222`, or it was started before the flag was added. Restart Chrome with the flag. |
| `conversation not loaded in store` | Open the conversation once in the Snapchat Web UI so it loads into the store, then retry. |
| `sendTextMessage is unavailable` | The page hasn't finished loading, or Snapchat redeployed and the store module moved. Reload the tab and retry. |
| Send hangs forever | You passed a numeric message ID as a string instead of `BigInt` — see the BigInt note above. |
| Everything stops working after ~1 hour | The web session expired (roughly 45–60 min). Sign in again / refresh the session and reconnect. |
| Reads return stale messages | The tab's live channel can go stale. Reload the tab — the store re-syncs on load. |
| `req(68047)` throws | Snapchat redeployed with different webpack module IDs. The module number is a deploy artifact — find the new store module by inspecting the bundle. |

---

## 📁 Project Structure

```
snapthread-sdk/
├── src/
│   ├── index.js      # Main export (all modules)
│   ├── cdp.js        # Chrome DevTools Protocol client
│   ├── store.js      # Snapchat store reader (protobuf decode)
│   ├── sender.js     # Message sender (plain + quote, BigInt)
│   └── identity.js   # Self + friend id resolution
├── examples/
│   └── basic-usage.js
├── .env.example
├── .gitignore
├── LICENSE
├── package.json
└── README.md
```

---

## ⚠️ Limitations

- **Needs a live, signed-in Chrome tab.** No headless password login — Snapchat's login challenge blocks it. Sign in yourself in the debugged Chrome.
- **Sessions expire** after roughly 45–60 minutes; reconnect / re-sign-in when that happens.
- **Webpack module IDs (e.g. `68047`) are deploy artifacts** and can change when Snapchat ships a new web build. If the store read breaks after an update, the module ID is the first thing to re-check.
- **Snapchat may restrict accounts** for automation. Use on your own account, at your own risk.

---

## 📄 License

MIT. See [LICENSE](LICENSE).

---

## ⚠️ Disclaimer

Not affiliated with Snap Inc. or Snapchat. Automation may violate Snapchat's Terms of Service and could result in account restrictions. Use at your own risk.
