import type { EnvSecretRefBinding } from "@paperclipai/plugin-sdk";

export interface BoardNotifyConfig {
  boardUrl: string | null;
  notifyApprovals: boolean;
  notifyAgentFailures: boolean;
  sendTestOnSave: boolean;
  telegram: { botToken: EnvSecretRefBinding; chatId: string } | null;
  zalo: { appId: string; appSecret: EnvSecretRefBinding; refreshToken: EnvSecretRefBinding; userId: string } | null;
  messenger: { pageToken: EnvSecretRefBinding; recipientPsid: string; graphVersion: string } | null;
}

export function isSecretRef(value: unknown): value is EnvSecretRefBinding {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && (value as { type?: unknown }).type === "secret_ref"
    && typeof (value as { secretId?: unknown }).secretId === "string";
}

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

function httpUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? raw.replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}

/** A channel counts only when it is switched on and every field it needs is filled. */
export function parseConfig(raw: Record<string, unknown>): BoardNotifyConfig {
  const telegramToken = raw.telegramBotToken;
  const telegramChat = text(raw.telegramChatId);
  const zaloApp = text(raw.zaloAppId);
  const zaloUser = text(raw.zaloUserId);
  const pagePsid = text(raw.messengerRecipientPsid);
  return {
    boardUrl: httpUrl(raw.boardUrl),
    notifyApprovals: flag(raw.notifyApprovals, true),
    notifyAgentFailures: flag(raw.notifyAgentFailures, true),
    sendTestOnSave: flag(raw.sendTestOnSave, true),
    telegram: raw.telegramEnabled === true && isSecretRef(telegramToken) && telegramChat
      ? { botToken: telegramToken, chatId: telegramChat }
      : null,
    zalo: raw.zaloEnabled === true && zaloApp && zaloUser && isSecretRef(raw.zaloAppSecret) && isSecretRef(raw.zaloRefreshToken)
      ? { appId: zaloApp, appSecret: raw.zaloAppSecret, refreshToken: raw.zaloRefreshToken, userId: zaloUser }
      : null,
    messenger: raw.messengerEnabled === true && isSecretRef(raw.messengerPageToken) && pagePsid
      ? { pageToken: raw.messengerPageToken, recipientPsid: pagePsid, graphVersion: text(raw.messengerGraphVersion) ?? "v25.0" }
      : null,
  };
}

/** Problems a person can fix in the form, in plain words. */
export function configProblems(raw: Record<string, unknown>): string[] {
  const problems: string[] = [];
  if (raw.boardUrl && !httpUrl(raw.boardUrl)) problems.push("Paperclip address must start with http:// or https://.");
  if (raw.telegramEnabled === true && (!isSecretRef(raw.telegramBotToken) || !text(raw.telegramChatId))) {
    problems.push("Telegram is on but the bot token secret or the chat ID is missing.");
  }
  if (raw.zaloEnabled === true && (!text(raw.zaloAppId) || !text(raw.zaloUserId) || !isSecretRef(raw.zaloAppSecret) || !isSecretRef(raw.zaloRefreshToken))) {
    problems.push("Zalo OA is on but the app ID, app secret, refresh token, or user ID is missing.");
  }
  if (raw.messengerEnabled === true && (!isSecretRef(raw.messengerPageToken) || !text(raw.messengerRecipientPsid))) {
    problems.push("Messenger is on but the Page token secret or your PSID is missing.");
  }
  if (raw.messengerGraphVersion && !/^v\d+\.\d+$/.test(String(raw.messengerGraphVersion))) {
    problems.push("Messenger Graph API version looks like v25.0.");
  }
  return problems;
}
