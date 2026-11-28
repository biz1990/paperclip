import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { usePluginData, type PluginPageProps } from "@paperclipai/plugin-sdk/ui";
import { diffSnapshots, type OfficeChange, type OfficeSnapshot } from "../office-model.js";
import { OFFICE_DATA_KEY } from "../manifest.js";
import { createOfficeScene, STATUS_COLORS, STATUS_LABELS, type OfficeLabel, type OfficeScene } from "./office-scene.js";

const REFRESH_MS = 15_000;
const FEED_SIZE = 6;

const APPROVAL_TYPE_LABELS: Record<string, string> = {
  hire_agent: "Tuyển agent",
  approve_ceo_strategy: "Chiến lược",
  budget_override_required: "Vượt ngân sách",
  request_board_approval: "Yêu cầu duyệt",
  secret_use: "Dùng secret",
  change_request: "Thay đổi từ khách",
};

const CHANGE_COLORS: Record<OfficeChange["kind"], string> = {
  started: STATUS_COLORS.running,
  finished: "#38bdf8",
  error: STATUS_COLORS.error,
  paused: STATUS_COLORS.paused,
  waiting: "#fb923c",
  approval: "#fb923c",
  joined: "#a855f7",
};

const glass: CSSProperties = {
  position: "absolute",
  background: "rgba(15, 23, 42, 0.78)",
  color: "#e2e8f0",
  border: "1px solid rgba(148, 163, 184, 0.25)",
  borderRadius: 14,
  padding: "12px 14px",
  fontSize: 12,
  lineHeight: 1.5,
  backdropFilter: "blur(10px)",
  boxShadow: "0 10px 30px rgba(2, 6, 23, 0.35)",
};

const chip = (active: boolean): CSSProperties => ({
  border: "1px solid rgba(148, 163, 184, 0.35)",
  background: active ? "rgba(250, 204, 21, 0.18)" : "rgba(30, 41, 59, 0.6)",
  color: active ? "#fde68a" : "#e2e8f0",
  borderRadius: 999,
  padding: "4px 10px",
  fontSize: 12,
  cursor: "pointer",
});

const dot = (color: string, size = 9): CSSProperties => ({
  display: "inline-block",
  width: size,
  height: size,
  borderRadius: size,
  background: color,
  boxShadow: `0 0 8px ${color}`,
  flex: "none",
});

function href(prefix: string | null, path: string) {
  return prefix ? `/${prefix}${path}` : path;
}

