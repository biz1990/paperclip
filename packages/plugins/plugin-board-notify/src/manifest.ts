import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

export const PLUGIN_ID = "paperclip.board-notify";

const secret = (title: string, description: string) => ({ type: "object", format: "secret-ref", title, description });

/**
 * Sends the board's approval requests and agent failures to the operator's
 * chat apps. Outbound only: decisions still happen in Paperclip.
 */
const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: "0.1.0",
  displayName: "Board notifications (Telegram, Zalo, Messenger)",
  description: "Sends approval requests and agent failures to Telegram, a Zalo Official Account, or a Facebook Page, with a link back to Paperclip.",
  author: "Paperclip",
  categories: ["connector"],
  capabilities: [
    "events.subscribe",
    "http.outbound",
    "secrets.read-ref",
    "approvals.read",
    "agents.read",
    "plugin.state.read",
    "plugin.state.write",
  ],
  entrypoints: {
    worker: "./dist/worker.js",
  },
  instanceConfigSchema: {
    type: "object",
    properties: {
      boardUrl: {
        type: "string",
        title: "Paperclip address",
        description: "The address you open Paperclip at, for links in messages. Example: https://paperclip.example.com or http://192.168.1.10:3100",
      },
      notifyApprovals: { type: "boolean", title: "Notify new approval requests", default: true },
      notifyAgentFailures: { type: "boolean", title: "Notify failed agent runs", default: true },
      sendTestOnSave: { type: "boolean", title: "Send a test message when settings are saved", default: true },

      telegramEnabled: { type: "boolean", title: "Telegram: on", default: false },
      telegramBotToken: secret("Telegram: bot token", "From @BotFather. Store it as a Paperclip secret."),
      telegramChatId: {
        type: "string",
        title: "Telegram: chat ID",
        description: "Your chat ID with the bot, or a group ID. Send /start to the bot first.",
      },

      zaloEnabled: { type: "boolean", title: "Zalo OA: on", default: false },
      zaloAppId: { type: "string", title: "Zalo OA: app ID", description: "From developers.zalo.me, the app linked to your Official Account." },
      zaloAppSecret: secret("Zalo OA: app secret key", "The app's secret key."),
      zaloRefreshToken: secret("Zalo OA: refresh token", "The OA refresh token. The plugin rotates it and keeps the newest one encrypted."),
      zaloUserId: {
        type: "string",
        title: "Zalo OA: your user ID",
        description: "Your user ID as seen by the OA. Zalo delivers only within 48 hours of your last message to the OA.",
      },

      messengerEnabled: { type: "boolean", title: "Messenger: on", default: false },
      messengerPageToken: secret("Messenger: Page access token", "A Page access token with pages_messaging."),
      messengerRecipientPsid: {
        type: "string",
        title: "Messenger: your Page-scoped ID (PSID)",
        description: "Meta delivers only within 24 hours of your last message to the Page.",
      },
      messengerGraphVersion: { type: "string", title: "Messenger: Graph API version", default: "v25.0" },
    },
  },
};

export default manifest;
