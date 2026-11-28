import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { OfficeAgentStatus, OfficeSnapshot } from "../office-model.js";

export const STATUS_COLORS: Record<OfficeAgentStatus, string> = {
  running: "#22c55e",
  active: "#38bdf8",
  idle: "#94a3b8",
  paused: "#f59e0b",
  error: "#ef4444",
  pending_approval: "#a855f7",
  terminated: "#475569",
};

export const STATUS_LABELS: Record<OfficeAgentStatus, string> = {
  running: "Working",
  active: "Active",
  idle: "Idle",
  paused: "Paused",
  error: "Error",
  pending_approval: "Waiting for hire approval",
  terminated: "Terminated",
};

const ROOM_TINTS = ["#1e3a5f", "#3b2f5c", "#1f4d3a", "#5c3b1f", "#4a1f3d", "#1f4a4d", "#3d4a1f", "#4d2a1f"];

export interface OfficeLabel {
  key: string;
  text: string;
  sub?: string;
  kind: "room" | "agent" | "director";
  agentId?: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface OfficeScene {
  update(snapshot: OfficeSnapshot): void;
  select(agentId: string | null): void;
  dispose(): void;
}

interface AgentFigure {
  group: THREE.Group;
  body: THREE.Mesh;
  ring: THREE.Mesh;
  status: OfficeAgentStatus;
  baseY: number;
}

/**
 * Owns one WebGL scene. Labels are not drawn in WebGL: each frame reports
 * screen positions to `onLabels`, and React renders them as HTML.
 */
export function createOfficeScene(
  container: HTMLElement,
  callbacks: { onSelectAgent(agentId: string | null): void; onLabels(labels: OfficeLabel[]): void },
): OfficeScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.position.set(0, 26, 30);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.2;
  controls.minDistance = 8;
  controls.maxDistance = 120;

