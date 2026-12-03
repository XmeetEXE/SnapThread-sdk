<!-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ -->
<div align="center">

<img src="assets/snapthread-banner.svg" alt="SnapThread SDK" width="100%" />

<br />

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-111827?style=for-the-badge&logo=nodedotjs&logoColor=7CDA8A)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-111827?style=for-the-badge)](LICENSE)
[![Runtime](https://img.shields.io/badge/Runtime-Chrome%20%2F%20Chromium-111827?style=for-the-badge&logo=googlechrome&logoColor=F4B400)](https://www.google.com/chrome/)
[![Status](https://img.shields.io/badge/Status-Experimental-111827?style=for-the-badge)](#limitations)

**A small Node.js toolkit for inspecting Snapchat Web through a locally controlled browser session.**

[Getting started](#-getting-started) · [How it works](#-how-it-works) · [API](#-api-at-a-glance) · [Contributing](#-development)

</div>

---

> [!IMPORTANT]
> **Unofficial community project.** SnapThread is not affiliated with, endorsed by, or supported by Snap Inc. It does not use an official Snapchat API. Browser internals can change at any time. Use only your own account and data you are authorized to access. Automated access may violate Snapchat's Terms. No spam, bulk messaging, or access to anyone else's private data.

## ✦ What is SnapThread?

SnapThread connects Node.js to a **local Chrome/Chromium tab** using the Chrome DevTools Protocol (CDP). It experiments with data already loaded by Snapchat Web instead of implementing a separate undocumented HTTP client.

| Module | What it handles |
|:--|:--|
| `CDPClient` | Finds the Snapchat Web tab and communicates with its page runtime |
| `StoreReader` | Reads conversation data exposed in the page's in-memory state |
| `Sender` | Invokes the page's messaging flow for an explicitly requested text |
| `resolveIdentity` | Attempts to identify the signed-in account and available friend records |

### Project principles

- **Local-first:** connects to a browser running on your machine.
- **Modular:** browser connection, state reading, and messaging are separate modules.
- **Read-only by default:** the included example will not send unless you opt in.
- **Experimental:** no promise of compatibility with future Snapchat Web releases.

## ◈ How it works

```text
┌──────────────────────┐
│  Node.js application │
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│   SnapThread SDK     │
│  CDP · Store · API   │
└──────────┬───────────┘
           │ WebSocket / CDP
           ▼
┌──────────────────────┐
│ Local Chrome session │
│   Snapchat Web tab   │
└──────────────────────┘
```

SnapThread evaluates page-side JavaScript in the selected tab. The exact state shape and internal modules are controlled by Snapchat, not by this project.

## ◉ Getting started

### Requirements

- Node.js **18+**
- Google Chrome or Chromium
- A browser session signed in to [Snapchat Web](https://web.snapchat.com)

### 01 · Install

```bash
git clone https://github.com/XmeetEXE/SnapThread-sdk.git
cd SnapThread-sdk
npm install
```

### 02 · Start a dedicated browser profile

Use a separate profile for development. Keep the debugging port local and never expose it to your network.

<details>
<summary><b>Windows · PowerShell</b></summary>

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\snapthread-chrome"
```

If Chrome is installed elsewhere, change the executable path.

</details>

<details>
<summary><b>macOS · Terminal</b></summary>

```bash
open -na "Google Chrome" --args --remote-debugging-port=9222 --user-data-dir="$HOME/snapthread-chrome"
```

</details>

<details>
<summary><b>Linux · Terminal</b></summary>

```bash
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/snapthread-chrome"
```

</details>

### 03 · Open Snapchat Web

1. Visit [web.snapchat.com](https://web.snapchat.com).
2. Sign in to your own account.
3. Open a conversation you are authorized to inspect.

### 04 · Run the read-only example

**PowerShell**
```powershell
$env:SNAP_CONV = "your-conversation-id"
npm run example
```

The example attempts identity resolution and prints a small selection of messages if the conversation data is present in the page store.

<details>
<summary><b>Optional · explicitly enable a single text send</b></summary>

Sending is disabled by default. Set the exact text you intend to send:

```powershell
$env:SNAP_SEND_TEXT = "Hello from SnapThread"
npm run example
```

Check the conversation in the browser to verify the result. Do not use this for bulk or unsolicited messages.

</details>

## ⌘ Use it in your project

```js
const {
  CDPClient,
  StoreReader,
  resolveIdentity,
} = require('snapthread-sdk');

async function main() {
  const client = new CDPClient({
    cdpUrl: 'http://127.0.0.1:9222',
  });

  try {
    await client.connect();

    const identity = await resolveIdentity(client);
    console.log('Account ID:', identity.selfId);

    const reader = new StoreReader(client);
    const conversation = await reader.readMessages('your-conversation-id');

    if (!conversation.listFound) {
      throw new Error(conversation.error || 'Conversation data not found');
    }

    console.log(conversation.items);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

## ⌗ API at a glance

<details>
<summary><b>CDPClient</b></summary>

Creates and manages a connection to a local Chrome page.

| Member | Description |
|:--|:--|
| `new CDPClient(options)` | Accepts `cdpUrl` and optional `tabUrlPredicate` |
| `connect({ timeoutMs })` | Finds a matching page target and opens its CDP WebSocket |
| `evaluate(expression, options)` | Evaluates page JavaScript and returns its by-value result |
| `waitFor(conditionExpr, options)` | Polls a page condition until true or timeout |
| `close()` | Closes the connection and rejects pending commands |
| `connected` | Reports whether the WebSocket is open |

By default, it looks for a page URL containing `web.snapchat.com`.

</details>

<details>
<summary><b>StoreReader</b></summary>

```js
const reader = new StoreReader(client);
const result = await reader.readMessages('your-conversation-id');

if (result.listFound) {
  console.log(result.items);
}
```

A message item may contain `id`, `senderId`, `senderName`, `time`, `text`, `kind`, `quotedId`, and `quotedSenderId`. Fields vary with the active page build and loaded state.

</details>

<details>
<summary><b>Sender</b></summary>

Sending is a deliberate action and depends on Snapchat's current internal implementation.

```js
const { Sender } = require('snapthread-sdk');
const sender = new Sender(client);

const result = await sender.sendText(
  'your-conversation-id',
  'Hello from SnapThread'
);

console.log(result);
```

A quoted reply can include a third argument containing the quoted message ID. A returned result does not guarantee delivery. Verify it in the browser.

</details>

<details>
<summary><b>resolveIdentity</b></summary>

```js
const identity = await resolveIdentity(client, {
  xmeetUsername: 'example-username',
});

console.log(identity.selfId);
console.log(identity.friends);
```

Optional configuration can include `selfId`, `xmeetId`, and `xmeetUsername`. Available friend records depend on the page's current store format.

</details>

## ⚒ Development

Run the local regression tests:

```bash
npm test
```

Tests cover helper behavior and generated page scripts. They do **not** replace testing with a real, signed-in Chrome session.

### Repository layout

```text
SnapThread-sdk/
├── src/
│   ├── cdp.js
│   ├── store.js
│   ├── sender.js
│   ├── identity.js
│   └── index.js
├── examples/
│   └── basic-usage.js
├── test/
│   └── core.test.js
├── assets/
│   └── snapthread-banner.svg
├── package.json
└── README.md
```

## ⚠ Limitations & security

- Snapchat Web internals, webpack module IDs, and store structures are undocumented and may change without notice.
- A signed-in Chrome session must already be running, and the conversation data must have loaded.
- Session expiry, browser updates, and server-side changes can interrupt operations.
- This is not a standalone API and does not guarantee message delivery.
- Compatibility has not been verified against every Snapchat Web release.
- Keep the debugging port bound to localhost.
- Never publish browser profiles, session cookies, tokens, or private conversation exports.

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

**SNAPTHREAD SDK**  
An experimental project by **[XMEET](https://github.com/XmeetEXE)**

<sub>Built for learning, experimentation, and responsible browser automation.</sub>

</div>
