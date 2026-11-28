import { definePlugin, runWorker, type PluginContext, type PluginEvent } from "@paperclipai/plugin-sdk";
import {
  refreshZaloTokens,
  sendMessenger,
  sendTelegram,
  sendZalo,
  type FetchLike,
  type NotificationMessage,
  type SendResult,
  type ZaloTokens,
} from "./channels.js";
import { configProblems, parseConfig, type BoardNotifyConfig } from "./config.js";
import { approvalMessage, runFailedMessage, testMessage } from "./messages.js";
import { open, seal } from "./token-box.js";

/** One failure message per agent in this window, so a crash loop does not flood the phone. */
export const FAILURE_QUIET_MS = 30 * 60 * 1000;
const ZALO_REFRESH_MARGIN_MS = 5 * 60 * 1000;

let context: PluginContext | null = null;

function fetchFor(ctx: PluginContext): FetchLike {
  return (url, init) => ctx.http.fetch(url, init);
}

const zaloStateKey = (companyId: string) => ({ scopeKind: "company" as const, scopeId: companyId, stateKey: "zalo-tokens" });

async function zaloAccessToken(
  ctx: PluginContext,
  companyId: string,
  zalo: NonNullable<BoardNotifyConfig["zalo"]>,
  options: { force?: boolean } = {},
): Promise<string> {
  const appSecret = await ctx.secrets.resolve(zalo.appSecret, { companyId, configPath: "zaloAppSecret" });
  const stored = open<ZaloTokens>(await ctx.state.get(zaloStateKey(companyId)), appSecret);
  if (!options.force && stored && stored.expiresAt - Date.now() > ZALO_REFRESH_MARGIN_MS) return stored.accessToken;
  const fetchImpl = fetchFor(ctx);
  let tokens: ZaloTokens;
  try {
    if (!stored) throw new Error("no stored refresh token");
    tokens = await refreshZaloTokens(fetchImpl, { appId: zalo.appId, appSecret, refreshToken: stored.refreshToken });
  } catch {
    // The configured secret is the fallback: the operator pastes a fresh refresh token there.
    const configured = await ctx.secrets.resolve(zalo.refreshToken, { companyId, configPath: "zaloRefreshToken" });
    tokens = await refreshZaloTokens(fetchImpl, { appId: zalo.appId, appSecret, refreshToken: configured });
  }
  await ctx.state.set(zaloStateKey(companyId), seal(tokens, appSecret));
  return tokens.accessToken;
}

async function deliverZalo(
  ctx: PluginContext,
  companyId: string,
  zalo: NonNullable<BoardNotifyConfig["zalo"]>,
  message: NotificationMessage,
): Promise<SendResult> {
  const fetchImpl = fetchFor(ctx);
  try {
    const first = await sendZalo(fetchImpl, { accessToken: await zaloAccessToken(ctx, companyId, zalo), userId: zalo.userId, message });
    if (first.ok || !first.tokenExpired) return first;
    return await sendZalo(fetchImpl, {
      accessToken: await zaloAccessToken(ctx, companyId, zalo, { force: true }),
      userId: zalo.userId,
      message,
    });
  } catch (error) {
    return { channel: "zalo", ok: false, detail: error instanceof Error ? error.message : "Zalo token unavailable" };
  }
}

/** Sends to every configured channel; one failing channel never stops the others. */
export async function deliver(
  ctx: PluginContext,
  companyId: string,
  config: BoardNotifyConfig,
  message: NotificationMessage,
): Promise<SendResult[]> {
  const fetchImpl = fetchFor(ctx);
  const sends: Array<Promise<SendResult>> = [];
  if (config.telegram) {
    const telegram = config.telegram;
    sends.push((async () => sendTelegram(fetchImpl, {
      botToken: await ctx.secrets.resolve(telegram.botToken, { companyId, configPath: "telegramBotToken" }),
      chatId: telegram.chatId,
      message,
    }))().catch((error: unknown) => ({ channel: "telegram" as const, ok: false, detail: error instanceof Error ? error.message : "failed" })));
  }
  if (config.zalo) sends.push(deliverZalo(ctx, companyId, config.zalo, message));
  if (config.messenger) {
    const messenger = config.messenger;
    sends.push((async () => sendMessenger(fetchImpl, {
      pageAccessToken: await ctx.secrets.resolve(messenger.pageToken, { companyId, configPath: "messengerPageToken" }),
      recipientPsid: messenger.recipientPsid,
      graphApiVersion: messenger.graphVersion,
      message,
    }))().catch((error: unknown) => ({ channel: "messenger" as const, ok: false, detail: error instanceof Error ? error.message : "failed" })));
  }
  const results = await Promise.all(sends);
  for (const result of results) {
    if (!result.ok) ctx.logger.warn("Board notification not delivered", { channel: result.channel, detail: result.detail });
  }
  return results;
}