  scene.add(new THREE.HemisphereLight("#dbeafe", "#1e293b", 1.1));
  const sun = new THREE.DirectionalLight("#ffffff", 1.4);
  sun.position.set(18, 30, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60;
  sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60;
  sun.shadow.camera.bottom = -60;
  scene.add(sun);

  const world = new THREE.Group();
  scene.add(world);
  const figures = new Map<string, AgentFigure>();
  let snapshot: OfficeSnapshot | null = null;
  let selected: string | null = null;
  let framed = false;
  const pickTargets: THREE.Object3D[] = [];

  const disposeWorld = () => {
    world.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
    world.clear();
    figures.clear();
    pickTargets.length = 0;
  };

  const box = (w: number, h: number, d: number, color: string, opts: { emissive?: string } = {}) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.7, emissive: opts.emissive ?? "#000000" }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const build = (next: OfficeSnapshot) => {
    disposeWorld();
    const extentX = Math.max(20, ...next.rooms.map((room) => Math.abs(room.x) + room.width / 2)) + 6;
    const extentZ = Math.max(20, ...next.rooms.map((room) => Math.abs(room.z) + room.depth / 2), Math.abs(next.director.z)) + 6;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(extentX * 2, extentZ * 2),
      new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    world.add(floor);

    next.rooms.forEach((room, index) => {
      const tint = ROOM_TINTS[index % ROOM_TINTS.length];
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(room.width, 0.08, room.depth),
        new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 }),
      );
      pad.position.set(room.x, 0.04, room.z);
      pad.receiveShadow = true;
      world.add(pad);
      // Low walls on three sides; the side facing the board stays open.
      const wallColor = "#64748b";
      const back = box(room.width, 0.9, 0.12, wallColor);
      back.position.set(room.x, 0.45, room.z - room.depth / 2);
      const left = box(0.12, 0.9, room.depth, wallColor);
      left.position.set(room.x - room.width / 2, 0.45, room.z);
      const right = box(0.12, 0.9, room.depth, wallColor);
      right.position.set(room.x + room.width / 2, 0.45, room.z);
      world.add(back, left, right);
    });

    for (const agent of next.agents) {
      const group = new THREE.Group();
      group.position.set(agent.x, 0, agent.z);
      const desk = box(1.6, 0.75, 0.9, agent.isHead ? "#a16207" : "#78716c");
      desk.position.set(0, 0.375, -0.55);
      const screen = box(0.9, 0.55, 0.06, "#0b1220", { emissive: agent.status === "running" ? "#14532d" : "#000000" });
      screen.position.set(0, 1.05, -0.85);
      const color = STATUS_COLORS[agent.status];
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 0.55, 6, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.25 }),
      );
      const baseY = 0.75;
      body.position.set(0, baseY, 0.15);
      body.castShadow = true;
      body.userData.agentId = agent.id;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.7, 32),
        new THREE.MeshBasicMaterial({ color: "#facc15", side: THREE.DoubleSide, transparent: true, opacity: 0 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.1, 0.15);
      group.add(desk, screen, body, ring);
      if (agent.waitingApprovals > 0) {
        const flag = box(0.18, 0.18, 0.18, "#f97316", { emissive: "#f97316" });
        flag.position.set(0.5, 1.75, 0.15);
        group.add(flag);
      }
      world.add(group);
      pickTargets.push(body);
      figures.set(agent.id, { group, body, ring, status: agent.status, baseY });
    }

    // The board's desk: one glowing block per pending approval, up to 12.
    const director = new THREE.Group();
    director.position.set(next.director.x, 0, next.director.z);
    const bigDesk = box(4.2, 0.85, 1.6, "#b45309");
    bigDesk.position.y = 0.425;
    director.add(bigDesk);
    const shown = Math.min(next.director.pendingApprovals, 12);
    for (let i = 0; i < shown; i += 1) {
      const block = box(0.32, 0.2, 0.42, "#fb923c", { emissive: "#c2410c" });
      block.position.set(-1.5 + (i % 6) * 0.6, 0.95 + Math.floor(i / 6) * 0.22, 0);
      director.add(block);
    }
    world.add(director);

    if (!framed) {
      const distance = Math.max(extentX, extentZ) * 1.15;
      camera.position.set(0, distance * 0.95, distance * 1.05);
      controls.target.set(0, 0, 2);
      framed = true;
    }
    applySelection();
  };

  const applySelection = () => {
    for (const [id, figure] of figures) {
      const material = figure.ring.material as THREE.MeshBasicMaterial;
      material.opacity = id === selected ? 0.9 : 0;
    }
  };

  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;
  const onPointerDown = (event: PointerEvent) => { downAt = { x: event.clientX, y: event.clientY }; };
  const onPointerUp = (event: PointerEvent) => {
    // A drag rotates the camera; only a click picks.
    if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickTargets, false)[0];
    callbacks.onSelectAgent((hit?.object.userData.agentId as string | undefined) ?? null);
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  const projected = new THREE.Vector3();
  const project = (x: number, y: number, z: number) => {
    projected.set(x, y, z).project(camera);
    const visible = projected.z < 1 && Math.abs(projected.x) <= 1.1 && Math.abs(projected.y) <= 1.1;
    return {
      x: ((projected.x + 1) / 2) * container.clientWidth,
      y: ((1 - projected.y) / 2) * container.clientHeight,
      visible,
    };
  };

  let frame = 0;
  let lastLabels = 0;
  const clock = new THREE.Clock();
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const t = clock.getElapsedTime();
    for (const figure of figures.values()) {
      if (figure.status === "running") {
        figure.body.position.y = figure.baseY + Math.sin(t * 4 + figure.group.position.x) * 0.06;
      } else if (figure.status === "error") {
        (figure.body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25 + (Math.sin(t * 6) + 1) * 0.3;
      }
    }
    controls.update();
    renderer.render(scene, camera);
    // Labels at about 15 fps are enough and keep React work small.
    if (snapshot && t - lastLabels > 1 / 15) {
      lastLabels = t;
      const labels: OfficeLabel[] = [];
      for (const room of snapshot.rooms) {
        // The name sits on the open front edge, clear of the desk labels.
        const p = project(room.x, 0.1, room.z + room.depth / 2 + 0.9);
        labels.push({ key: `room:${room.id}`, text: room.name, kind: "room", ...p });
      }
      for (const agent of snapshot.agents) {
        const p = project(agent.x, 1.85, agent.z + 0.15);
        labels.push({
          key: `agent:${agent.id}`,
          text: agent.name,
          sub: agent.activeTasks.length > 0 ? `${agent.activeTasks.length} task${agent.activeTasks.length > 1 ? "s" : ""}` : undefined,
          kind: "agent",
          agentId: agent.id,
          ...p,
        });
      }
      const d = project(snapshot.director.x, 1.9, snapshot.director.z);
      labels.push({
        key: "director",
        text: "Board",
        sub: `${snapshot.director.pendingApprovals} waiting for approval`,
        kind: "director",
        ...d,
      });
      callbacks.onLabels(labels);
    }
  };
  tick();

  return {
    update(next) {
      snapshot = next;
      build(next);
    },
    select(agentId) {
      selected = agentId;
      applySelection();
    },
    dispose() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      disposeWorld();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
