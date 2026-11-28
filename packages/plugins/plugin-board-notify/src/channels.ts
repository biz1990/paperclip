/**
 * Senders for each chat channel. Each takes `fetch` so tests can fake the
 * provider, and returns a result instead of throwing for provider refusals,
 * so one failing channel never stops the others. Secret values are arguments
 * only: nothing here logs or stores them.
 */

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface NotificationMessage {
  /** Plain text, already in the board's language. */
  text: string;
  /** Where the board acts on it, when the board URL is known. */
  link?: { label: string; url: string } | null;
}

export interface SendResult {
  channel: "telegram" | "zalo" | "messenger";
  ok: boolean;
  /** A short reason without secret values, for logs and the test report. */
  detail?: string;
  /** Zalo: the access token was refused, so the caller may refresh and retry once. */
  tokenExpired?: boolean;
}

const TIMEOUT_MS = 10_000;

/** Telegram refuses URL buttons that point at local or private addresses. */
export function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".localhost")) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    if (host.startsWith("[")) return false;
    return true;
  } catch {
    return false;
  }
}

function withLink(message: NotificationMessage): string {
  return message.link ? `${message.text}\n\n${message.link.label}: ${message.link.url}` : message.text;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function sendTelegram(
  fetchImpl: FetchLike,
  input: { botToken: string; chatId: string; message: NotificationMessage },
): Promise<SendResult> {
  const button = input.message.link && isPublicHttpsUrl(input.message.link.url) ? input.message.link : null;
  const body: Record<string, unknown> = {
    chat_id: input.chatId,
    // A button carries the link when Telegram accepts it; otherwise the link stays in the text.
    text: button ? input.message.text : withLink(input.message),
    disable_web_page_preview: true,
  };
  if (button) body.reply_markup = { inline_keyboard: [[{ text: button.label, url: button.url }]] };
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${encodeURIComponent(input.botToken)}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = await readJson(response);
    if (response.ok && json.ok === true) return { channel: "telegram", ok: true };
    return { channel: "telegram", ok: false, detail: `Telegram ${response.status}: ${String(json.description ?? "refused")}` };
  } catch (error) {
    return { channel: "telegram", ok: false, detail: `Telegram unreachable: ${error instanceof Error ? error.name : "error"}` };
  }
}

/** Zalo error codes for an invalid or expired access token. */
const ZALO_TOKEN_ERRORS = new Set([-216, -124, -14002]);

/**
 * A consultation (customer service) message from a Zalo Official Account.
 * Zalo only delivers it within 48 hours of the person's last interaction
 * with the OA.
 */
export async function sendZalo(
  fetchImpl: FetchLike,
  input: { accessToken: string; userId: string; message: NotificationMessage },
): Promise<SendResult> {
  try {
    const response = await fetchImpl("https://openapi.zalo.me/v3.0/oa/message/cs", {
      method: "POST",
      headers: { "content-type": "application/json", access_token: input.accessToken },
      body: JSON.stringify({ recipient: { user_id: input.userId }, message: { text: withLink(input.message).slice(0, 2000) } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = await readJson(response);
    const code = typeof json.error === "number" ? json.error : response.ok ? 0 : response.status;
    if (code === 0) return { channel: "zalo", ok: true };
    return {
      channel: "zalo",
      ok: false,
      detail: `Zalo ${code}: ${String(json.message ?? "refused")}`,
      tokenExpired: ZALO_TOKEN_ERRORS.has(code),
    };
  } catch (error) {
    return { channel: "zalo", ok: false, detail: `Zalo unreachable: ${error instanceof Error ? error.name : "error"}` };
  }
}

export interface ZaloTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

/** Zalo refresh tokens are single use: every refresh returns a new one. */
export async function refreshZaloTokens(
  fetchImpl: FetchLike,
  input: { appId: string; appSecret: string; refreshToken: string; now?: number },
): Promise<ZaloTokens> {
  const response = await fetchImpl("https://oauth.zaloapp.com/v4/oa/access_token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", secret_key: input.appSecret },
    body: new URLSearchParams({
      refresh_token: input.refreshToken,
      app_id: input.appId,
      grant_type: "refresh_token",
    }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = await readJson(response);
  const accessToken = typeof json.access_token === "string" ? json.access_token : "";
  const refreshToken = typeof json.refresh_token === "string" ? json.refresh_token : "";
  if (!accessToken || !refreshToken) {
    throw new Error(`Zalo token refresh failed: ${String(json.error_name ?? json.message ?? json.error ?? response.status)}`);
  }
  const expiresIn = Number(json.expires_in ?? 3600);
  return { accessToken, refreshToken, expiresAt: (input.now ?? Date.now()) + Math.max(60, expiresIn) * 1000 };
}

/**
 * Facebook Messenger from a Page. Meta delivers it only within 24 hours of
 * the person's last message to the Page.
 */
export async function sendMessenger(
  fetchImpl: FetchLike,
  input: { pageAccessToken: string; recipientPsid: string; graphApiVersion: string; message: NotificationMessage },
): Promise<SendResult> {
  const version = /^v\d+\.\d+$/.test(input.graphApiVersion) ? input.graphApiVersion : "v25.0";
  try {
    const response = await fetchImpl(`https://graph.facebook.com/${version}/me/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${input.pageAccessToken}` },
      body: JSON.stringify({
        recipient: { id: input.recipientPsid },
        messaging_type: "UPDATE",
        message: { text: withLink(input.message).slice(0, 2000) },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = await readJson(response);
    if (response.ok && typeof json.message_id === "string") return { channel: "messenger", ok: true };
    const error = (json.error ?? {}) as Record<string, unknown>;
    return { channel: "messenger", ok: false, detail: `Messenger ${String(error.code ?? response.status)}: ${String(error.message ?? "refused")}` };
  } catch (error) {
    return { channel: "messenger", ok: false, detail: `Messenger unreachable: ${error instanceof Error ? error.name : "error"}` };
  }
}