export function OfficePage({ context }: PluginPageProps) {
  const companyId = context.companyId;
  const office = usePluginData<OfficeSnapshot>(OFFICE_DATA_KEY, companyId ? { companyId } : {});
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OfficeScene | null>(null);
  const previousRef = useRef<OfficeSnapshot | null>(null);
  const [labels, setLabels] = useState<OfficeLabel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feed, setFeed] = useState<Array<OfficeChange & { at: string }>>([]);
  const [night, setNight] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Live status without a server push channel: refresh while the page is visible.
  const refresh = office.refresh;
  useEffect(() => {
    if (!companyId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [companyId, refresh]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    try {
      sceneRef.current = createOfficeScene(container, { onSelectAgent: setSelectedId, onLabels: setLabels });
    } catch (error) {
      setWebglError(error instanceof Error ? error.message : "Trình duyệt này không hỗ trợ WebGL.");
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const next = office.data;
    if (!next) return;
    sceneRef.current?.update(next);
    const changes = diffSnapshots(previousRef.current, next);
    previousRef.current = next;
    if (changes.length > 0) {
      const at = new Date(next.generatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      setFeed((current) => [...changes.map((change) => ({ ...change, at })), ...current].slice(0, FEED_SIZE));
    }
  }, [office.data]);

  useEffect(() => {
    sceneRef.current?.select(selectedId);
    if (selectedId) sceneRef.current?.focusAgent(selectedId);
  }, [selectedId]);
  useEffect(() => sceneRef.current?.setNight(night), [night]);
  useEffect(() => sceneRef.current?.setAutoRotate(autoRotate), [autoRotate]);

  const selected = useMemo(() => office.data?.agents.find((agent) => agent.id === selectedId) ?? null, [office.data, selectedId]);
  const room = useMemo(
    () => (selected ? office.data?.rooms.find((entry) => entry.id === selected.roomId) ?? null : null),
    [office.data, selected],
  );

  if (!companyId) return <div style={{ padding: 24 }}>Chọn một công ty để mở văn phòng 3D.</div>;

  const totals = office.data?.totals;
  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100vh - 64px)", minHeight: 520, overflow: "hidden", background: night ? "#0b1020" : "#dbe7f3" }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} aria-label="Văn phòng 3D" />

      <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {labels.filter((label) => label.visible).map((label) => {
          if (label.kind === "room") {
            return (
              <div
                key={label.key}
                style={{ position: "absolute", left: label.x, top: label.y, transform: "translate(-50%, -50%)", whiteSpace: "nowrap", color: "#fff", fontSize: 12, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              >
                {label.text}
              </div>
            );
          }
          const color = label.kind === "director" || label.queued ? "#fb923c" : STATUS_COLORS[label.status ?? "idle"];
          const isSelected = Boolean(label.agentId && label.agentId === selectedId);
          return (
            <div
              key={label.key}
              style={{
                position: "absolute",
                left: label.x,
                top: label.y,
                transform: "translate(-50%, -100%)",
                background: "rgba(15, 23, 42, 0.82)",
                border: `1px solid ${isSelected ? "#facc15" : "rgba(148,163,184,0.35)"}`,
                borderRadius: 10,
                padding: "3px 8px",
                maxWidth: 200,
                color: "#f8fafc",
                fontSize: 11,
                lineHeight: 1.35,
                boxShadow: "0 4px 14px rgba(2,6,23,0.35)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, whiteSpace: "nowrap" }}>
                <span style={dot(color, 7)} />
                {label.text}
              </div>
              {label.sub ? (
                <div style={{ color: label.kind === "director" || label.queued ? "#fdba74" : "#cbd5e1", fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {label.sub}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div style={{ ...glass, top: 14, left: 14, maxWidth: 310 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>Văn phòng 3D</div>
        {totals ? (
          <div style={{ display: "flex", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
            <span><b style={{ fontSize: 16 }}>{totals.agents}</b> agent</span>
            <span style={{ color: STATUS_COLORS.running }}><b style={{ fontSize: 16 }}>{totals.running}</b> đang làm</span>
            <span><b style={{ fontSize: 16 }}>{totals.activeTasks}</b> task</span>
            {totals.error > 0 ? <span style={{ color: STATUS_COLORS.error }}><b style={{ fontSize: 16 }}>{totals.error}</b> lỗi</span> : null}
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginTop: 8 }}>
          {(["running", "idle", "paused", "error", "pending_approval"] as const).map((status) => (
            <span key={status} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={dot(STATUS_COLORS[status], 8)} />
              {STATUS_LABELS[status]}
            </span>
          ))}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span style={dot("#fb923c", 8)} />
            Đang chờ anh duyệt
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          <button type="button" style={chip(night)} onClick={() => setNight((value) => !value)}>{night ? "Ban đêm" : "Ban ngày"}</button>
          <button type="button" style={chip(autoRotate)} onClick={() => setAutoRotate((value) => !value)}>Tự xoay</button>
          <button type="button" style={chip(false)} onClick={() => { setSelectedId(null); sceneRef.current?.resetView(); }}>Toàn cảnh</button>
          <button type="button" style={chip(false)} onClick={() => office.refresh()}>Làm mới</button>
        </div>
        <div style={{ marginTop: 8, color: "#94a3b8" }}>Kéo để xoay, cuộn để phóng to, bấm vào agent để xem chi tiết.</div>
        {office.loading && !office.data ? <div style={{ marginTop: 8 }}>Đang mở văn phòng…</div> : null}
        {office.error ? (
          <div role="alert" style={{ marginTop: 8, color: "#fca5a5" }}>
            Không tải được văn phòng: {office.error.message}
          </div>
        ) : null}
        {webglError ? <div role="alert" style={{ marginTop: 8, color: "#fca5a5" }}>{webglError}</div> : null}
      </div>

      {office.data && office.data.director.pendingApprovals > 0 ? (
        <div style={{ ...glass, bottom: 14, left: 14, minWidth: 220 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 26, fontWeight: 800, color: "#fdba74" }}>{office.data.director.pendingApprovals}</span>
            <span style={{ fontWeight: 600 }}>việc chờ Giám đốc duyệt</span>
          </div>
          {Object.entries(office.data.director.approvalsByType).map(([type, count]) => (
            <div key={type} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span>{APPROVAL_TYPE_LABELS[type] ?? type}</span>
              <b>{count}</b>
            </div>
          ))}
          <a href={href(context.companyPrefix, "/approvals")} style={{ display: "inline-block", marginTop: 6, color: "#93c5fd", fontWeight: 600 }}>
            Mở hộp duyệt →
          </a>
        </div>
      ) : null}

      {feed.length > 0 ? (
        <div style={{ ...glass, bottom: 14, right: 14, width: 300 }} aria-live="polite">
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Hoạt động mới</div>
          {feed.map((change) => (
            <button
              key={change.key}
              type="button"
              onClick={() => change.agentId && setSelectedId(change.agentId)}
              style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "none", border: 0, color: "inherit", textAlign: "left", padding: "3px 0", cursor: change.agentId ? "pointer" : "default", font: "inherit" }}
            >
              <span style={dot(CHANGE_COLORS[change.kind], 8)} />
              <span style={{ flex: 1 }}>{change.text}</span>
              <span style={{ color: "#94a3b8", fontSize: 11 }}>{change.at}</span>
            </button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <div style={{ ...glass, top: 14, right: 14, width: 300 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={dot(STATUS_COLORS[selected.status], 11)} />
              <span style={{ fontSize: 15, fontWeight: 700 }}>{selected.name}</span>
            </div>
            <button type="button" aria-label="Đóng" onClick={() => setSelectedId(null)} style={{ color: "#94a3b8", background: "none", border: 0, cursor: "pointer", fontSize: 14 }}>
              ✕
            </button>
          </div>
          {selected.title ? <div style={{ color: "#cbd5e1" }}>{selected.title}</div> : null}
          {room ? <div style={{ color: "#94a3b8" }}>Phòng: {room.name}{selected.isHead ? " · trưởng phòng" : ""}</div> : null}
          <div style={{ marginTop: 6 }}>{STATUS_LABELS[selected.status]}</div>
          {selected.waitingApprovals > 0 ? (
            <div style={{ color: "#fdba74", marginTop: 2 }}>Đang chờ anh duyệt {selected.waitingApprovals} yêu cầu</div>
          ) : null}
          <div style={{ marginTop: 10, fontWeight: 600 }}>Đang làm</div>
          {selected.activeTasks.length === 0 ? <div style={{ color: "#94a3b8" }}>Không có task đang làm.</div> : null}
          {selected.activeTasks.slice(0, 6).map((task) => (
            <div key={task.id} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <a href={href(context.companyPrefix, `/issues/${task.identifier ?? task.id}`)} style={{ color: "#93c5fd" }}>
                {task.identifier ? `${task.identifier} ` : ""}{task.title}
              </a>
            </div>
          ))}
          <a href={href(context.companyPrefix, `/agents/${selected.id}`)} style={{ display: "inline-block", marginTop: 10, color: "#93c5fd", fontWeight: 600 }}>
            Mở agent →
          </a>
        </div>
      ) : null}
    </div>
  );
}
