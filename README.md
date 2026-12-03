<div align="center">

# SnapThread SDK

**A browser-side Snapchat Web research toolkit for Node.js.**

Built around Chrome DevTools Protocol, page-state inspection, and a small modular API.

<br />

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)
![Platform](https://img.shields.io/badge/Platform-Chrome%20%7C%20Chromium-orange?style=flat-square)
![Status](https://img.shields.io/badge/Project-Experimental-purple?style=flat-square)

[Overview](#overview) · [Installation](#installation) · [Quick start](#quick-start) · [API](#api) · [Limitations](#limitations)

</div>

---

## Overview

SnapThread is an **unofficial Node.js SDK** for experimenting with Snapchat Web from a locally controlled Chrome session.

Instead of making direct Snapchat HTTP requests, it connects to a Chrome page through the **Chrome DevTools Protocol (CDP)** and interacts with data already available to that page.

### What it does

| Module | Purpose |
| --- | --- |
| `CDPClient` | Connects to a matching Chrome page and evaluates page-side JavaScript. |
| `StoreReader` | Reads conversation data exposed in the page's in-memory state. |
| `Sender` | Calls the page's own messaging flow to send an explicitly requested text message. |
| `resolveIdentity` | Attempts to resolve the signed-in account and available friend records. |

### Design principles

- **Browser-driven:** Works through a local Chrome debugging session.
- **Modular:** CDP, store reading, sending, and identity logic are separated.
- **Inspectable:** Uses the page's runtime rather than a separate undocumented HTTP client.
- **Explicit:** The included example is read-only unless you deliberately opt in to sending.

> [!WARNING]
> SnapThread is an independent, experimental project. It is **not affiliated with, endorsed by, or supported by Snap Inc.** It does not use an official Snapchat API. Use it only with your own account and data you are authorized to access. Automated access may violate Snapchat's Terms and may result in account restrictions. Do not use it for spam, unsolicited messaging, or accessing another person's account or private data.

---

## Installation

### Requirements

- Node.js **18 or newer**
- Google Chrome or Chromium
- A local browser session signed in to [Snapchat Web](https://web.snapchat.com)

### Get the project

```bash
git clone https://github.com/XmeetEXE/SnapThread-sdk.git
cd SnapThread-sdk
npm install
```

SnapThread uses the `ws` package for its CDP WebSocket connection.

---

## Quick start

### 1. Launch a separate Chrome profile

Use a dedicated profile for development. Keep the debugging port local and do not expose it to your network.

**Windows PowerShell**

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\snapthread-chrome"
```

If Chrome is installed elsewhere, update the executable path.

### 2. Open Snapchat Web

In the Chrome window launched above:

1. Visit [web.snapchat.com](https://web.snapchat.com).
2. Sign in to your own account.
3. Open the conversation you are authorized to inspect.

### 3. Run the read-only example

```powershell
$env:SNAP_CONV = "your-conversation-id"
npm run example
```

The example connects to the open page, attempts identity resolution, and prints a small selection of messages if the conversation data is available in the page store.

### 4. Optional: explicitly send one message

Sending is **off by default**. To opt in, set the exact message you intend to send:

```powershell
$env:SNAP_SEND_TEXT = "Hello from SnapThread"
npm run example
```

Review the conversation in Chrome to confirm the result. Do not use this for bulk or unsolicited messaging.

---

## Usage as a library

The package exports its main modules from the root entry point:

```js
const {
  CDPClient,
  StoreReader,
  Sender,
  resolveIdentity,
} = require('snapthread-sdk');

async function main() {
  const client = new CDPClient({
    cdpUrl: 'http://127.0.0.1:9222',
  });

  try {
    await client.connect();

    const identity = await resolveIdentity(client);
    console.log('Signed-in account ID:', identity.selfId);

    const reader = new StoreReader(client);
    const result = await reader.readMessages('your-conversation-id');

    if (!result.listFound) {
      throw new Error(result.error || 'Conversation data was not found');
    }

    console.log(result.items);

    // Sending is a separate, intentional action.
    // const sender = new Sender(client);
    // await sender.sendText('your-conversation-id', 'Hello!');
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

---

## API reference

### `CDPClient`

Creates and manages the connection to a local Chrome page.

| Member | Description |
| --- | --- |
| `new CDPClient(options)` | Creates a client. Accepts `cdpUrl` and optional `tabUrlPredicate`. |
| `connect({ timeoutMs })` | Finds a matching page target and opens its CDP WebSocket. |
| `evaluate(expression, options)` | Evaluates JavaScript in the page and returns its by-value result. |
| `waitFor(conditionExpr, options)` | Polls a page-side condition until it becomes true or times out. |
| `close()` | Closes the connection and rejects pending commands. |
| `connected` | Indicates whether the WebSocket connection is open. |

By default, the client looks for a page URL containing `web.snapchat.com`. A custom `tabUrlPredicate` can be supplied when a different page target is intentionally required.

### `StoreReader`

Reads messages from conversation data already available in the page's in-memory store.

```js
const reader = new StoreReader(client);
const result = await reader.readMessages('your-conversation-id');

if (result.listFound) {
  console.log(result.items);
}
```

A message item may contain:

- `id`
- `senderId`
- `senderName`
- `time`
- `text`
- `kind`
- `quotedId`
- `quotedSenderId`

Some fields may be missing or empty depending on the current Snapchat Web build and what data has loaded.

### `Sender`

Sends a text message through the page's own messaging flow.

```js
const sender = new Sender(client);
const result = await sender.sendText(
  'your-conversation-id',
  'Hello from SnapThread'
);

console.log(result);
```

The optional third argument is a quoted message ID:

```js
await sender.sendText(
  'your-conversation-id',
  'Replying to this message',
  'quoted-message-id'
);
```

Sending depends on Snapchat's current internal implementation. A returned result is not a guarantee of delivery; verify the conversation in the browser.

### `resolveIdentity`

Attempts to retrieve the signed-in account ID and friend records:

```js
const identity = await resolveIdentity(client, {
  xmeetUsername: 'example-username',
});

console.log(identity.selfId);
console.log(identity.friends);
```

The optional configuration can include `selfId`, `xmeetId`, and `xmeetUsername`. Friend records depend on the store format available in the current page session.

---

## Development

Run the local test suite:

```bash
npm test
```

The tests cover helper behavior and generated page scripts. They are not a substitute for testing against a real, signed-in Chrome session.

### Project structure

```text
SnapThread-sdk/
├── src/
│   ├── cdp.js          # Chrome DevTools Protocol client
│   ├── store.js        # Conversation state reader
│   ├── sender.js       # Page-side message sender
│   ├── identity.js     # Account and friend lookup
│   └── index.js        # Public exports
├── examples/
│   └── basic-usage.js  # Read-only by default example
├── test/
│   └── core.test.js    # Core regression tests
├── package.json
└── README.md
```

---

## Limitations

SnapThread depends on undocumented implementation details of Snapchat Web. Expect breakage.

- A signed-in Chrome session must already be running.
- The conversation must be loaded in the page before its data can be read.
- Internal webpack module IDs and store structures can change without notice.
- Session expiry, browser changes, and server-side changes can interrupt operations.
- The project is not a standalone API and does not provide guaranteed message delivery.
- Compatibility has not been verified against every Snapchat Web release.

## Security notes

- Use a separate Chrome profile for development.
- Keep Chrome's remote debugging port bound to your local machine.
- Never publish browser profile data, session cookies, tokens, or private conversation exports.
- Do not use this project to access accounts or conversations without permission.

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

**SnapThread SDK** · An experimental project by [XMEET](https://github.com/XmeetEXE)

<sub>Built for learning, experimentation, and responsible browser automation.</sub>

</div>
