import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { usePluginData, type PluginPageProps } from "@paperclipai/plugin-sdk/ui";
import type { OfficeSnapshot } from "../office-model.js";
import { OFFICE_DATA_KEY } from "../manifest.js";
import { createOfficeScene, STATUS_COLORS, STATUS_LABELS, type OfficeLabel, type OfficeScene } from "./office-scene.js";

const REFRESH_MS = 20_000;

const APPROVAL_TYPE_LABELS: Record<string, string> = {
  hire_agent: "Hires",
  approve_ceo_strategy: "Strategy",
  budget_override_required: "Budget",
  request_board_approval: "Board requests",
  secret_use: "Secret uses",
  change_request: "Change requests",
};

const panel: CSSProperties = {
  position: "absolute",
  background: "rgba(15, 23, 42, 0.86)",
  color: "#e2e8f0",
  border: "1px solid rgba(148, 163, 184, 0.3)",
  borderRadius: 10,
  padding: "10px 12px",
  fontSize: 12,
  lineHeight: 1.5,
  backdropFilter: "blur(6px)",
};

function agentHref(prefix: string | null, agentId: string) {
  return prefix ? `/${prefix}/agents/${agentId}` : `/agents/${agentId}`;
}

function issueHref(prefix: string | null, ref: string) {
  return prefix ? `/${prefix}/issues/${ref}` : `/issues/${ref}`;
}

export function OfficePage({ context }: PluginPageProps) {
  const companyId = context.companyId;
  const office = usePluginData<OfficeSnapshot>(OFFICE_DATA_KEY, companyId ? { companyId } : {});
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OfficeScene | null>(null);
  const [labels, setLabels] = useState<OfficeLabel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Live status without a server push channel: refresh while the page is open.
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
      setWebglError(error instanceof Error ? error.message : "WebGL is not available in this browser.");
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (office.data) sceneRef.current?.update(office.data);
  }, [office.data]);

  useEffect(() => {
    sceneRef.current?.select(selectedId);
  }, [selectedId]);

  const selected = useMemo(
    () => office.data?.agents.find((agent) => agent.id === selectedId) ?? null,
    [office.data, selectedId],
  );
  const room = useMemo(
    () => (selected ? office.data?.rooms.find((entry) => entry.id === selected.roomId) ?? null : null),
    [office.data, selected],
  );

  if (!companyId) {
    return <div style={{ padding: 24 }}>Choose a company to open its 3D office.</div>;
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100vh - 64px)", minHeight: 480, overflow: "hidden", background: "#020617" }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} aria-label="3D office view" />

      <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {labels.filter((label) => label.visible).map((label) => (
          <div
            key={label.key}
            style={{
              position: "absolute",
              left: label.x,
              top: label.y,
              transform: label.kind === "room" ? "translate(-50%, -50%)" : "translate(-50%, -100%)",
              whiteSpace: "nowrap",
              textAlign: "center",
              color: label.kind === "room" ? "#cbd5e1" : "#f8fafc",
              fontSize: label.kind === "room" ? 13 : 11,
              fontWeight: label.kind === "agent" ? 500 : 700,
              textTransform: label.kind === "room" ? "uppercase" : undefined,
              letterSpacing: label.kind === "room" ? "0.06em" : undefined,
              textShadow: "0 1px 3px rgba(0,0,0,0.9)",
              outline: label.agentId && label.agentId === selectedId ? "1px solid #facc15" : undefined,
              borderRadius: 4,
              padding: "0 3px",
            }}
          >
            {label.text}
            {label.sub ? <div style={{ fontSize: 10, fontWeight: 400, color: label.kind === "director" ? "#fdba74" : "#94a3b8" }}>{label.sub}</div> : null}
          </div>
        ))}
      </div>

      <div style={{ ...panel, top: 12, left: 12, maxWidth: 260 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>3D Office</div>
        {office.data ? (
          <div>
            {office.data.totals.agents} agents · {office.data.totals.running} working · {office.data.totals.activeTasks} tasks in progress
            {office.data.totals.error > 0 ? <span style={{ color: STATUS_COLORS.error }}> · {office.data.totals.error} in error</span> : null}
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginTop: 6 }}>
          {(["running", "idle", "paused", "error", "pending_approval"] as const).map((status) => (
            <span key={status} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 9, height: 9, borderRadius: 9, background: STATUS_COLORS[status] }} />
              {STATUS_LABELS[status]}
            </span>
          ))}
        </div>
        <div style={{ marginTop: 6, color: "#94a3b8" }}>Drag to rotate, scroll to zoom, click an agent for details.</div>
        {office.loading && !office.data ? <div style={{ marginTop: 6 }}>Loading the office…</div> : null}
        {office.error ? (
          <div role="alert" style={{ marginTop: 6, color: "#fca5a5" }}>
            Could not load the office: {office.error.message}{" "}
            <button type="button" onClick={() => office.refresh()} style={{ color: "#e2e8f0", textDecoration: "underline", background: "none", border: 0, cursor: "pointer", padding: 0 }}>
              Try again
            </button>
          </div>
        ) : null}
        {webglError ? <div role="alert" style={{ marginTop: 6, color: "#fca5a5" }}>{webglError}</div> : null}
      </div>

      {office.data && office.data.director.pendingApprovals > 0 ? (
        <div style={{ ...panel, bottom: 12, left: 12 }}>
          <div style={{ fontWeight: 700, color: "#fdba74" }}>{office.data.director.pendingApprovals} waiting for the board</div>
          {Object.entries(office.data.director.approvalsByType).map(([type, count]) => (
            <div key={type}>{APPROVAL_TYPE_LABELS[type] ?? type}: {count}</div>
          ))}
          <a href={context.companyPrefix ? `/${context.companyPrefix}/approvals` : "/approvals"} style={{ color: "#93c5fd" }}>
            Open approvals
          </a>
        </div>
      ) : null}

      {selected ? (
        <div style={{ ...panel, top: 12, right: 12, width: 280 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{selected.name}</div>
            <button type="button" aria-label="Close details" onClick={() => setSelectedId(null)} style={{ color: "#94a3b8", background: "none", border: 0, cursor: "pointer" }}>
              ✕
            </button>
          </div>
          {selected.title ? <div style={{ color: "#cbd5e1" }}>{selected.title}</div> : null}
          {room ? <div style={{ color: "#94a3b8" }}>Department: {room.name}{selected.isHead ? " (head)" : ""}</div> : null}
          <div style={{ marginTop: 4 }}>
            <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: STATUS_COLORS[selected.status], marginRight: 6 }} />
            {STATUS_LABELS[selected.status]}
          </div>
          {selected.waitingApprovals > 0 ? (
            <div style={{ color: "#fdba74" }}>{selected.waitingApprovals} request{selected.waitingApprovals > 1 ? "s" : ""} waiting for the board</div>
          ) : null}
          <div style={{ marginTop: 8, fontWeight: 600 }}>In progress</div>
          {selected.activeTasks.length === 0 ? <div style={{ color: "#94a3b8" }}>No task in progress.</div> : null}
          {selected.activeTasks.slice(0, 6).map((task) => (
            <div key={task.id} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <a href={issueHref(context.companyPrefix, task.identifier ?? task.id)} style={{ color: "#93c5fd" }}>
                {task.identifier ? `${task.identifier} ` : ""}{task.title}
              </a>
            </div>
          ))}
          <a href={agentHref(context.companyPrefix, selected.id)} style={{ display: "inline-block", marginTop: 8, color: "#93c5fd" }}>
            Open agent
          </a>
        </div>
      ) : null}
    </div>
  );
}
