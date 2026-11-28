import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { OfficeAgent, OfficeAgentStatus, OfficeSnapshot } from "../office-model.js";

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
  running: "Đang làm việc",
  active: "Sẵn sàng",
  idle: "Rảnh",
  paused: "Tạm dừng",
  error: "Lỗi",
  pending_approval: "Chờ duyệt tuyển",
  terminated: "Đã nghỉ",
};

const ROOM_TINTS = ["#2b4c7e", "#5b4a8b", "#2f6f57", "#8a5a2b", "#7a3157", "#2f6d73", "#5d6f2f", "#7a3f2f"];

export interface OfficeLabel {
  key: string;
  text: string;
  sub?: string;
  kind: "room" | "agent" | "director";
  agentId?: string;
  status?: OfficeAgentStatus;
  queued?: boolean;
  x: number;
  y: number;
  visible: boolean;
}

export interface OfficeScene {
  update(snapshot: OfficeSnapshot): void;
  select(agentId: string | null): void;
  focusAgent(agentId: string): void;
  resetView(): void;
  setNight(night: boolean): void;
  setAutoRotate(on: boolean): void;
  dispose(): void;
}

interface Robot {
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Group;
  skull: THREE.Mesh;
  visor: THREE.Mesh;
  pack: THREE.Mesh;
  antennaTip: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  ring: THREE.Mesh;
  paper: THREE.Mesh;
}

interface Figure {
  agent: OfficeAgent;
  screen: THREE.Mesh;
  robot: Robot;
  seat: THREE.Vector3;
  /** 0 at the desk, 1 queued at the board's desk. */
  walk: number;
  walkTarget: number;
  queueSpot: THREE.Vector3;
  aisleZ: number;
  sparks: THREE.Mesh[];
}

/** Code scrolling on every working screen: one shared canvas, redrawn a few times a second. */
function createCodeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 80;
  const context = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const palette = ["#86efac", "#7dd3fc", "#fde68a", "#f9a8d4", "#e2e8f0"];
  const lines: Array<{ indent: number; width: number; color: string }> = [];
  const push = () => lines.push({
    indent: Math.floor(Math.random() * 4) * 8,
    width: 20 + Math.random() * 70,
    color: palette[Math.floor(Math.random() * palette.length)],
  });
  for (let i = 0; i < 9; i += 1) push();
  const draw = () => {
    if (!context) return;
    context.fillStyle = "#06121f";
    context.fillRect(0, 0, canvas.width, canvas.height);
    lines.forEach((line, index) => {
      context.fillStyle = line.color;
      context.fillRect(8 + line.indent, 6 + index * 8, line.width, 3);
    });
    texture.needsUpdate = true;
  };
  draw();
  return {
    texture,
    step() {
      lines.shift();
      push();
      draw();
    },
    dispose() {
      texture.dispose();
    },
  };
}

