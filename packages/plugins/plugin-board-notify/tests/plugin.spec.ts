import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestHarness } from "@paperclipai/plugin-sdk/testing";
import manifest from "../src/manifest.js";
import plugin, { FAILURE_QUIET_MS, onRunFailed } from "../src/worker.js";

const ref = (secretId: string) => ({ type: "secret_ref" as const, secretId });

function setup() {
  const harness = createTestHarness({ manifest });
  harness.setConfig({
    boardUrl: "https://board.example.com",
    telegramEnabled: true,
    telegramBotToken: ref("bot"),
    telegramChatId: "42",
  });
  const now = new Date();
  harness.seed({
    agents: [{ id: "agent-1", companyId: "company-1", name: "Change Manager", title: null, role: "pm", status: "idle", reportsTo: null, createdAt: now, updatedAt: now }] as never,
    approvals: [
      { id: "ap-1", companyId: "company-1", type: "change_request", status: "pending", requestedByAgentId: "agent-1", payload: { title: "Add Zalo login" }, createdAt: now, updatedAt: now },
      { id: "ap-2", companyId: "company-1", type: "hire_agent", status: "approved", requestedByAgentId: "agent-1", payload: {}, createdAt: now, updatedAt: now },
    ] as never,
  });
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return { harness, fetchMock };
}

afterEach(() => vi.unstubAllGlobals());

describe("board notifications plugin", () => {
  it("declares outbound-only capabilities and no UI", () => {
    expect(manifest.capabilities).not.toContain("approvals.decide");
    expect(manifest.entrypoints.ui).toBeUndefined();
  });

  it("sends a pending approval to Telegram with a button back to Paperclip", async () => {
    const { harness, fetchMock } = setup();
    await plugin.definition.setup(harness.ctx);
    await harness.emit("approval.created", { type: "change_request" }, { companyId: "company-1", entityId: "ap-1", entityType: "approval" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.text).toContain("Add Zalo login");
    expect(body.text).toContain("Từ: Change Manager");
    expect(body.reply_markup.inline_keyboard[0][0].url).toBe("https://board.example.com/approvals/ap-1");
  });

  it("skips an approval that is no longer waiting", async () => {
    const { harness, fetchMock } = setup();
    await plugin.definition.setup(harness.ctx);
    await harness.emit("approval.created", {}, { companyId: "company-1", entityId: "ap-2" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends one failure message per agent in the quiet window", async () => {
    const { harness, fetchMock } = setup();
    await plugin.definition.setup(harness.ctx);
    const event = { eventId: "e1", eventType: "agent.run.failed" as const, occurredAt: "", companyId: "company-1", payload: { agentId: "agent-1", error: "adapter login expired" } };
    await onRunFailed(harness.ctx, event, 1_000_000);
    await onRunFailed(harness.ctx, event, 1_000_000 + 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await onRunFailed(harness.ctx, event, 1_000_000 + FAILURE_QUIET_MS + 1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("flags missing channel fields in the settings check", async () => {
    const result = await plugin.definition.onValidateConfig!({ telegramEnabled: true });
    expect(result.ok).toBe(false);
    expect(result.errors).toContain("Telegram is on but the bot token secret or the chat ID is missing.");
  });
});
