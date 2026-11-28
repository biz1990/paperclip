# @paperclipai/plugin-board-notify

Sends the board's approval requests and agent failures to Telegram, a Zalo Official Account, or a Facebook Page. Each message links back to Paperclip. Decisions still happen in Paperclip: this plugin never approves or rejects anything.

## What it sends

| Event | Message | Notes |
| --- | --- | --- |
| A new approval waits for the board (`approval.created`) | Type, title, key facts (cost and new date for change requests, the secret key for secret uses), requester, link | Only while it is still pending |
| An agent run fails (`agent.run.failed`) | Agent name, short error, link to the agent | At most one per agent every 30 minutes |
| Settings saved (optional) | A test message on every channel that is on | Turn off with "Send a test message when settings are saved" |

## Channel limits

| Channel | Delivery rule | Recommended use |
| --- | --- | --- |
| Telegram | No time window | Main channel |
| Zalo OA (consultation message) | Only within 48 hours of your last message or tap in the OA | Message the OA daily |
| Facebook Messenger (Page) | Only within 24 hours of your last message to the Page | Message the Page daily |

## Install

```bash
pnpm install
pnpm --filter @paperclipai/plugin-board-notify build
npx paperclipai plugin install ./packages/plugins/plugin-board-notify
```

Then open the plugin's settings in the company, store each token as a Paperclip secret, and pick it in the secret field.

## Telegram

1. Message @BotFather, send `/newbot`, and copy the token.
2. Send `/start` to your new bot.
3. Get your chat ID: open `https://api.telegram.org/bot<token>/getUpdates` once and read `message.chat.id`.
4. In the plugin settings: turn Telegram on, pick the token secret, enter the chat ID.

Telegram shows a button only for a public `https://` Paperclip address. For a LAN address, the link is in the message text.

## Zalo Official Account

1. Have a verified Zalo OA and an app at developers.zalo.me linked to it, with the OA messaging permission.
2. Get an OA refresh token through the OA's OAuth flow, and copy the app ID and app secret key.
3. Message your OA from your Zalo account, then find your user ID as the OA sees it (from the OA webhook event or the OA follower list API).
4. In the plugin settings: turn Zalo OA on, enter the app ID and your user ID, and pick the app secret and refresh token secrets.

Zalo rotates the refresh token on every refresh. The plugin keeps the newest one in plugin state, encrypted with a key derived from the app secret. If refreshing ever fails, paste a fresh refresh token into the secret.

## Facebook Messenger

1. Create a Meta app with Messenger, connect your Facebook Page, and create a Page access token with `pages_messaging`.
2. Message the Page from your Facebook account. Read your Page-scoped ID (PSID) from the webhook event or the Page's conversations.
3. In the plugin settings: turn Messenger on, pick the token secret, enter your PSID.

## Verify

```bash
pnpm --filter @paperclipai/plugin-board-notify typecheck
pnpm --filter @paperclipai/plugin-board-notify test
```