async function configFor(ctx: PluginContext, companyId: string): Promise<BoardNotifyConfig> {
  return parseConfig(await ctx.config.get(companyId));
}

async function agentName(ctx: PluginContext, companyId: string, agentId: string | null | undefined): Promise<string | null> {
  if (!agentId) return null;
  try {
    return (await ctx.agents.get(agentId, companyId))?.name ?? null;
  } catch {
    return null;
  }
}

export async function onApprovalCreated(ctx: PluginContext, event: PluginEvent): Promise<void> {
  const config = await configFor(ctx, event.companyId);
  if (!config.notifyApprovals || !event.entityId) return;
  const approval = await ctx.approvals.get(event.entityId, event.companyId);
  // Only requests still waiting for the board are worth a phone notification.
  if (!approval || (approval.status !== "pending" && approval.status !== "revision_requested")) return;
  await deliver(ctx, event.companyId, config, approvalMessage({
    approvalId: approval.id,
    type: approval.type,
    payload: (approval.payload ?? {}) as Record<string, unknown>,
    requesterName: await agentName(ctx, event.companyId, approval.requestedByAgentId),
    boardUrl: config.boardUrl,
  }));
}

export async function onRunFailed(ctx: PluginContext, event: PluginEvent, now = Date.now()): Promise<void> {
  const config = await configFor(ctx, event.companyId);
  if (!config.notifyAgentFailures) return;
  const payload = (event.payload ?? {}) as { agentId?: string; error?: string | null; errorCode?: string | null };
  const agentId = payload.agentId ?? event.actorId;
  if (!agentId) return;
  const quietKey = { scopeKind: "company" as const, scopeId: event.companyId, stateKey: `failure-notified:${agentId}` };
  const last = await ctx.state.get(quietKey);
  if (typeof last === "number" && now - last < FAILURE_QUIET_MS) return;
  await ctx.state.set(quietKey, now);
  await deliver(ctx, event.companyId, config, runFailedMessage({
    agentId,
    agentName: await agentName(ctx, event.companyId, agentId),
    error: payload.error ?? null,
    errorCode: payload.errorCode ?? null,
    boardUrl: config.boardUrl,
  }));
}

const plugin = definePlugin({
  multiCompanyConfig: true,

  async setup(ctx) {
    context = ctx;
    ctx.events.on("approval.created", (event) => onApprovalCreated(ctx, event));
    ctx.events.on("agent.run.failed", (event) => onRunFailed(ctx, event));
    ctx.logger.info("Board notifications ready");
  },

  async onConfigChanged(newConfig, change) {
    const ctx = context;
    const companyId = change?.companyId;
    if (!ctx || !companyId) return;
    const config = parseConfig(newConfig);
    if (!config.sendTestOnSave) return;
    const results = await deliver(ctx, companyId, config, testMessage(config.boardUrl));
    ctx.logger.info("Board notification test sent", {
      results: results.map((result) => ({ channel: result.channel, ok: result.ok, detail: result.detail })),
    });
  },

  async onValidateConfig(config) {
    const errors = configProblems(config);
    const parsed = parseConfig(config);
    const warnings: string[] = [];
    if (!parsed.boardUrl) warnings.push("Without the Paperclip address, messages carry no link.");
    if (parsed.zalo) warnings.push("Zalo delivers only within 48 hours of your last message to the OA.");
    if (parsed.messenger) warnings.push("Messenger delivers only within 24 hours of your last message to the Page.");
    if (!parsed.telegram && !parsed.zalo && !parsed.messenger) warnings.push("No channel is on yet.");
    return errors.length > 0 ? { ok: false, errors, warnings } : { ok: true, warnings };
  },

  async onHealth() {
    return { status: "ok", message: "Board notifications ready" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
