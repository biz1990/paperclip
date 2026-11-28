import type { NotificationMessage } from "./channels.js";

const APPROVAL_LABELS: Record<string, string> = {
  hire_agent: "Tuyển agent mới",
  approve_ceo_strategy: "Duyệt chiến lược",
  budget_override_required: "Vượt ngân sách",
  request_board_approval: "Yêu cầu duyệt",
  secret_use: "Dùng secret quan trọng",
  change_request: "Khách yêu cầu thay đổi",
};

export function approvalTypeLabel(type: string): string {
  return APPROVAL_LABELS[type] ?? type;
}

function trimmed(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function boardLink(boardUrl: string | null, path: string, label: string) {
  if (!boardUrl) return null;
  return { label, url: `${boardUrl.replace(/\/+$/, "")}${path}` };
}

/** What the board reads for a new approval request. Payload text is shortened, never secret. */
export function approvalMessage(input: {
  approvalId: string;
  type: string;
  payload: Record<string, unknown>;
  requesterName: string | null;
  boardUrl: string | null;
}): NotificationMessage {
  const payload = input.payload;
  const lines = [`[Cần duyệt] ${approvalTypeLabel(input.type)}`];
  const title = trimmed(payload.title ?? payload.name ?? payload.secretName, 160);
  if (title) lines.push(title);
  if (input.type === "change_request") {
    const cost = typeof payload.costCents === "number" ? payload.costCents / 100 : null;
    const currency = trimmed(payload.currency, 3) ?? "";
    if (cost !== null) lines.push(`Chi phí thêm: ${cost.toLocaleString("vi-VN")} ${currency}`.trim());
    const due = trimmed(payload.proposedDueDate, 10);
    if (due) lines.push(`Hạn mới: ${due}`);
  } else if (input.type === "secret_use") {
    const key = trimmed(payload.secretKey, 80);
    if (key) lines.push(`Secret: ${key}`);
  } else {
    const summary = trimmed(payload.summary ?? payload.reason, 280);
    if (summary) lines.push(summary);
  }
  if (input.requesterName) lines.push(`Từ: ${input.requesterName}`);
  return { text: lines.join("\n"), link: boardLink(input.boardUrl, `/approvals/${input.approvalId}`, "Mở để duyệt") };
}

export function runFailedMessage(input: {
  agentId: string;
  agentName: string | null;
  error: string | null;
  errorCode: string | null;
  boardUrl: string | null;
}): NotificationMessage {
  const lines = [`[Agent lỗi] ${input.agentName ?? "Agent"}`];
  const reason = trimmed(input.error, 240) ?? trimmed(input.errorCode, 80);
  if (reason) lines.push(reason);
  return { text: lines.join("\n"), link: boardLink(input.boardUrl, `/agents/${input.agentId}`, "Xem agent") };
}

export function testMessage(boardUrl: string | null): NotificationMessage {
  return {
    text: "[Paperclip] Kênh thông báo đã kết nối. Anh sẽ nhận yêu cầu duyệt và lỗi agent tại đây.",
    link: boardLink(boardUrl, "/approvals", "Mở hộp duyệt"),
  };
}
