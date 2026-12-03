# SnapThread SDK

A small Node.js library for experimenting with Snapchat Web in a locally controlled Chrome session through the Chrome DevTools Protocol (CDP).

It can read conversation data from the page's in-memory store, resolve the signed-in account ID, and send a text message through the page's own messaging function. Snapchat does not provide this as a supported public API. Internal module names and store shapes can change without notice.

> **Important:** Use only with an account and conversations you are authorized to access. Automation may violate Snapchat's Terms and can lead to account restrictions. This project is unofficial and is not affiliated with Snap Inc.

## Requirements

- Node.js 18 or newer
- Chrome or Chromium
- A Chrome tab where you have signed in to Snapchat Web
- A local Chrome debugging endpoint

## Install

```bash
git clone https://github.com/XmeetEXE/SnapThread-sdk.git
cd SnapThread-sdk
npm install
```

The SDK uses the `ws` package for its WebSocket connection.

## Start Chrome

Use a separate browser profile for debugging. Do not expose the debugging port to your network or use your everyday browser profile.

Windows PowerShell example:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\snapthread-chrome"
```

Sign in to https://web.snapchat.com in that Chrome window and open the conversation you intend to inspect.

## Read messages

Set your conversation ID and run the example:

```powershell
$env:SNAP_CONV = "your-conversation-id"
npm run example
```

The example is read-only by default. To explicitly send one text message, set `SNAP_SEND_TEXT`:

```powershell
$env:SNAP_SEND_TEXT = "Hello from SnapThread"
npm run example
```

Only run the send example when you intend to send that exact message.

## Library usage

```js
const { CDPClient, StoreReader, Sender, resolveIdentity } = require('snapthread-sdk');

async function main() {
  const client = new CDPClient({
    cdpUrl: 'http://127.0.0.1:9222',
  });

  try {
    await client.connect();

    const identity = await resolveIdentity(client);
    console.log('Signed-in user ID:', identity.selfId);

    const reader = new StoreReader(client);
    const result = await reader.readMessages('your-conversation-id');

    if (!result.listFound) {
      throw new Error(result.error || 'Conversation was not available');
    }

    console.log(result.items);

    // Sending is an explicit action. Uncomment only when intended.
    // const sender = new Sender(client);
    // await sender.sendText('your-conversation-id', 'Hello!');
  } finally {
    client.close();
  }
}

main().catch(console.error);
```

## API

### `CDPClient`

- `connect({ timeoutMs })`: connect to a matching page target in Chrome.
- `evaluate(expression, { timeoutMs, awaitPromise })`: evaluate JavaScript in that page and return its by-value result.
- `waitFor(conditionExpr, { intervalMs, timeoutMs })`: poll a page-side condition.
- `close()`: close the WebSocket and reject pending commands.
- `connected`: whether the page connection is currently open.

By default, the client selects a page whose URL contains `web.snapchat.com`. You can provide a custom `tabUrlPredicate` if you intentionally need a different page.

### `StoreReader`

`readMessages(conversationId, { timeoutMs })` returns an object with `listFound`, `via`, `items`, and an optional `error`.

Each returned message may include `id`, `senderId`, `senderName`, `time`, `text`, `kind`, `quotedId`, and `quotedSenderId`. Some fields may be empty because the page's internal store does not always contain display names.

### `Sender`

`sendText(conversationId, text, quotedMessageId, { timeoutMs })` sends a text message. Pass no quoted ID for a normal message. Numeric quoted IDs are converted to `BigInt` inside the page.

Sending is not a guaranteed or supported Snapchat integration. Check the result and the actual conversation in the browser.

### `resolveIdentity`

`resolveIdentity(client, { selfId, xmeetId, xmeetUsername })` returns the signed-in account ID and friend records when available. Friend-store formats may vary between Snapchat Web builds.

## Development

```bash
npm test
```

The automated tests cover local helper behavior and script construction. They do not replace an integration test against a live Chrome session.

## Known limitations

- Requires a running, signed-in Chrome page. It is not a standalone Snapchat API client.
- Snapchat's internal webpack module IDs and state structure can change at any time.
- Conversation data must already be loaded in the page's store.
- Session expiry, network state, and Snapchat-side changes can interrupt operations.
- Automated access or messaging may violate Snapchat's Terms and may result in account restrictions.

## License

MIT. See [LICENSE](LICENSE).
