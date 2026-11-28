import { describe, expect, it, vi } from "vitest";
import { isPublicHttpsUrl, refreshZaloTokens, sendMessenger, sendTelegram, sendZalo } from "../src/channels.js";
import { approvalMessage, runFailedMessage } from "../src/messages.js";
import { open, seal } from "../src/token-box.js";
import { configProblems, parseConfig } from "../src/config.js";

const ref = (secretId: string) => ({ type: "secret_ref" as const, secretId });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("channels", () => {
  it("sends Telegram with a button only for a public https link", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { ok: true }));
    await sendTelegram(fetchImpl, { botToken: "123:abc", chatId: "42", message: { text: "Hi", link: { label: "Open", url: "https://board.example.com/approvals/1" } } });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/bot123%3Aabc/sendMessage");
    expect(JSON.parse(String(init.body))).toMatchObject({ chat_id: "42", text: "Hi", reply_markup: { inline_keyboard: [[{ text: "Open", url: "https://board.example.com/approvals/1" }]] } });

    await sendTelegram(fetchImpl, { botToken: "t", chatId: "42", message: { text: "Hi", link: { label: "Open", url: "http://192.168.1.10:3100/approvals/1" } } });
    const body = JSON.parse(String((fetchImpl.mock.calls[1] as unknown as [string, RequestInit])[1].body));
    expect(body.reply_markup).toBeUndefined();
    expect(body.text).toContain("http://192.168.1.10:3100/approvals/1");
  });

  it("reports a Telegram refusal without throwing", async () => {
    const result = await sendTelegram(async () => reply(400, { ok: false, description: "chat not found" }), { botToken: "t", chatId: "1", message: { text: "x" } });
    expect(result).toEqual({ channel: "telegram", ok: false, detail: "Telegram 400: chat not found" });
  });

  it("sends a Zalo consultation message and flags an expired token", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { error: 0, data: { message_id: "m1" } }));
    expect(await sendZalo(fetchImpl, { accessToken: "AT", userId: "u1", message: { text: "Hi" } })).toEqual({ channel: "zalo", ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openapi.zalo.me/v3.0/oa/message/cs");
    expect((init.headers as Record<string, string>).access_token).toBe("AT");
    expect(JSON.parse(String(init.body))).toEqual({ recipient: { user_id: "u1" }, message: { text: "Hi" } });

    const expired = await sendZalo(async () => reply(200, { error: -216, message: "Access token is invalid" }), { accessToken: "old", userId: "u1", message: { text: "Hi" } });
    expect(expired).toMatchObject({ ok: false, tokenExpired: true });
  });

  it("refreshes Zalo tokens and returns the rotated refresh token", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { access_token: "AT2", refresh_token: "RT2", expires_in: "90000" }));
    const tokens = await refreshZaloTokens(fetchImpl, { appId: "app", appSecret: "sec", refreshToken: "RT1", now: 1_000 });
    expect(tokens).toEqual({ accessToken: "AT2", refreshToken: "RT2", expiresAt: 1_000 + 90_000_000 });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).secret_key).toBe("sec");
    expect(String(init.body)).toBe("refresh_token=RT1&app_id=app&grant_type=refresh_token");
    await expect(refreshZaloTokens(async () => reply(200, { error: -14014, error_name: "Invalid refresh token" }), { appId: "a", appSecret: "s", refreshToken: "x" }))
      .rejects.toThrow(/Invalid refresh token/);
  });

  it("sends Messenger with the token in a header, not the URL", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { recipient_id: "p1", message_id: "mid" }));
    expect(await sendMessenger(fetchImpl, { pageAccessToken: "PT", recipientPsid: "p1", graphApiVersion: "v25.0", message: { text: "Hi" } }))
      .toEqual({ channel: "messenger", ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v25.0/me/messages");
    expect(url).not.toContain("PT");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer PT");
    const failed = await sendMessenger(async () => reply(400, { error: { code: 10, message: "outside the allowed window" } }), { pageAccessToken: "PT", recipientPsid: "p1", graphApiVersion: "bad", message: { text: "x" } });
    expect(failed).toEqual({ channel: "messenger", ok: false, detail: "Messenger 10: outside the allowed window" });
  });

  it("recognizes public https links", () => {
    expect(isPublicHttpsUrl("https://board.example.com")).toBe(true);
    expect(isPublicHttpsUrl("http://board.example.com")).toBe(false);
    expect(isPublicHttpsUrl("https://localhost:3100")).toBe(false);
    expect(isPublicHttpsUrl("https://10.0.0.5")).toBe(false);
    expect(isPublicHttpsUrl("https://172.20.1.1")).toBe(false);
  });
});

describe("token box", () => {
  it("round-trips only with the same app secret", () => {
    const box = seal({ refreshToken: "RT" }, "secret-a");
    expect(JSON.stringify(box)).not.toContain("RT\"");
    expect(open(box, "secret-a")).toEqual({ refreshToken: "RT" });
    expect(open(box, "secret-b")).toBeNull();
    expect(open(null, "secret-a")).toBeNull();
  });
});

describe("messages and config", () => {
  it("writes an approval message with its link and no payload secrets", () => {
    const message = approvalMessage({
      approvalId: "ap-1",
      type: "change_request",
      payload: { title: "Add Zalo login", costCents: 400000000, currency: "VND", proposedDueDate: "2026-12-22" },
      requesterName: "Change Manager",
      boardUrl: "http://192.168.1.10:3100/",
    });
    expect(message.text).toContain("[Cần duyệt] Khách yêu cầu thay đổi");
    expect(message.text).toContain("Add Zalo login");
    expect(message.text).toContain("4.000.000 VND");
    expect(message.text).toContain("Hạn mới: 2026-12-22");
    expect(message.link).toEqual({ label: "Mở để duyệt", url: "http://192.168.1.10:3100/approvals/ap-1" });

    const failed = runFailedMessage({ agentId: "a1", agentName: "Dev", error: "x".repeat(400), errorCode: null, boardUrl: null });
    expect(failed.text.length).toBeLessThan(260);
    expect(failed.link).toBeNull();
  });

  it("turns on a channel only when every field it needs is filled", () => {
    const config = parseConfig({
      boardUrl: "https://board.example.com/",
      telegramEnabled: true, telegramBotToken: ref("s1"), telegramChatId: "42",
      zaloEnabled: true, zaloAppId: "app", zaloAppSecret: ref("s2"), zaloUserId: "u1",
      messengerEnabled: false, messengerPageToken: ref("s3"), messengerRecipientPsid: "p1",
    });
    expect(config.boardUrl).toBe("https://board.example.com");
    expect(config.telegram).toEqual({ botToken: ref("s1"), chatId: "42" });
    expect(config.zalo).toBeNull();
    expect(config.messenger).toBeNull();
    expect(configProblems({ zaloEnabled: true, zaloAppId: "app" })).toEqual([
      "Zalo OA is on but the app ID, app secret, refresh token, or user ID is missing.",
    ]);
    expect(configProblems({ boardUrl: "board.local" })).toEqual(["Paperclip address must start with http:// or https://."]);
  });
});