/** A warm wood floor with plank seams, drawn once. */
function createFloorTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    for (let row = 0; row < 8; row += 1) {
      const offset = (row % 2) * 64;
      for (let col = -1; col < 3; col += 1) {
        const shade = 150 + Math.floor(Math.random() * 30);
        context.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.72)}, ${Math.floor(shade * 0.5)})`;
        context.fillRect(col * 128 + offset, row * 32, 128, 32);
        context.strokeStyle = "rgba(60, 35, 20, 0.35)";
        context.strokeRect(col * 128 + offset + 0.5, row * 32 + 0.5, 128, 32);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

const standard = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) {
  const item = new THREE.Mesh(geometry, material);
  item.castShadow = shadow;
  item.receiveShadow = true;
  return item;
}

/** Desk, monitor, keyboard, mug, and a chair on the viewer's side. */
function buildDesk(head: boolean, codeTexture: THREE.Texture) {
  const desk = new THREE.Group();
  const wood = standard(head ? "#8b5a2b" : "#a0744f", { roughness: 0.45 });
  const top = mesh(new THREE.BoxGeometry(1.7, 0.08, 0.85), wood);
  top.position.y = 0.76;
  desk.add(top);
  const metal = standard("#2d2d33", { metalness: 0.6, roughness: 0.35 });
  for (const [x, z] of [[-0.78, -0.36], [0.78, -0.36], [-0.78, 0.36], [0.78, 0.36]] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 8), metal);
    leg.position.set(x, 0.37, z);
    desk.add(leg);
  }
  const stand = mesh(new THREE.BoxGeometry(0.08, 0.28, 0.06), metal);
  stand.position.set(0, 0.94, -0.25);
  const frame = mesh(new THREE.BoxGeometry(0.96, 0.6, 0.05), standard("#111827", { metalness: 0.3 }));
  frame.position.set(0, 1.24, -0.27);
  // The screen faces the chair (+z), where the agent sits.
  const screen = mesh(
    new THREE.PlaneGeometry(0.88, 0.52),
    new THREE.MeshStandardMaterial({ color: "#0b1220", emissive: "#ffffff", emissiveMap: codeTexture, emissiveIntensity: 0, roughness: 0.2 }),
    false,
  );
  screen.position.set(0, 1.24, -0.243);
  const keyboard = mesh(new THREE.BoxGeometry(0.5, 0.02, 0.16), standard("#e5e7eb"));
  keyboard.position.set(0, 0.81, 0.08);
  const mug = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), standard(head ? "#fbbf24" : "#f8fafc"));
  mug.position.set(0.62, 0.85, 0.1);
  desk.add(stand, frame, screen, keyboard, mug);
  const cushion = standard(head ? "#7c2d12" : "#334155", { roughness: 0.8 });
  const seat = mesh(new THREE.BoxGeometry(0.55, 0.08, 0.5), cushion);
  seat.position.set(0, 0.48, 0.72);
  const back = mesh(new THREE.BoxGeometry(0.55, 0.6, 0.07), cushion);
  back.position.set(0, 0.8, 0.98);
  const post = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8), metal);
  post.position.set(0, 0.24, 0.72);
  const base = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 16), metal);
  base.position.set(0, 0.03, 0.72);
  desk.add(seat, back, post, base);
  return { desk, screen };
}

/** A friendly desk robot: white shell, a visor and antenna in the status color. */
function buildRobot(color: string): Robot {
  const root = new THREE.Group();
  const shell = standard("#e8edf5", { roughness: 0.35, metalness: 0.2 });
  const body = mesh(new THREE.CapsuleGeometry(0.24, 0.32, 6, 16), shell);
  body.position.y = 0.52;
  const belt = mesh(new THREE.TorusGeometry(0.245, 0.035, 8, 24), standard("#334155", { metalness: 0.5 }));
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.5;
  // A glowing status panel on the back, so the status reads from behind the desk too.
  const pack = mesh(
    new THREE.BoxGeometry(0.26, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: "#0f172a", emissive: color, emissiveIntensity: 1.1, roughness: 0.3 }),
  );
  pack.position.set(0, 0.6, 0.24);
  const head = new THREE.Group();
  head.position.y = 1.02;
  const skull = mesh(new THREE.SphereGeometry(0.22, 24, 16), shell);
  const visor = mesh(
    new THREE.BoxGeometry(0.3, 0.1, 0.08),
    new THREE.MeshStandardMaterial({ color: "#0f172a", emissive: color, emissiveIntensity: 1.2, roughness: 0.2 }),
  );
  visor.position.set(0, 0.02, -0.19);
  const antenna = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), standard("#94a3b8"));
  antenna.position.y = 0.28;
  const antennaTip = mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5 }));
  antennaTip.position.y = 0.38;
  head.add(skull, visor, antenna, antennaTip);
  const armGeometry = new THREE.CapsuleGeometry(0.05, 0.26, 4, 8);
  const armL = mesh(armGeometry, shell);
  armL.position.set(-0.3, 0.6, -0.05);
  const armR = mesh(armGeometry, shell);
  armR.position.set(0.3, 0.6, -0.05);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 40),
    new THREE.MeshBasicMaterial({ color: "#facc15", side: THREE.DoubleSide, transparent: true, opacity: 0 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  const paper = mesh(new THREE.BoxGeometry(0.22, 0.012, 0.3), standard("#fff7ed", { emissive: "#fb923c", emissiveIntensity: 0.3 }));
  paper.position.set(0, 0.68, -0.32);
  paper.rotation.x = -0.5;
  paper.visible = false;
  root.add(body, belt, pack, head, armL, armR, ring, paper);
  body.userData.pickRoot = root;
  pack.userData.pickRoot = root;
  skull.userData.pickRoot = root;
  return { root, body, head, skull, visor, pack, antennaTip, armL, armR, ring, paper };
}

function setRobotColor(robot: Robot, color: string) {
  (robot.visor.material as THREE.MeshStandardMaterial).emissive.set(color);
  (robot.pack.material as THREE.MeshStandardMaterial).emissive.set(color);
  const tip = robot.antennaTip.material as THREE.MeshStandardMaterial;
  tip.color.set(color);
  tip.emissive.set(color);
}

function buildPlant() {
  const plant = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.32, 14), standard("#c2410c", { roughness: 0.8 }));
  pot.position.y = 0.16;
  plant.add(pot);
  const leaf = standard("#15803d", { roughness: 0.7 });
  for (let i = 0; i < 5; i += 1) {
    const blob = mesh(new THREE.SphereGeometry(0.17 + (i % 2) * 0.04, 12, 10), leaf);
    blob.position.set(Math.cos(i * 1.3) * 0.12, 0.45 + (i % 3) * 0.12, Math.sin(i * 1.3) * 0.12);
    plant.add(blob);
  }
  return plant;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * Owns one WebGL scene. Labels are HTML, positioned from each frame's camera.
 * The room layout is rebuilt only when it changes; status, screens and the
 * walk to the board's desk update in place, so animations do not restart on
 * every refresh.
 */
export function createOfficeScene(
  container: HTMLElement,
  callbacks: { onSelectAgent(agentId: string | null): void; onLabels(labels: OfficeLabel[]): void },
): OfficeScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minDistance = 4;
  controls.maxDistance = 110;
  controls.autoRotateSpeed = 0.4;

  const hemi = new THREE.HemisphereLight("#fff7ed", "#334155", 0.9);
  const sun = new THREE.DirectionalLight("#fff4e0", 2.2);
  sun.position.set(20, 32, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  scene.add(hemi, sun);

  const codeScreen = createCodeTexture();
  const floorTexture = createFloorTexture();
  const world = new THREE.Group();
  const lamps = new THREE.Group();
  scene.add(world, lamps);

  const figures = new Map<string, Figure>();
  const pickTargets: THREE.Object3D[] = [];
  let snapshot: OfficeSnapshot | null = null;
  let layoutKey = "";
  let selected: string | null = null;
  let night = false;
  let directorInbox: THREE.Group | null = null;
  let homeTarget = new THREE.Vector3(0, 0, 2);
  let homePosition = new THREE.Vector3(0, 30, 34);
  let flight: { fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; t: number } | null = null;

  const disposeGroup = (group: THREE.Group) => {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
    group.clear();
  };

  const applyLighting = () => {
    const background = new THREE.Color(night ? "#0b1020" : "#dbe7f3");
    scene.background = background;
    scene.fog = new THREE.Fog(background, 70, 160);
    hemi.intensity = night ? 0.18 : 0.9;
    // The room reflections light everything; dim them at night so lamps and screens carry the scene.
    scene.environmentIntensity = night ? 0.12 : 1;
    sun.intensity = night ? 0.25 : 2.2;
    sun.color.set(night ? "#93c5fd" : "#fff4e0");
    renderer.toneMappingExposure = night ? 1.15 : 1;
    lamps.visible = night;
  };

  const queueSpotFor = (index: number, next: OfficeSnapshot) => new THREE.Vector3(
    next.director.x - 3 + (index % 5) * 1.5,
    0,
    next.director.z - 1.7 - Math.floor(index / 5) * 1.1,
  );

  const buildLayout = (next: OfficeSnapshot) => {
    disposeGroup(world);
    disposeGroup(lamps);
    figures.clear();
    pickTargets.length = 0;

    const extentX = Math.max(18, ...next.rooms.map((room) => Math.abs(room.x) + room.width / 2)) + 5;
    const extentZ = Math.max(18, ...next.rooms.map((room) => Math.abs(room.z) + room.depth / 2), Math.abs(next.director.z) + 3) + 5;
    floorTexture.repeat.set((extentX * 2) / 4, (extentZ * 2) / 4);
    const floor = mesh(new THREE.PlaneGeometry(extentX * 2, extentZ * 2), standard("#ffffff", { map: floorTexture, roughness: 0.55 }), false);
    floor.rotation.x = -Math.PI / 2;
    world.add(floor);

    next.rooms.forEach((room, index) => {
      const tint = ROOM_TINTS[index % ROOM_TINTS.length];
      const carpet = mesh(new THREE.BoxGeometry(room.width - 0.3, 0.04, room.depth - 0.3), standard(tint, { roughness: 0.95 }), false);
      carpet.position.set(room.x, 0.02, room.z);
      world.add(carpet);
      // Glass partitions on three sides; the side facing the board stays open.
      const glass = new THREE.MeshPhysicalMaterial({ color: "#dbeafe", transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, clearcoat: 1 });
      const trim = standard(tint, { metalness: 0.4, roughness: 0.4 });
      const wall = (w: number, d: number, x: number, z: number) => {
        const pane = mesh(new THREE.BoxGeometry(w, 1.5, d), glass, false);
        pane.position.set(x, 0.75, z);
        const rail = mesh(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), trim);
        rail.position.set(x, 1.52, z);
        world.add(pane, rail);
      };
      wall(room.width, 0.06, room.x, room.z - room.depth / 2);
      wall(0.06, room.depth, room.x - room.width / 2, room.z);
      wall(0.06, room.depth, room.x + room.width / 2, room.z);
      const sign = mesh(new THREE.BoxGeometry(2.6, 0.42, 0.06), standard(tint, { emissive: tint, emissiveIntensity: 0.45 }));
      sign.position.set(room.x, 1.95, room.z - room.depth / 2);
      world.add(sign);
      const plantA = buildPlant();
      plantA.position.set(room.x - room.width / 2 + 0.45, 0, room.z - room.depth / 2 + 0.45);
      const plantB = buildPlant();
      plantB.position.set(room.x + room.width / 2 - 0.45, 0, room.z + room.depth / 2 - 0.45);
      world.add(plantA, plantB);
      const lamp = new THREE.PointLight("#fde68a", 6, room.width * 1.4, 2);
      lamp.position.set(room.x, 2.6, room.z);
      lamps.add(lamp);
    });

    // The board's desk: wide, darker wood, a chair facing the rooms, an inbox tray, a rug.
    const director = new THREE.Group();
    director.position.set(next.director.x, 0, next.director.z);
    const exec = standard("#5b3a1e", { roughness: 0.35, metalness: 0.1 });
    const top = mesh(new THREE.BoxGeometry(4.6, 0.12, 1.7), exec);
    top.position.y = 0.82;
    const front = mesh(new THREE.BoxGeometry(4.6, 0.76, 0.1), exec);
    front.position.set(0, 0.38, -0.8);
    const sideL = mesh(new THREE.BoxGeometry(0.1, 0.76, 1.6), exec);
    sideL.position.set(-2.25, 0.38, 0);
    const sideR = mesh(new THREE.BoxGeometry(0.1, 0.76, 1.6), exec);
    sideR.position.set(2.25, 0.38, 0);
    const chairBack = mesh(new THREE.BoxGeometry(0.8, 1.2, 0.12), standard("#111827", { roughness: 0.5 }));
    chairBack.position.set(0, 0.9, 1.25);
    const chairSeat = mesh(new THREE.BoxGeometry(0.8, 0.1, 0.7), standard("#111827", { roughness: 0.5 }));
    chairSeat.position.set(0, 0.5, 0.9);
    const nameplate = mesh(new THREE.BoxGeometry(1.1, 0.18, 0.08), standard("#d4a017", { metalness: 0.8, roughness: 0.25 }));
    nameplate.position.set(0, 0.97, -0.55);
    directorInbox = new THREE.Group();
    directorInbox.position.set(1.4, 0.9, 0);
    director.add(top, front, sideL, sideR, chairBack, chairSeat, nameplate, directorInbox);
    const rug = mesh(new THREE.CircleGeometry(3, 48), standard("#7f1d1d", { roughness: 1 }), false);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(next.director.x, 0.015, next.director.z - 0.6);
    world.add(director, rug);
    const directorLamp = new THREE.PointLight("#fde68a", 8, 9, 2);
    directorLamp.position.set(next.director.x, 2.8, next.director.z);
    lamps.add(directorLamp);

    for (const agent of next.agents) {
      const { desk, screen } = buildDesk(agent.isHead, codeScreen.texture);
      desk.position.set(agent.x, 0, agent.z - 0.45);
      world.add(desk);
      const robot = buildRobot(STATUS_COLORS[agent.status]);
      const seat = new THREE.Vector3(agent.x, 0, agent.z + 0.3);
      robot.root.position.copy(seat);
      robot.root.userData.agentId = agent.id;
      world.add(robot.root);
      pickTargets.push(robot.body, robot.skull);
      const room = next.rooms.find((entry) => entry.id === agent.roomId);
      figures.set(agent.id, {
        agent,
        screen,
        robot,
        seat,
        walk: 0,
        walkTarget: 0,
        queueSpot: seat.clone(),
        aisleZ: room ? room.z + room.depth / 2 + 1 : agent.z + 2,
        sparks: [],
      });
    }

    // Frame the rooms and the board's desk together.
    const distance = Math.max(extentX, extentZ) * 1.15;
    homeTarget = new THREE.Vector3(0, 0, next.director.z * 0.35);
    homePosition = new THREE.Vector3(distance * 0.12, distance * 0.95, homeTarget.z + distance * 1.0);
    if (!snapshot) {
      camera.position.copy(homePosition);
      controls.target.copy(homeTarget);
    }
  };

  const applySelection = () => {
    for (const [id, figure] of figures) {
      (figure.robot.ring.material as THREE.MeshBasicMaterial).opacity = id === selected ? 0.9 : 0;
    }
  };

  const applyState = (next: OfficeSnapshot) => {
    let queueIndex = 0;
    for (const agent of next.agents) {
      const figure = figures.get(agent.id);
      if (!figure) continue;
      figure.agent = agent;
      setRobotColor(figure.robot, STATUS_COLORS[agent.status]);
      const screen = figure.screen.material as THREE.MeshStandardMaterial;
      screen.emissiveIntensity = agent.status === "running" ? 1 : agent.status === "error" ? 0.5 : 0.08;
      screen.color.set(agent.status === "error" ? "#7f1d1d" : "#0b1220");
      const shell = figure.robot.body.material as THREE.MeshStandardMaterial;
      shell.transparent = agent.status === "pending_approval";
      shell.opacity = agent.status === "pending_approval" ? 0.55 : 1;
      // An agent with a request waiting for the board carries it to the board's desk and queues there.
      if (agent.waitingApprovals > 0) {
        figure.queueSpot = queueSpotFor(queueIndex, next);
        queueIndex += 1;
        figure.walkTarget = 1;
      } else {
        figure.walkTarget = 0;
      }
      figure.robot.paper.visible = agent.waitingApprovals > 0;
    }
    if (directorInbox) {
      disposeGroup(directorInbox);
      const shown = Math.min(next.director.pendingApprovals, 14);
      for (let i = 0; i < shown; i += 1) {
        const sheet = mesh(
          new THREE.BoxGeometry(0.5, 0.035, 0.66),
          standard(i % 2 ? "#fff7ed" : "#ffedd5", { emissive: "#fb923c", emissiveIntensity: 0.2 }),
        );
        sheet.position.set(((i * 37) % 5 - 2) * 0.01, 0.03 + i * 0.04, ((i * 53) % 5 - 2) * 0.01);
        sheet.rotation.y = ((i * 29) % 7 - 3) * 0.04;
        directorInbox.add(sheet);
      }
    }
    applySelection();
  };

  const legStart = new THREE.Vector3();
  const legEnd = new THREE.Vector3();
  /** Desk → aisle → in front of the queue spot → queue spot. Writes the point, returns the heading. */
  const walkPoint = (figure: Figure, t: number, out: THREE.Vector3): THREE.Vector3 => {
    const points = [
      figure.seat,
      new THREE.Vector3(figure.seat.x, 0, figure.aisleZ),
      new THREE.Vector3(figure.queueSpot.x, 0, figure.aisleZ),
      figure.queueSpot,
    ];
    const legs = [0, 1, 2].map((i) => points[i].distanceTo(points[i + 1]));
    const total = legs.reduce((sum, leg) => sum + leg, 0) || 1;
    let distance = t * total;
    for (let i = 0; i < 3; i += 1) {
      if (distance <= legs[i] || i === 2) {
        legStart.copy(points[i]);
        legEnd.copy(points[i + 1]);
        out.lerpVectors(legStart, legEnd, legs[i] ? Math.min(1, distance / legs[i]) : 1);
        return legEnd.clone().sub(legStart);
      }
      distance -= legs[i];
    }
    out.copy(figure.queueSpot);
    return new THREE.Vector3(0, 0, 1);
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
  const pickAt = (event: PointerEvent): string | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickTargets, false)[0];
    const root = hit?.object.userData.pickRoot as THREE.Object3D | undefined;
    return (root?.userData.agentId as string | undefined) ?? null;
  };
  let downAt: { x: number; y: number } | null = null;
  const onPointerDown = (event: PointerEvent) => {
    downAt = { x: event.clientX, y: event.clientY };
    flight = null;
  };
  const onPointerUp = (event: PointerEvent) => {
    // A drag rotates the camera; only a click picks.
    if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return;
    callbacks.onSelectAgent(pickAt(event));
  };
  let lastHover = 0;
  const onPointerMove = (event: PointerEvent) => {
    const now = performance.now();
    if (now - lastHover < 60) return;
    lastHover = now;
    renderer.domElement.style.cursor = pickAt(event) ? "pointer" : "grab";
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);

  const flyTo = (toPos: THREE.Vector3, toTarget: THREE.Vector3) => {
    flight = { fromPos: camera.position.clone(), toPos, fromTarget: controls.target.clone(), toTarget, t: 0 };
  };

  const projected = new THREE.Vector3();
  const project = (x: number, y: number, z: number) => {
    projected.set(x, y, z).project(camera);
    return {
      x: ((projected.x + 1) / 2) * container.clientWidth,
      y: ((1 - projected.y) / 2) * container.clientHeight,
      visible: projected.z < 1 && Math.abs(projected.x) <= 1.1 && Math.abs(projected.y) <= 1.1,
    };
  };

  const sparkGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  const point = new THREE.Vector3();
  let frame = 0;
  let lastLabels = 0;
  let lastCode = 0;
  const clock = new THREE.Clock();

  const animateFigure = (figure: Figure, t: number, delta: number, walkDelta: number) => {
    const { robot, agent } = figure;
    if (figure.walk !== figure.walkTarget) {
      // Walking uses real time, so a slow frame rate does not slow the walk down.
      const step = walkDelta * 0.16;
      figure.walk = figure.walkTarget > figure.walk
        ? Math.min(figure.walkTarget, figure.walk + step)
        : Math.max(figure.walkTarget, figure.walk - step);
    }
    const walking = figure.walk !== figure.walkTarget;
    const heading = walkPoint(figure, figure.walk, point);
    robot.root.position.copy(point);
    if (walking) {
      const direction = figure.walkTarget > figure.walk ? 1 : -1;
      robot.root.rotation.y = Math.atan2(-heading.x * direction, -heading.z * direction);
      robot.root.position.y = Math.abs(Math.sin(t * 10)) * 0.06;
      robot.armL.rotation.x = Math.sin(t * 10) * 0.6;
      robot.armR.rotation.x = -Math.sin(t * 10) * 0.6;
      robot.head.rotation.set(0, 0, 0);
    } else if (figure.walk >= 1) {
      // Queued at the board's desk, holding the request, shifting weight.
      robot.root.rotation.y = Math.PI;
      robot.root.position.y = 0;
      robot.head.rotation.set(0, 0, Math.sin(t * 1.5 + agent.x) * 0.08);
      robot.armL.rotation.x = -0.9;
      robot.armR.rotation.x = -0.9;
    } else {
      robot.root.rotation.y = 0;
      robot.root.position.y = 0;
      if (agent.status === "running") {
        robot.armL.rotation.x = -1.1 + Math.sin(t * 18) * 0.18;
        robot.armR.rotation.x = -1.1 + Math.sin(t * 18 + Math.PI) * 0.18;
        robot.head.rotation.set(0.12 + Math.sin(t * 3 + agent.x) * 0.04, 0, 0);
      } else if (agent.status === "paused") {
        robot.armL.rotation.x = 0;
        robot.armR.rotation.x = 0;
        robot.head.rotation.set(0.45, 0, 0);
      } else if (agent.status === "error") {
        robot.armL.rotation.x = -0.3;
        robot.armR.rotation.x = -2.4 + Math.sin(t * 6) * 0.2;
        robot.head.rotation.set(0, Math.sin(t * 5) * 0.4, 0);
      } else {
        robot.armL.rotation.x = Math.sin(t * 1.2 + agent.x) * 0.05;
        robot.armR.rotation.x = -Math.sin(t * 1.2 + agent.x) * 0.05;
        robot.head.rotation.set(0, Math.sin(t * 0.5 + agent.z) * 0.6, 0);
        robot.root.position.y = Math.sin(t * 1.6 + agent.x) * 0.01;
      }
    }
    const tip = robot.antennaTip.material as THREE.MeshStandardMaterial;
    tip.emissiveIntensity = agent.status === "error" ? 1 + Math.sin(t * 12) : agent.status === "running" ? 1.2 + Math.sin(t * 4) * 0.5 : 0.8;
    // Smoke puffs above an agent in error.
    if (agent.status === "error" && figure.walk === 0 && figure.sparks.length < 5 && Math.random() < delta * 4) {
      const spark = new THREE.Mesh(sparkGeometry, new THREE.MeshBasicMaterial({ color: "#cbd5e1", transparent: true, opacity: 0.7 }));
      spark.position.set(robot.root.position.x + (Math.random() - 0.5) * 0.2, 1.5, robot.root.position.z);
      world.add(spark);
      figure.sparks.push(spark);
    }
    figure.sparks = figure.sparks.filter((spark) => {
      spark.position.y += delta * 0.6;
      const material = spark.material as THREE.MeshBasicMaterial;
      material.opacity -= delta * 0.45;
      spark.scale.multiplyScalar(1 + delta * 0.8);
      if (material.opacity > 0) return true;
      world.remove(spark);
      material.dispose();
      return false;
    });
  };

  const tick = () => {
    frame = requestAnimationFrame(tick);
    const rawDelta = clock.getDelta();
    const delta = Math.min(rawDelta, 0.1);
    const t = clock.elapsedTime;
    if (t - lastCode > 0.25) {
      lastCode = t;
      codeScreen.step();
    }
    for (const figure of figures.values()) animateFigure(figure, t, delta, Math.min(rawDelta, 1));
    if (flight) {
      flight.t = Math.min(1, flight.t + delta * 0.9);
      const ease = easeInOut(flight.t);
      camera.position.lerpVectors(flight.fromPos, flight.toPos, ease);
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, ease);
      if (flight.t >= 1) flight = null;
    }
    controls.update();
    renderer.render(scene, camera);

    // Labels at about 15 fps are enough and keep React work small.
    if (snapshot && t - lastLabels > 1 / 15) {
      lastLabels = t;
      const labels: OfficeLabel[] = [];
      for (const room of snapshot.rooms) {
        // The name sits on the floor in front of the open side, clear of the desks.
        labels.push({ key: `room:${room.id}`, text: room.name, kind: "room", ...project(room.x, 0.05, room.z + room.depth / 2 + 0.7) });
      }
      for (const figure of figures.values()) {
        const { agent } = figure;
        const queued = figure.walk >= 1;
        const task = agent.activeTasks[0];
        const sub = queued
          ? "Chờ Giám đốc duyệt"
          : agent.status === "running" && task
            ? `${task.identifier ?? ""} ${task.title}`.trim()
            : STATUS_LABELS[agent.status];
        const p = figure.robot.root.position;
        labels.push({ key: `agent:${agent.id}`, text: agent.name, sub, kind: "agent", agentId: agent.id, status: agent.status, queued, ...project(p.x, 1.75, p.z) });
      }
      labels.push({
        key: "director",
        text: "Bàn Giám đốc",
        sub: snapshot.director.pendingApprovals > 0 ? `${snapshot.director.pendingApprovals} việc chờ duyệt` : "Không có việc chờ duyệt",
        kind: "director",
        ...project(snapshot.director.x, 2.1, snapshot.director.z),
      });
      callbacks.onLabels(labels);
    }
  };
  applyLighting();
  tick();

  return {
    update(next) {
      const key = JSON.stringify([
        next.rooms.map((room) => [room.id, room.x, room.z, room.width, room.depth]),
        next.agents.map((agent) => [agent.id, agent.x, agent.z, agent.isHead]),
      ]);
      if (key !== layoutKey) {
        // Keep each agent's walk progress across a rebuild.
        const walks = new Map([...figures].map(([id, figure]) => [id, figure.walk]));
        buildLayout(next);
        for (const [id, walk] of walks) {
          const figure = figures.get(id);
          if (figure) figure.walk = walk;
        }
        layoutKey = key;
      }
      snapshot = next;
      applyState(next);
    },
    select(agentId) {
      selected = agentId;
      applySelection();
    },
    focusAgent(agentId) {
      const figure = figures.get(agentId);
      if (!figure) return;
      const p = figure.robot.root.position;
      flyTo(new THREE.Vector3(p.x + 3.2, 4, p.z + 5.2), new THREE.Vector3(p.x, 0.9, p.z));
    },
    resetView() {
      flyTo(homePosition.clone(), homeTarget.clone());
    },
    setNight(value) {
      night = value;
      applyLighting();
    },
    setAutoRotate(on) {
      controls.autoRotate = on;
    },
    dispose() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      controls.dispose();
      disposeGroup(world);
      disposeGroup(lamps);
      sparkGeometry.dispose();
      codeScreen.dispose();
      floorTexture.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
