"use client";
// Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id

import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { DEFAULT_LAPORAN, RUANGAN } from "./config";
import { buatKitGaya } from "./gaya";
import type { Bahan, Dunia, Peran } from "./gaya/alat";
import { idleAt, type DeskState, type IdleSpot } from "./office";

type AgentKey = string;

export interface ScreenMetric {
  label: string;
  value: string;
  trend?: number[];
}
export interface WallScreenData {
  title: string;
  lines: { label: string; value: string; color: string }[];
}
export interface SceneProps {
  desks: readonly DeskState[];
  night: boolean;
  boardCount: number;
  anchors: React.RefObject<Map<string, HTMLElement>>;
  boardAnchor: React.RefObject<HTMLElement | null>;
  cinematic?: boolean;
  manual?: boolean;
  drive?: React.RefObject<((t: number) => void) | null>;
  onReady?: () => void;
  onFail?: () => void;
  gaya?: string;
  screens?: Record<string, ScreenMetric>;
  wallScreen?: WallScreenData;
  quality?: "tinggi" | "hemat";
  freeCam?: boolean;
}

const shade = (hex: string, f: number) => {
  const c = new Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
};

const ROOMS = RUANGAN.map((r) => ({
  x0: r.x0,
  x1: r.x1,
  floor: r.warna,
  floorNight: shade(r.warna, 0.32),
  rug: r.karpet,
}));
const Z0 = -3.5;
const Z1 = 3;
const SKIN = ["#f1c7a5", "#d9a07b", "#c68863", "#e8b896", "#b97a56", "#f0c09c"];
const HAIR = ["#2b1d16", "#1b1330", "#5a3825", "#2b1d16", "#7a4a2a", "#1b1330"];
const BOARD = new Vector3(0.1, 0, -2.5);
const DEFAULT_PITCH = Math.atan2(13.5, 17);
const CAM_DIST = Math.hypot(17, 13.5);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const FALLBACK_TRENDS: Record<string, number[]> = {
  tiktok: [38, 44, 42, 56, 63, 74, 84],
  youtube: [52, 58, 61, 67, 71, 75, 78],
  facebook: [24, 31, 29, 45, 53, 68, 79],
  chief: [46, 54, 60, 66, 72, 80, 88],
  behavior_lab: [30, 42, 48, 55, 64, 76, 92],
  uploader: [70, 72, 75, 78, 82, 85, 90],
};

const DEFAULT_WALL_SCREEN: WallScreenData = {
  title: "KOMANDO 3 MEDSOS · LIVE 24/7",
  lines: [
    { label: "TikTok FYP", value: "48.2K · 84% Hook", color: "#00e5ff" },
    { label: "YT Shorts", value: "78.4% Viewed", color: "#ff4d5a" },
    { label: "FB Reels", value: "2.41K Shares", color: "#60a5fa" },
    { label: "Cloud Cron", value: "AKTIF (Laptop Off)", color: "#34d399" },
  ],
};

interface MonitorSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: CanvasTexture;
  sig: string;
}

function drawMonitorCanvas(
  ctx: CanvasRenderingContext2D,
  accentHex: string,
  label: string,
  value: string,
  trend?: number[],
) {
  const w = 256;
  const h = 160;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0b1120");
  bg.addColorStop(1, "#111c38");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle dashboard grid
  ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
  ctx.lineWidth = 1;
  for (let gx = 32; gx < w; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 28);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 56; gy < h; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Colored top bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, w, 28);

  // Live indicator + label
  ctx.fillStyle = "#08101d";
  ctx.beginPath();
  ctx.arc(15, 14, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(15, 14, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#040812";
  ctx.font = "800 13px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label.toUpperCase().slice(0, 22), 26, 15);

  // Bold KPI value
  ctx.save();
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#f8fafc";
  ctx.font = "900 40px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(value.slice(0, 11), 14, 66);
  ctx.restore();

  // Sparkline polyline
  const pts = trend && trend.length >= 2 ? trend : [35, 42, 40, 55, 62, 74, 86];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const x0 = 14;
  const x1 = w - 16;
  const yTop = 96;
  const yBot = 145;

  const coords = pts.map((v, idx) => ({
    x: x0 + (idx / (pts.length - 1)) * (x1 - x0),
    y: yBot - ((v - min) / span) * (yBot - yTop),
  }));

  const area = ctx.createLinearGradient(0, yTop, 0, h);
  area.addColorStop(0, `${accentHex}66`);
  area.addColorStop(1, `${accentHex}05`);
  ctx.beginPath();
  ctx.moveTo(coords[0]!.x, h - 6);
  for (const p of coords) ctx.lineTo(p.x, p.y);
  ctx.lineTo(coords[coords.length - 1]!.x, h - 6);
  ctx.closePath();
  ctx.fillStyle = area;
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  coords.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  const last = coords[coords.length - 1]!;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function makeMonitorTexture(
  accentHex: string,
  label: string,
  value: string,
  trend?: number[],
): MonitorSurface {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  drawMonitorCanvas(ctx, accentHex, label, value, trend);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  const sig = `${accentHex}|${label}|${value}|${(trend ?? []).join(",")}`;
  return { canvas, ctx, tex, sig };
}

function drawWallTvCanvas(ctx: CanvasRenderingContext2D, data: WallScreenData) {
  const w = 512;
  const h = 320;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#070b19");
  bg.addColorStop(0.6, "#0f172a");
  bg.addColorStop(1, "#131c38");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Header bar
  const hdr = ctx.createLinearGradient(0, 0, w, 0);
  hdr.addColorStop(0, "#f59e0b");
  hdr.addColorStop(0.5, "#00b4d8");
  hdr.addColorStop(1, "#8b5cf6");
  ctx.fillStyle = hdr;
  ctx.fillRect(0, 0, w, 46);

  ctx.fillStyle = "#050814";
  ctx.font = "900 20px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(data.title.slice(0, 34), 18, 24);

  // LIVE pill
  ctx.fillStyle = "#050814";
  ctx.fillRect(w - 86, 10, 70, 26);
  ctx.fillStyle = "#34d399";
  ctx.beginPath();
  ctx.arc(w - 71, 23, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.fillText("LIVE", w - 58, 24);

  const lines = data.lines.slice(0, 4);
  lines.forEach((line, i) => {
    const ry = 62 + i * 61;
    ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
    ctx.fillRect(18, ry, w - 36, 50);

    ctx.fillStyle = line.color || "#38bdf8";
    ctx.fillRect(18, ry, 7, 50);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(line.label.slice(0, 18), 38, ry + 26);

    ctx.save();
    ctx.shadowColor = line.color || "#38bdf8";
    ctx.shadowBlur = 10;
    ctx.fillStyle = line.color || "#f8fafc";
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(line.value.slice(0, 22), w - 32, ry + 26);
    ctx.restore();
  });
}

function makeSideMonitorTexture(accentHex: string): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = "#090f1f";
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = accentHex;
  g.fillRect(0, 0, 128, 12);
  const bars = [0.78, 0.55, 0.9, 0.64, 0.84];
  bars.forEach((b, i) => {
    const y = 22 + i * 14;
    g.fillStyle = "rgba(148,163,184,0.18)";
    g.fillRect(10, y, 108, 7);
    g.fillStyle = i % 2 === 0 ? accentHex : "#38bdf8";
    g.fillRect(10, y, Math.round(108 * b), 7);
  });
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface Actor {
  key: AgentKey;
  color: string;
  nama: string;
  root: Group;
  body: Mesh;
  head: Mesh;
  eyeL: Mesh;
  eyeR: Mesh;
  armL: Mesh;
  armR: Mesh;
  legL: Mesh;
  legR: Mesh;
  mug: Group;
  screen: Mesh;
  screenMat: MeshBasicMaterial;
  screenGlow: Mesh;
  monitor: MonitorSurface;
  deskTop: Mesh;
  book: Mesh;
  lamp: Mesh;
  light: PointLight | null;
  seat: Vector3;
  label: Vector3;
  phase: number;
  index: number;
}

export default function OfficeScene({
  desks,
  night,
  boardCount,
  anchors,
  boardAnchor,
  cinematic,
  manual,
  drive,
  onReady,
  onFail,
  gaya,
  screens,
  wallScreen,
  quality,
  freeCam,
}: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({
    desks,
    night,
    boardCount,
    screens,
    wallScreen,
    freeCam: !!freeCam,
    dirty: true,
  });
  live.current = {
    desks,
    night,
    boardCount,
    screens,
    wallScreen,
    freeCam: !!freeCam,
    dirty: true,
  };

  const syncScreensRef = useRef<
    ((nextScreens?: Record<string, ScreenMetric>, nextWall?: WallScreenData) => void) | null
  >(null);

  useEffect(() => {
    syncScreensRef.current?.(screens, wallScreen);
  }, [screens, wallScreen]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const touch = window.matchMedia("(pointer: coarse)").matches;
    const highQuality = quality === "tinggi" || (quality !== "hemat" && !touch);

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        antialias: highQuality || !!manual,
        alpha: true,
        powerPreference: manual || highQuality ? "high-performance" : "low-power",
        preserveDrawingBuffer: !!manual,
      });
    } catch {
      onFail?.();
      return;
    }

    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(
      manual ? 1 : Math.min(window.devicePixelRatio || 1, highQuality ? 2 : 1.35),
    );
    if (highQuality) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = PCFSoftShadowMap;
    }

    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    const scene = new Scene();
    const K = buatKitGaya(gaya);
    if (cinematic && K.kabut) scene.fog = new Fog(K.kabut[0], 30, 48);

    const kantor = new Group();
    scene.add(kantor);

    const camera = new OrthographicCamera(-10, 10, 6, -6, 0.1, 120);
    const target = new Vector3(-0.3, 1.2, -0.3);

    const C = K.cahaya;
    const hemi = new HemisphereLight(C.langit, C.bumi, C.kuat);
    const sun = new DirectionalLight(C.matahari, C.mKuat);
    sun.position.set(-6, 12, 8);
    if (highQuality) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -11;
      sun.shadow.camera.right = 11;
      sun.shadow.camera.top = 9;
      sun.shadow.camera.bottom = -9;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 32;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.02;
    }
    const amb = new AmbientLight("#ffffff", 0.36);
    scene.add(hemi, amb);
    // Attach sun & target to `kantor` so elevated styles (menara, gedung30) receive crisp aligned shadows too!
    kantor.add(sun, sun.target);

    const disposables: { dispose(): void }[] = [];
    const geo = <T extends BufferGeometry>(g: T) => (disposables.push(g), g);
    const ownMat = <T extends Material>(m: T) => (disposables.push(m), m);
    const mat = (color: string, peran: Peran, emissive?: string) => K.bahan(color, peran, emissive);
    const peranDari = (m: Material) => (m.userData.peran ?? "kayu") as Peran;

    const NO_CAST: ReadonlySet<Peran> = new Set([
      "lantai",
      "garis",
      "karpet",
      "kaca",
      "layar",
      "catatan",
      "lampu",
      "neon",
      "awan",
      "tanah",
    ]);
    const RECEIVE_SET: ReadonlySet<Peran> = new Set([
      "lantai",
      "karpet",
      "dinding",
      "meja",
      "sofa",
      "kursi",
      "kayu",
      "tanah",
      "alas",
      "papan",
    ]);

    const add = (mesh: Mesh, x: number, y: number, z: number, parent: Scene | Group | Mesh = kantor) => {
      mesh.position.set(x, y, z);
      parent.add(mesh);
      const p = peranDari(mesh.material as Material);
      if (highQuality) {
        mesh.castShadow = !NO_CAST.has(p);
        mesh.receiveShadow = RECEIVE_SET.has(p);
      }
      K.hias?.(mesh, p);
      return mesh;
    };
    const box = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number, parent?: Group | Mesh) =>
      add(new Mesh(K.kotak(w, h, d, peranDari(m)), m), x, y, z, parent);
    const cyl = (rt: number, rb: number, h: number, m: Material) => new Mesh(K.tabung(rt, rb, h, peranDari(m)), m);
    const ball = (r: number, m: Material, kubah = false) => new Mesh(K.bola(r, peranDari(m), kubah), m);
    const cone = (r: number, h: number, m: Material, open = false) => new Mesh(K.kerucut(r, h, peranDari(m), open), m);

    // ---------- the building ----------
    const lineM = mat("#cdb79c", "garis");
    const floors = ROOMS.map((r) => {
      const m = mat(r.floor, "lantai");
      box(r.x1 - r.x0 - 0.04, 0.14, Z1 - Z0, m, (r.x0 + r.x1) / 2, -0.07, (Z0 + Z1) / 2);
      for (let z = Z0 + 0.5; z < Z1; z += 0.65) {
        box(r.x1 - r.x0 - 0.1, 0.005, 0.02, lineM, (r.x0 + r.x1) / 2, 0.002, z);
      }
      box(2.6, 0.02, 1.8, mat(r.rug, "karpet"), (r.x0 + r.x1) / 2, 0.012, 0.8);
      return { m, r };
    });
    box(14.6, 0.5, Z1 - Z0 + 0.6, mat("#3a2a5c", "alas"), 0, -0.4, (Z0 + Z1) / 2 + 0.15);

    const wallM = mat("#fbf6ef", "dinding");
    const wallSideM = mat("#f1e8dc", "dinding");
    const trimM = mat("#271b3f", "bingkai");
    const metalDarkM = mat("#1e1b2e", "logam");
    const woodM = mat("#a87c56", "kayu");

    box(14, 3, 0.18, wallM, 0, 1.5, Z0 - 0.09);
    box(0.18, 3, Z1 - Z0, wallSideM, -7.09, 1.5, (Z0 + Z1) / 2);
    box(14, 0.12, 0.22, woodM, 0, 0.06, Z0 - 0.02);
    box(0.22, 0.12, Z1 - Z0, woodM, -7.02, 0.06, (Z0 + Z1) / 2);

    for (const x of [-1.8, 2]) {
      box(0.14, 1.25, 2.6, wallSideM, x, 0.62, Z0 + 1.3);
      box(0.14, 1.25, 2.0, wallSideM, x, 0.62, Z1 - 1.0);
      box(0.18, 0.06, 2.6, woodM, x, 1.27, Z0 + 1.3);
      box(0.18, 0.06, 2.0, woodM, x, 1.27, Z1 - 1.0);
    }

    const glassM = mat("#bfe3ff", "kaca", "#7fb8e6");
    for (const x of [-5.6, -3.4, 3.4, 5.6]) {
      box(1.6, 1.2, 0.06, trimM, x, 1.8, Z0 + 0.02);
      box(1.44, 1.04, 0.04, glassM, x, 1.8, Z0 + 0.05);
      box(0.05, 1.04, 0.05, trimM, x, 1.8, Z0 + 0.07);
    }
    for (const z of [-1.2, 1.4]) {
      box(0.06, 1.1, 1.4, trimM, -7.0, 1.8, z);
      box(0.04, 0.96, 1.26, glassM, -6.97, 1.8, z);
    }
    for (const r of ROOMS) {
      box(1.6, 0.26, 0.04, mat(r.rug, "catatan", r.rug), (r.x0 + r.x1) / 2, 2.75, Z0 + 0.03);
    }

    // ---------- Mission Board with sticky notes ----------
    box(3.2, 1.6, 0.1, trimM, BOARD.x, 1.75, Z0 + 0.05);
    box(3.0, 1.4, 0.04, mat("#f7f2ea", "papan"), BOARD.x, 1.75, Z0 + 0.11);
    const noteColors = ["#ffd166", "#f3355b", "#7bdff2", "#b2f7ef", "#f7aef8", "#cdb4db", "#ffd166", "#7bdff2"];
    const notes = noteColors.map((c, i) => {
      const n = box(
        0.5,
        0.4,
        0.02,
        mat(c, "catatan", c),
        BOARD.x - 1.05 + (i % 4) * 0.7,
        2.12 - Math.floor(i / 4) * 0.6,
        Z0 + 0.15,
      );
      (n.material as Bahan).emissiveIntensity = K.selaluMalam ? 0.7 : 0.22;
      n.rotation.z = ((i * 37) % 7) / 60 - 0.05;
      return n;
    });

    // ---------- Wall Command TV (mounted at x = -6.92, y = 1.9, z = 0.1 between left windows) ----------
    const wallTvCanvas = document.createElement("canvas");
    wallTvCanvas.width = 512;
    wallTvCanvas.height = 320;
    const wallTvCtx = wallTvCanvas.getContext("2d")!;
    drawWallTvCanvas(wallTvCtx, live.current.wallScreen ?? DEFAULT_WALL_SCREEN);
    const wallTvTex = new CanvasTexture(wallTvCanvas);
    wallTvTex.colorSpace = SRGBColorSpace;
    wallTvTex.needsUpdate = true;
    disposables.push(wallTvTex);

    const wallTvGroup = new Group();
    wallTvGroup.position.set(-6.92, 1.9, 0.1);
    wallTvGroup.rotation.y = Math.PI / 2;
    box(1.16, 0.76, 0.06, metalDarkM, 0, 0, 0, wallTvGroup);
    box(1.2, 0.04, 0.08, mat("#00e5ff", "neon", "#00e5ff"), 0, 0.4, 0, wallTvGroup);
    const wallTvMat = ownMat(new MeshBasicMaterial({ map: wallTvTex, toneMapped: false }));
    wallTvMat.userData.peran = "layar";
    const wallTvFace = new Mesh(geo(new PlaneGeometry(1.08, 0.68)), wallTvMat);
    wallTvFace.position.set(0, 0, 0.036);
    wallTvGroup.add(wallTvFace);
    kantor.add(wallTvGroup);

    // ---------- Furniture ----------
    const shelf = (x: number, z: number, rot = 0, rows = 3) => {
      const g = new Group();
      const h = rows === 2 ? 1.16 : 1.8;
      box(1.2, h, 0.36, woodM, 0, h / 2, 0, g);
      const bookColors = ["#e4572e", "#2a9d8f", "#f2b134", "#3a86ff", "#8e6bd8", "#ff5d8f"];
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < 6; i++) {
          box(
            0.14,
            0.32,
            0.26,
            mat(bookColors[(i + row) % 6]!, "buku"),
            -0.45 + i * 0.18,
            0.34 + row * 0.52,
            0.04,
            g,
          );
        }
      }
      g.position.set(x, 0, z);
      g.rotation.y = rot;
      kantor.add(g);
    };
    // 2-row media credenza shelf cleanly beneath the Wall Command TV + full tall shelf in Lab
    shelf(-6.75, 0.1, Math.PI / 2, 2);
    shelf(6.2, -3.2, 0, 3);

    const potM = mat("#c26b3b", "pot");
    const leafM = mat("#3f9b4f", "daun");
    const leaf2M = mat("#5bbf5e", "daun");
    const plant = (x: number, z: number, s = 1) => {
      add(cyl(0.2 * s, 0.16 * s, 0.4 * s, potM), x, 0.2 * s, z);
      add(cone(0.34 * s, 0.9 * s, leafM), x, 0.85 * s, z);
      add(ball(0.26 * s, leaf2M), x + 0.12 * s, 0.7 * s, z + 0.1 * s);
    };
    plant(-6.5, 2.6, 1.2);
    plant(1.5, -3.0);
    plant(6.55, 2.6, 1.2);
    plant(-2.3, -3.0);
    plant(2.5, 2.6, 0.9);

    // Lounge sofa & coffee bar
    box(1.8, 0.42, 0.7, mat("#5b4a72", "sofa"), 0.1, 0.21, 2.3);
    box(1.8, 0.5, 0.18, mat("#3a2a5c", "sofa"), 0.1, 0.62, 2.62);
    box(0.7, 0.3, 0.5, woodM, 0.1, 0.15, 1.5);
    box(1.4, 0.95, 0.5, woodM, -1.2, 0.47, -3.1);
    box(0.36, 0.42, 0.3, trimM, -1.45, 1.16, -3.1);
    box(0.12, 0.04, 0.08, mat("#ef4444", "neon", "#ef4444"), -1.45, 1.32, -2.94);
    add(cyl(0.07, 0.06, 0.14, mat("#ffffff", "kertas")), -1.0, 1.02, -3.05);

    // Rising Steam Puffs above coffee machine (x = -1.45, z = -3.1)
    const steamGeo = geo(new SphereGeometry(0.055, 10, 8));
    const steamPuffs = [0, 1, 2].map(() => {
      const pm = ownMat(
        new MeshBasicMaterial({
          color: "#ffffff",
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        }),
      );
      const mesh = new Mesh(steamGeo, pm);
      mesh.position.set(-1.45, 1.42, -3.08);
      kantor.add(mesh);
      return { mesh, mat: pm };
    });

    // ---------- Signature Studio & Lab 3D Props ----------
    // 1) Creator Ring Light on Tripod in `distribusi` (x = -6.2, z = -2.5)
    const ringLight = new Group();
    ringLight.position.set(-6.2, 0, -2.5);
    ringLight.rotation.y = 0.62;
    const pole = add(cyl(0.022, 0.028, 1.15, metalDarkM), 0, 0.96, 0, ringLight);
    void pole;
    for (let li = 0; li < 3; li++) {
      const ang = (li * Math.PI * 2) / 3;
      const leg = add(cyl(0.018, 0.016, 0.54, metalDarkM), Math.sin(ang) * 0.14, 0.22, Math.cos(ang) * 0.14, ringLight);
      leg.rotation.z = -Math.sin(ang) * 0.42;
      leg.rotation.x = Math.cos(ang) * 0.42;
    }
    const ringGlowMat = ownMat(new MeshBasicMaterial({ color: "#ecfeff", toneMapped: false }));
    const ringTorus = new Mesh(geo(new TorusGeometry(0.24, 0.028, 12, 28)), ringGlowMat);
    ringTorus.position.set(0, 1.66, 0);
    ringLight.add(ringTorus);
    // Smartphone mount inside ring light
    box(0.14, 0.025, 0.03, metalDarkM, 0, 1.56, 0, ringLight);
    box(0.11, 0.21, 0.02, metalDarkM, 0, 1.66, 0.01, ringLight);
    const phoneScreen = new Mesh(
      geo(new PlaneGeometry(0.095, 0.185)),
      ownMat(new MeshBasicMaterial({ color: "#00e5ff", toneMapped: false })),
    );
    phoneScreen.position.set(0, 1.66, 0.022);
    ringLight.add(phoneScreen);
    kantor.add(ringLight);

    // 2) Spinning Hologram Brain / Trend Globe in `lab` (x = 2.65, z = -2.8)
    const holoPedestal = new Group();
    holoPedestal.position.set(2.65, 0, -2.8);
    add(cyl(0.28, 0.34, 0.72, metalDarkM), 0, 0.36, 0, holoPedestal);
    const emitterRing = new Mesh(
      geo(new TorusGeometry(0.25, 0.018, 8, 24)),
      ownMat(new MeshBasicMaterial({ color: "#22d3ee", toneMapped: false })),
    );
    emitterRing.rotation.x = Math.PI / 2;
    emitterRing.position.set(0, 0.74, 0);
    holoPedestal.add(emitterRing);

    const globeGroup = new Group();
    globeGroup.position.set(0, 1.22, 0);
    const globeCore = new Mesh(
      geo(new IcosahedronGeometry(0.19, 1)),
      ownMat(
        new MeshBasicMaterial({
          color: "#8b5cf6",
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
    );
    const globeWire = new Mesh(
      geo(new IcosahedronGeometry(0.27, 1)),
      ownMat(
        new MeshBasicMaterial({
          color: "#22d3ee",
          wireframe: true,
          transparent: true,
          opacity: 0.88,
          toneMapped: false,
        }),
      ),
    );
    const globeOrbit = new Mesh(
      geo(new TorusGeometry(0.37, 0.012, 8, 32)),
      ownMat(new MeshBasicMaterial({ color: "#c084fc", toneMapped: false })),
    );
    globeOrbit.rotation.set(1.05, 0.3, 0);
    globeGroup.add(globeCore, globeWire, globeOrbit);
    holoPedestal.add(globeGroup);
    kantor.add(holoPedestal);

    // 3) 24/7 Cloud Server Rack in `lab` (x = 6.45, z = -1.4, rotated -Math.PI / 2)
    const serverRack = new Group();
    serverRack.position.set(6.45, 0, -1.4);
    serverRack.rotation.y = -Math.PI / 2;
    box(0.74, 1.92, 0.62, metalDarkM, 0, 0.96, 0, serverRack);
    // Top neon status strip visible from all angles
    box(0.76, 0.04, 0.64, mat("#10b981", "neon", "#10b981"), 0, 1.93, 0, serverRack);
    const bladeM = mat("#0f172a", "logam");
    const serverLeds: { mesh: Mesh; mat: MeshBasicMaterial; idx: number; baseHex: Color }[] = [];
    const ledDotGeo = geo(new SphereGeometry(0.022, 8, 8));
    for (let bi = 0; bi < 4; bi++) {
      const by = 0.44 + bi * 0.38;
      // Front server blade (facing -X into Lab) + side bay blade (facing +Z toward isometric camera)
      box(0.64, 0.24, 0.04, bladeM, 0, by, 0.31, serverRack);
      box(0.04, 0.24, 0.52, bladeM, -0.36, by, 0, serverRack);
      for (let li = 0; li < 3; li++) {
        const hex = (bi + li) % 2 === 0 ? "#10b981" : "#22d3ee";
        const lm = ownMat(new MeshBasicMaterial({ color: hex, toneMapped: false }));
        const baseHex = new Color(hex);
        const frontLed = new Mesh(ledDotGeo, lm);
        frontLed.position.set(-0.2 + li * 0.11, by, 0.335);
        const sideLed = new Mesh(ledDotGeo, lm);
        sideLed.position.set(-0.385, by, -0.15 + li * 0.12);
        serverRack.add(frontLed, sideLed);
        serverLeds.push({ mesh: frontLed, mat: lm, idx: bi * 3 + li, baseHex });
      }
    }
    kantor.add(serverRack);

    // Pendant ceiling lights
    const pendant: Mesh[] = [];
    for (const [x, z] of [
      [-4.4, 0],
      [0.1, 0.2],
      [4.5, -0.2],
    ] as const) {
      box(0.02, 0.9, 0.02, trimM, x, 3.15, z);
      pendant.push(add(cone(0.32, 0.3, mat("#271b3f", "lampu", "#000000"), true), x, 2.6, z));
    }

    let grassM: (Material & { color: Color }) | null = null;
    // ---------- world building (gaya paduan) ----------
    const dunia: Dunia =
      K.dunia?.({
        scene,
        kantor,
        K,
        pasang: (g, m, x, y, z, induk = kantor) => {
          const me = new Mesh(g, m);
          me.position.set(x, y, z);
          if (highQuality) me.receiveShadow = true;
          induk.add(me);
          return me;
        },
      }) ?? {};
    const naik = dunia.tinggi ?? 0;
    kantor.position.y = naik;
    target.y += naik;

    // ---------- outside: lawn, trees, stone path ----------
    if (cinematic && !dunia.gantiLuar) {
      const L = K.luar;
      const grassMat = mat("#8cc672", "tanah");
      grassM = grassMat;
      if (L.bentuk === "bulat") add(cyl(L.ukuran / 2, L.ukuran / 2 + 0.3, 0.3, grassMat), 0, -0.8, -1);
      else box(L.ukuran, 0.2, L.ukuran, grassMat, 0, -0.75, L.ukuran < 40 ? -2 : 0);
      if (L.alas) box(L.ukuran + 0.6, 0.7, L.ukuran + 0.6, mat(L.alas, "alas"), 0, -1.2, L.ukuran < 40 ? -2 : 0);
      const trunkM = mat("#7a4a2a", "batang");
      const crownM = [mat("#4f9d4a", "daun"), mat("#6dbb5a", "daun"), mat("#f6a5c0", "daun")];
      const tree = (x: number, z: number, s: number, c: number) => {
        add(cyl(0.12 * s, 0.16 * s, 1.0 * s, trunkM), x, -0.65 + 0.5 * s, z);
        add(ball(0.8 * s, crownM[c]!), x, -0.65 + 1.45 * s, z);
        add(ball(0.55 * s, crownM[c]!), x + 0.45 * s, -0.65 + 1.2 * s, z + 0.3 * s);
      };
      const spots: [number, number, number, number][] = [
        [-9.5, -5.5, 1.3, 0],
        [-10.5, -1, 1.1, 1],
        [-10, 3.5, 1.4, 2],
        [-5, -6.5, 1.2, 1],
        [-1, -6.8, 1.5, 0],
        [3.5, -6.5, 1.2, 2],
        [8, -6, 1.3, 1],
        [-12, 7, 1.2, 0],
        [12, -9, 1.4, 2],
        [-8, -8.5, 1.1, 2],
      ];
      const muat = (x: number, z: number) =>
        L.bentuk === "bulat"
          ? Math.hypot(x, z + 1) < L.ukuran / 2 - 1
          : Math.abs(x) < L.ukuran / 2 - 0.8 && Math.abs(z + (L.ukuran < 40 ? 2 : 0)) < L.ukuran / 2 - 0.8;
      for (const [x, z, s2, c] of spots) if (muat(x, z)) tree(x, z, s2, c);
      const stoneM = mat("#d8cfc2", "batu");
      for (let i = 0; i < 7; i++) {
        const sx = -7.8 - i * 0.75;
        if (!muat(sx, 0.2)) continue;
        const st = add(cyl(0.35, 0.38, 0.06, stoneM), sx, -0.63, 0.2 + (i % 2) * 0.3);
        st.scale.set(1, 1, 0.7);
      }
      if (L.awan) {
        const awanM = mat("#ffffff", "awan");
        for (const [cx, cy, cz] of [
          [-6, 6.5, -10],
          [5, 7.2, -11],
          [11, 6, -6],
        ] as const) {
          add(ball(0.9, awanM), cx, cy, cz);
          add(ball(0.65, awanM), cx + 0.9, cy - 0.15, cz);
          add(ball(0.6, awanM), cx - 0.9, cy - 0.18, cz);
        }
      }
    }

    // ---------- desks and expressive chibi 3D agents ----------
    const legM = mat("#4b3b62", "kaki");
    const chairM = mat("#3a2a5c", "kursi");
    const shadowM = ownMat(
      new MeshBasicMaterial({ color: "#1b1330", transparent: true, opacity: 0.14, depthWrite: false }),
    );
    const eyeGeo = geo(new SphereGeometry(0.025, 10, 8));
    const eyeColor = gaya === "stickman" ? "#ffffff" : gaya === "hologram" ? "#22d3ee" : "#181028";
    const eyeMat = ownMat(new MeshBasicMaterial({ color: eyeColor }));
    const screenPlaneGeo = geo(new PlaneGeometry(0.6, 0.375));
    const sidePlaneGeo = geo(new PlaneGeometry(0.33, 0.22));
    const headphoneBandGeo = geo(new TorusGeometry(0.236, 0.022, 8, 20, Math.PI));
    const glassesRimGeo = geo(new TorusGeometry(0.052, 0.0085, 8, 18));
    const mugHandleGeo = geo(new TorusGeometry(0.032, 0.008, 6, 12, Math.PI));
    const mugBodyGeo = geo(new CylinderGeometry(0.048, 0.042, 0.105, 12));
    const mugCoffeeGeo = geo(new CircleGeometry(0.042, 12));

    const nightLights = !!cinematic && !touch;
    const hk = 0.24 * (K.agen.kepala - 1);

    const defaultMetricFor = (d: DeskState): ScreenMetric => {
      const def = DEFAULT_LAPORAN[d.desk.key]?.angka?.[0];
      return {
        label: def?.label ?? d.agen.nama.replace(/^Agen\s+/i, ""),
        value: def?.nilai ?? "AKTIF",
        trend: FALLBACK_TRENDS[d.desk.key] ?? [40, 50, 48, 62, 70, 78, 85],
      };
    };

    const actors: Actor[] = desks.map((d, i) => {
      const { x, z } = d.desk;
      const deskTop = box(1.4, 0.08, 0.76, mat("#c9a27c", "meja", "#000000"), x, 0.78, z);
      box(1.3, 0.7, 0.05, legM, x, 0.38, z - 0.32);
      box(0.06, 0.74, 0.66, woodM, x - 0.64, 0.38, z);
      box(0.06, 0.74, 0.66, woodM, x + 0.64, 0.38, z);

      // Main computer monitor + CanvasTexture KPI screen
      box(0.66, 0.44, 0.05, trimM, x - 0.05, 1.12, z - 0.22);
      const screenGlow = box(0.62, 0.39, 0.012, mat(d.desk.color, "layar", d.desk.color), x - 0.05, 1.12, z - 0.193);
      const initMetric = live.current.screens?.[d.desk.key] ?? defaultMetricFor(d);
      const monitor = makeMonitorTexture(
        d.desk.color,
        initMetric.label,
        initMetric.value,
        initMetric.trend ?? FALLBACK_TRENDS[d.desk.key],
      );
      disposables.push(monitor.tex);
      const screenMat = ownMat(new MeshBasicMaterial({ map: monitor.tex, toneMapped: false }));
      screenMat.userData.peran = "layar";
      const screen = new Mesh(screenPlaneGeo, screenMat);
      screen.position.set(x - 0.05, 1.12, z - 0.184);
      kantor.add(screen);
      box(0.08, 0.16, 0.08, trimM, x - 0.05, 0.9, z - 0.22);

      // Dual angled side monitor on `distribusi` AND `lab` desks
      if (d.desk.room === "distribusi" || d.desk.room === "lab") {
        const sideGrp = new Group();
        sideGrp.position.set(x + 0.46, 1.04, z - 0.11);
        sideGrp.rotation.y = -0.48;
        box(0.37, 0.26, 0.04, trimM, 0, 0, 0, sideGrp);
        box(0.05, 0.16, 0.05, trimM, 0, -0.17, 0, sideGrp);
        const sideTex = makeSideMonitorTexture(d.desk.color);
        disposables.push(sideTex);
        const sideFace = new Mesh(
          sidePlaneGeo,
          ownMat(new MeshBasicMaterial({ map: sideTex, toneMapped: false })),
        );
        sideFace.position.set(0, 0, 0.023);
        sideGrp.add(sideFace);
        kantor.add(sideGrp);
      }

      box(0.52, 0.02, 0.18, mat("#efe9f6", "kertas"), x - 0.05, 0.83, z + 0.08);
      add(cyl(0.06, 0.05, 0.12, mat(d.desk.color, "pot")), x + 0.5, 0.88, z + 0.15);
      const book = box(0.34, 0.06, 0.26, mat("#f3355b", "buku"), x + 0.32, 0.86, z + 0.12);
      const lamp = add(ball(0.1, mat("#fff3b0", "lampu", "#ffcf4d")), x - 0.52, 1.1, z - 0.15);
      box(0.04, 0.28, 0.04, trimM, x - 0.52, 0.96, z - 0.15);

      let light: PointLight | null = null;
      if (nightLights) {
        light = new PointLight("#ffb35c", 0, 4.5, 1.6);
        light.position.set(x - 0.4, 1.5, z + 0.2);
        kantor.add(light);
      }

      // Chair & floor contact shadow
      box(0.56, 0.08, 0.56, chairM, x, 0.5, z + 0.75);
      box(0.56, 0.62, 0.08, chairM, x, 0.84, z + 1.03);
      box(0.06, 0.46, 0.06, legM, x, 0.25, z + 0.75);
      const sh = new Mesh(geo(new CircleGeometry(0.95, 24)), shadowM);
      sh.position.set(x, 0.006, z + 0.3);
      sh.rotation.x = -Math.PI / 2;
      kantor.add(sh);

      // Character root & limbs (character faces local -Z)
      const root = new Group();
      const seat = new Vector3(x, 0, z + 0.72);
      root.position.copy(seat);

      const shirt = mat(d.desk.color, "baju");
      const pants = mat("#2b2340", "celana");
      const skin = mat(SKIN[i % SKIN.length]!, "kulit");
      const hairM = mat(HAIR[i % HAIR.length]!, "rambut");

      const body = add(new Mesh(K.kapsul(0.23, 0.4, "baju"), shirt), 0, 0.92, 0, root);
      body.scale.setScalar(K.agen.badan);

      const head = add(ball(0.22, skin), 0, 1.42 + hk, 0, root);
      const hair = add(ball(0.235, hairM, true), 0, 0.02, 0.02, head);
      hair.rotation.x = 0.35;

      // Expressive chibi dot eyes (attached to head, local -Z face)
      const eyeL = new Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.074, 0.016, -0.208);
      const eyeR = new Mesh(eyeGeo, eyeMat);
      eyeR.position.set(0.074, 0.016, -0.208);
      head.add(eyeL, eyeR);

      // Per-agent signature 3D accessories
      const key = d.desk.key;
      if (key === "tiktok") {
        const cyanM = mat("#00e5ff", "neon", "#00b4d8");
        const band = new Mesh(headphoneBandGeo, cyanM);
        band.position.set(0, 0.02, -0.01);
        head.add(band);
        for (const sx of [-1, 1]) {
          const cup = add(cyl(0.068, 0.068, 0.055, cyanM), sx * 0.232, 0.015, -0.01, head);
          cup.rotation.z = Math.PI / 2;
        }
      } else if (key === "youtube") {
        const redM = mat("#ff2e43", "neon", "#e63946");
        const band = new Mesh(headphoneBandGeo, redM);
        band.position.set(0, 0.02, -0.01);
        head.add(band);
        for (const sx of [-1, 1]) {
          const cup = add(cyl(0.068, 0.068, 0.055, redM), sx * 0.232, 0.015, -0.01, head);
          cup.rotation.z = Math.PI / 2;
        }
        // Studio mic boom
        const boom = box(0.018, 0.018, 0.19, metalDarkM, -0.17, -0.06, -0.11, head);
        boom.rotation.y = -0.45;
        boom.rotation.x = 0.22;
        add(ball(0.028, redM), -0.1, -0.085, -0.215, head);
      } else if (key === "facebook") {
        // Neat side-parted hair tuft + blue badge on chest
        const tuft = box(0.16, 0.07, 0.14, hairM, -0.055, 0.215, -0.09, head);
        tuft.rotation.set(-0.22, 0.15, -0.32);
        const badgeM = mat("#2563eb", "neon", "#1d4ed8");
        box(0.085, 0.1, 0.025, badgeM, 0.095, 0.09, -0.228, body);
        box(0.06, 0.025, 0.03, mat("#ffffff", "kertas"), 0.095, 0.11, -0.232, body);
      } else if (key === "chief") {
        // Golden executive tie + lapel pin on chest + neat crown tuft
        const goldM = mat("#fbbf24", "neon", "#d97706");
        box(0.055, 0.22, 0.026, goldM, 0, 0.03, -0.232, body);
        add(ball(0.024, goldM), -0.095, 0.12, -0.232, body);
        const crown = add(cone(0.065, 0.13, goldM), 0, 0.255, -0.04, head);
        crown.rotation.x = -0.2;
      } else if (key === "behavior_lab") {
        // Round researcher glasses frames around eyes + top hair bun
        const frameM = mat("#e9d5ff", "logam", "#a855f7");
        for (const sx of [-1, 1]) {
          const rim = new Mesh(glassesRimGeo, frameM);
          rim.position.set(sx * 0.075, 0.016, -0.216);
          head.add(rim);
        }
        box(0.046, 0.012, 0.012, frameM, 0, 0.02, -0.218, head);
        add(ball(0.095, hairM), 0, 0.25, 0.065, head);
        const scrunchie = new Mesh(
          geo(new TorusGeometry(0.068, 0.014, 6, 16)),
          mat("#a855f7", "neon", "#8e6bd8"),
        );
        scrunchie.rotation.x = Math.PI / 2 - 0.25;
        scrunchie.position.set(0, 0.2, 0.05);
        head.add(scrunchie);
      } else if (key === "uploader") {
        // Teal tech cap dome + forward visor
        const capM = mat("#14b8a6", "baju", "#0d9488");
        const capDome = add(ball(0.242, capM, true), 0, 0.035, 0, head);
        capDome.rotation.x = 0.08;
        const visor = box(0.28, 0.028, 0.17, capM, 0, 0.085, -0.2, head);
        visor.rotation.x = 0.14;
      }

      head.scale.setScalar(K.agen.kepala);

      const limb = (r: number, len: number, m: Material, px: number, py: number) => {
        const g = K.kapsul(r, len, peranDari(m));
        g.translate(0, -len / 2 - r / 2, 0);
        return add(new Mesh(g, m), px, py, 0, root);
      };
      const armL = limb(0.07, 0.34, shirt, -0.29, 1.12);
      const armR = limb(0.07, 0.34, shirt, 0.29, 1.12);
      const legL = limb(0.085, 0.38, pants, -0.11, 0.62);
      const legR = limb(0.085, 0.38, pants, 0.11, 0.62);

      // Held coffee mug attached to `armR` (shown when spot === "kopi" && !walking)
      const mug = new Group();
      mug.position.set(0, -0.36, -0.05);
      mug.rotation.x = -1.1;
      const mugMesh = new Mesh(mugBodyGeo, mat("#fff8eb", "kertas"));
      const mugTop = new Mesh(mugCoffeeGeo, ownMat(new MeshBasicMaterial({ color: "#3b1f0e" })));
      mugTop.rotation.x = -Math.PI / 2;
      mugTop.position.y = 0.053;
      const mugHandle = new Mesh(mugHandleGeo, mat(d.desk.color, "pot"));
      mugHandle.rotation.z = -Math.PI / 2;
      mugHandle.position.set(0.046, 0, 0);
      mug.add(mugMesh, mugTop, mugHandle);
      mug.visible = false;
      armR.add(mug);

      kantor.add(root);
      return {
        key: d.desk.key,
        color: d.desk.color,
        nama: d.agen.nama,
        root,
        body,
        head,
        eyeL,
        eyeR,
        armL,
        armR,
        legL,
        legR,
        mug,
        screen,
        screenMat,
        screenGlow,
        monitor,
        deskTop,
        book,
        lamp,
        light,
        seat,
        label: new Vector3(),
        phase: i * 1.7,
        index: i,
      };
    });

    // ---------- reactive CanvasTexture updater ----------
    let lastWallSig = "";
    let redraw: (() => void) | null = null;
    let kickFn: (() => void) | null = null;

    syncScreensRef.current = (nextScreens, nextWall) => {
      let changed = false;
      for (const a of actors) {
        const dState = live.current.desks.find((x) => x.desk.key === a.key);
        const fallback = dState ? defaultMetricFor(dState) : { label: a.nama, value: "AKTIF" };
        const m = nextScreens?.[a.key] ?? fallback;
        const trend = m.trend ?? FALLBACK_TRENDS[a.key] ?? [40, 52, 60, 68, 76, 85];
        const sig = `${a.color}|${m.label}|${m.value}|${trend.join(",")}`;
        if (sig !== a.monitor.sig) {
          a.monitor.sig = sig;
          drawMonitorCanvas(a.monitor.ctx, a.color, m.label, m.value, trend);
          a.monitor.tex.needsUpdate = true;
          changed = true;
        }
      }
      const wData = nextWall ?? DEFAULT_WALL_SCREEN;
      const wSig = `${wData.title}|${wData.lines.map((l) => `${l.label}:${l.value}:${l.color}`).join(";")}`;
      if (wSig !== lastWallSig) {
        lastWallSig = wSig;
        drawWallTvCanvas(wallTvCtx, wData);
        wallTvTex.needsUpdate = true;
        changed = true;
      }
      if (changed) {
        live.current.dirty = true;
        redraw?.();
        kickFn?.();
      }
    };
    syncScreensRef.current(live.current.screens, live.current.wallScreen);

    // ---------- interactive mouse & touch orbit / pan / zoom ----------
    let userYaw = 0;
    let userPitch = DEFAULT_PITCH;
    let userZoom = 1;
    const userPan = { x: 0, z: 0 };
    let userHoldUntil = 0;
    let portrait = false;

    const markUserInput = () => {
      userHoldUntil = performance.now() + 8000;
      live.current.dirty = true;
      redraw?.();
      kickFn?.();
    };

    const panByScreenDelta = (dx: number, dy: number) => {
      const a = (portrait ? 1.15 : Math.PI / 4) + userYaw;
      const scale = 0.016 / Math.max(0.5, userZoom);
      // Screen right maps to camera local +X = (cos a, 0, -sin a); screen up maps to (-sin a, 0, -cos a)
      userPan.x = clamp(userPan.x - (dx * Math.cos(a) + dy * Math.sin(a)) * scale, -4, 4);
      userPan.z = clamp(userPan.z - (-dx * Math.sin(a) + dy * Math.cos(a)) * scale, -4, 4);
    };

    const dom = renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let dragMode: "orbit" | "pan" = "orbit";
    let prevPinchDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (manual) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture?.(e.pointerId);
      if (pointers.size === 1) {
        dragMode = e.button === 2 || e.buttons === 2 || e.shiftKey ? "pan" : "orbit";
      } else if (pointers.size === 2) {
        const [p1, p2] = Array.from(pointers.values());
        prevPinchDist = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y);
      }
      markUserInput();
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev || manual) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (pointers.size === 1) {
        if (dragMode === "pan" || e.shiftKey || (e.buttons & 2) === 2) {
          panByScreenDelta(dx, dy);
        } else {
          userYaw -= dx * 0.0068;
          userPitch = clamp(userPitch + dy * 0.0058, 0.35, 1.25);
        }
        markUserInput();
      } else if (pointers.size >= 2) {
        const [p1, p2] = Array.from(pointers.values());
        const dist = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y);
        if (prevPinchDist > 8 && dist > 8) {
          userZoom = clamp(userZoom * (dist / prevPinchDist), 0.65, 2.6);
        }
        prevPinchDist = dist;
        panByScreenDelta(dx * 0.5, dy * 0.5);
        markUserInput();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      prevPinchDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      if (manual) return;
      e.preventDefault();
      userZoom = clamp(userZoom * Math.exp(-e.deltaY * 0.0012), 0.65, 2.6);
      markUserInput();
    };

    const onDblClick = () => {
      if (manual) return;
      userYaw = 0;
      userPitch = DEFAULT_PITCH;
      userZoom = 1;
      userPan.x = 0;
      userPan.z = 0;
      userHoldUntil = 0;
      live.current.dirty = true;
      redraw?.();
      kickFn?.();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("dblclick", onDblClick);
    dom.addEventListener("contextmenu", onContextMenu);

    // ---------- camera sizing & director ----------
    const fit = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      const aspect = w / h;
      portrait = !!cinematic && aspect < 0.8;
      let halfW = (cinematic ? (portrait ? 5.2 : 7.0) : 7.4) * (dunia.lebar ?? 1);
      let halfH = halfW / aspect;
      const minH = (cinematic ? (portrait ? 3 : 4.6) : 4.9) * (dunia.lebar ?? 1);
      if (halfH < minH) {
        halfH = minH;
        halfW = halfH * aspect;
      }
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
      live.current.dirty = true;
      redraw?.();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const reduce = !manual && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SHOT = 3.2;
    const home = target.clone();
    const shotAim = (i: number, out: Vector3): number => {
      if (i < 0 || i % 3 === 0 || !actors.length) {
        out.copy(home);
        return 1.02 * (dunia.zoomJauh ?? 1);
      }
      const shown = actors.filter((x) => x.root.visible);
      const pick = (shown.length ? shown : actors)[(i * 2 + Math.floor(i / 3)) % (shown.length || actors.length)]!;
      out.set(pick.root.position.x, 1.1 + naik, pick.root.position.z);
      return portrait ? 1.7 : 1.6;
    };

    const aimA = new Vector3();
    const aimB = new Vector3();
    const look = new Vector3();

    const placeCamera = (t: number) => {
      const userActive = !manual && (live.current.freeCam || performance.now() < userHoldUntil);
      const baseA = portrait ? 1.15 : Math.PI / 4;

      if (!userActive && !live.current.freeCam) {
        // Gently ease manual offsets back toward auto-director after 8s inactivity
        userYaw *= 0.92;
        userPitch += (DEFAULT_PITCH - userPitch) * 0.08;
        userZoom += (1 - userZoom) * 0.08;
        userPan.x *= 0.92;
        userPan.z *= 0.92;
      }

      const swing =
        reduce || userActive
          ? 0
          : cinematic
            ? (portrait ? 0.14 : 0.32) * Math.sin(t * 0.21)
            : 0.03 * Math.sin(t * 0.15);
      const a = baseA + swing + userYaw;
      let zoom = 1.02 * (dunia.zoomJauh ?? 1);
      look.copy(home);

      if (cinematic && !reduce && !userActive) {
        const i = Math.floor(t / SHOT);
        const zA = shotAim(i - 1, aimA);
        const zB = shotAim(i, aimB);
        const f = Math.min(1, (t - i * SHOT) / 1.1);
        const e = f * f * (3 - 2 * f);
        look.copy(aimA).lerp(aimB, e);
        zoom = (zA + (zB - zA) * e) * (1 + 0.03 * Math.sin(t * 0.5));
      }

      look.x += userPan.x;
      look.z += userPan.z;
      zoom = clamp(zoom * userZoom, 0.5, 3.2);

      const horiz = CAM_DIST * Math.cos(userPitch);
      const vert = CAM_DIST * Math.sin(userPitch);
      camera.position.set(look.x + horiz * Math.sin(a), look.y + vert, look.z + horiz * Math.cos(a));
      camera.lookAt(look);
      if (Math.abs(camera.zoom - zoom) > 1e-4) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
    };

    const proj = new Vector3();
    const place = (node: HTMLElement | null | undefined, at: Vector3) => {
      if (!node) return;
      proj.copy(at).project(camera);
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      const x = ((proj.x + 1) / 2) * w;
      const y = ((1 - proj.y) / 2) * h;
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      // Fade floating 3D tags cleanly when entering top HUD/clock or bottom dock safe bands
      const inSafeView =
        proj.z >= -1 &&
        proj.z <= 1 &&
        x >= 52 &&
        x <= w - 52 &&
        y >= 118 &&
        y <= h - 104;
      node.style.opacity = inSafeView ? "1" : "0";
      node.style.pointerEvents = inSafeView ? "" : "none";
    };
    const boardAt = new Vector3(BOARD.x, 2.75 + naik, Z0 + 0.1);
    const labelAt = new Vector3();
    const dest = new Vector3();
    const pos = new Vector3();
    const ahead = new Vector3();
    const tmp = new Vector3();

    const CORRIDOR = 0.05;
    const pathAt = (from: Vector3, to: Vector3, k: number, out: Vector3, _scratch: Vector3) => {
      const p0 = from;
      const p1x = from.x;
      const p1z = CORRIDOR;
      const p2x = to.x;
      const p2z = CORRIDOR;
      const l1 = Math.abs(p1z - p0.z);
      const l2 = Math.abs(p2x - p1x);
      const l3 = Math.abs(to.z - p2z);
      const L = l1 + l2 + l3 || 1;
      let d = k * L;
      if (d <= l1) return out.set(p0.x, 0, p0.z + Math.sign(p1z - p0.z) * d);
      d -= l1;
      if (d <= l2) return out.set(p1x + Math.sign(p2x - p1x) * d, 0, p1z);
      d -= l2;
      return out.set(p2x, 0, p2z + Math.sign(to.z - p2z) * Math.min(d, l3));
    };

    let lastNight: boolean | null = null;
    const applyState = (t: number) => {
      const { desks: list, boardCount: count } = live.current;
      const isNight = live.current.night || !!K.selaluMalam;
      if (isNight !== lastNight) {
        lastNight = isNight;
        const w = K.warna;
        hemi.intensity = isNight ? 0.35 * (K.selaluMalam ? 2.4 : 1) : C.kuat;
        hemi.color.set(isNight ? (K.selaluMalam ? C.langit : "#7d8cff") : C.langit);
        sun.intensity = isNight ? 0.18 * (K.selaluMalam ? 3 : 1) : C.mKuat;
        sun.color.set(isNight ? "#8fa2ff" : C.matahari);
        amb.intensity = isNight ? 0.24 : 0.36;
        glassM.color.set(w(isNight ? "#18204a" : "#bfe3ff", "kaca"));
        glassM.emissive.set(isNight ? "#10173a" : "#7fb8e6");
        for (const f of floors) f.m.color.set(w(isNight ? f.r.floorNight : f.r.floor, "lantai"));
        grassM?.color.set(w(isNight ? "#2c4a33" : "#8cc672", "tanah"));
        lineM.color.set(w(isNight ? "#3c3029" : "#cdb79c", "garis"));
        for (const p of pendant) (p.material as Bahan).emissive.set(isNight ? "#ffb35c" : "#000000");
        if (scene.fog && K.kabut) (scene.fog as Fog).color.set(isNight ? K.kabut[1] : K.kabut[0]);
        dunia.malam?.(isNight);
      }

      // Animate Signature Studio & Lab 3D Props
      if (!reduce) {
        globeGroup.rotation.y = t * 0.8;
        globeOrbit.rotation.z = 0.25 + Math.sin(t * 1.1) * 0.2;
        globeGroup.position.y = 1.22 + Math.sin(t * 2.1) * 0.04;

        for (const led of serverLeds) {
          const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 8 + led.idx * 1.3));
          led.mat.color.copy(led.baseHex).multiplyScalar(pulse);
        }

        steamPuffs.forEach((sp, idx) => {
          const u = (t * 0.52 + idx / 3) % 1;
          sp.mesh.position.set(
            -1.45 + Math.sin(t * 2.1 + idx * 2.1) * 0.04,
            1.4 + u * 0.52,
            -3.08 + Math.cos(t * 1.8 + idx) * 0.03,
          );
          sp.mesh.scale.setScalar(0.65 + u * 0.8);
          sp.mat.opacity = Math.sin(u * Math.PI) * (isNight ? 0.3 : 0.46);
        });
      }

      notes.forEach((n, i) => (n.visible = i < count));

      for (const a of actors) {
        const d = list.find((x) => x.desk.key === a.key);
        const act = d?.doing.activity ?? "pulang";
        const away = act === "pulang";
        a.root.visible = !away;

        const busy = act === "kerja" || act === "laporan";
        const sg = a.screenGlow.material as Bahan;
        sg.emissive.set(
          busy ? (act === "laporan" ? "#7bdff2" : "#66e3a5") : act === "belajar" ? "#ffd166" : act === "siaga" ? "#5b4a92" : "#000000",
        );
        sg.emissiveIntensity = busy ? 0.85 + (reduce ? 0 : 0.2 * Math.sin(t * 9 + a.phase)) : 0.55;
        a.screenMat.color.setScalar(away ? 0.35 : busy ? 0.96 + (reduce ? 0 : 0.04 * Math.sin(t * 9 + a.phase)) : 0.9);

        a.book.visible = act === "belajar";
        const lampOn = act === "belajar" || (isNight && !away);
        a.lamp.visible = lampOn;
        if (a.light) a.light.intensity = lampOn && isNight ? 2.2 : 0;

        const dm = a.deskTop.material as Bahan;
        if (d?.urgent.length) {
          dm.emissive.set("#f3355b");
          dm.emissiveIntensity = reduce ? 0.5 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 6));
        } else {
          dm.emissiveIntensity = 0;
        }

        // Periodic natural eye blink (~3.2s staggered by phase)
        const blinkCycle = ((t + a.phase * 0.73) % 3.2 + 3.2) % 3.2;
        const eyeY = !reduce && blinkCycle < 0.13 ? 0.15 : 1;
        a.eyeL.scale.y = eyeY;
        a.eyeR.scale.y = eyeY;

        // Movement between desk, Mission Board, coffee bar, and lounge sofa
        let k = 0;
        let walking = false;
        let going = true;
        let spot: IdleSpot = "meja";
        if (cinematic && act === "siaga" && !reduce) {
          const idle = idleAt(a.key, t);
          k = idle.k;
          walking = idle.walking;
          spot = idle.spot;
          going = walking && idleAt(a.key, t + 0.05).k >= k;
        }

        const standing = k > 0;
        const atCoffee = spot === "kopi" && !walking && standing;
        a.mug.visible = atCoffee;

        const slot = (a.index % 3) - 1;
        if (spot === "papan") dest.set(BOARD.x + slot * 0.75, 0, Z0 + 1.15);
        else if (spot === "kopi") dest.set(-1.0 + slot * 0.45, 0, Z0 + 1.0);
        else if (spot === "sofa") dest.set(0.1 + slot * 0.55, 0, 2.2);
        else dest.copy(a.seat);

        pathAt(a.seat, dest, k, pos, ahead);
        a.root.position.copy(pos);

        const sitting = !standing || (spot === "sofa" && k === 1);
        if (standing && walking) {
          pathAt(a.seat, dest, Math.min(1, Math.max(0, k + (going ? 0.02 : -0.02))), ahead, tmp);
          const dx = ahead.x - pos.x;
          const dz = ahead.z - pos.z;
          if (dx * dx + dz * dz > 1e-8) a.root.rotation.set(0, Math.atan2(-dx, -dz), 0);
        } else if (atCoffee) {
          // Turn slightly toward the studio while sipping coffee so camera sees mug & expression
          a.root.rotation.set(0, Math.PI * 0.78, 0);
        } else {
          a.root.rotation.set(0, 0, 0);
        }

        a.root.position.y = spot === "sofa" && k === 1 ? -0.05 : 0;
        a.label.set(pos.x, (standing && !sitting ? 1.95 : cinematic ? 1.75 : 2.1) + hk * 2, pos.z);
        if (reduce) continue;

        const s = Math.sin(t * 9 + a.phase);
        if (!sitting) {
          const bob = walking ? 0.03 * Math.abs(s) : 0;
          a.body.position.y = 0.98 + bob;
          a.head.position.y = 1.48 + hk + bob;
          a.armL.position.y = a.armR.position.y = 1.18 + bob;
          a.legL.position.y = a.legR.position.y = 0.7;
          a.legL.rotation.set(walking ? 0.6 * s : 0, 0, 0);
          a.legR.rotation.set(walking ? -0.6 * s : 0, 0, 0);
          a.armL.rotation.set(walking ? -0.5 * s : 0, 0, 0.08);
          if (atCoffee) {
            a.armR.rotation.set(1.05 + 0.16 * Math.max(0, Math.sin(t * 2.2 + a.phase)), 0, -0.14);
            a.head.rotation.set(0.06 * Math.sin(t * 1.5 + a.phase), 0.2 * Math.sin(t * 0.7 + a.phase), 0);
          } else {
            a.armR.rotation.set(walking ? 0.5 * s : 0, 0, -0.08);
            a.head.rotation.set(walking ? 0 : 0.14, 0, 0);
          }
        } else {
          a.legL.position.y = a.legR.position.y = 0.62;
          a.legL.rotation.set(1.38, 0, 0);
          a.legR.rotation.set(1.38, 0, 0);
          a.body.position.y = 0.92;
          a.head.position.y = 1.42 + hk;
          a.armL.position.y = a.armR.position.y = 1.12;
          if (busy) {
            a.armL.rotation.set(1.12 + 0.12 * Math.sin(t * 16 + a.phase), 0, 0.1);
            a.armR.rotation.set(1.12 + 0.12 * Math.sin(t * 16 + a.phase + 2), 0, -0.1);
            a.body.position.y = 0.92 + 0.012 * Math.abs(s);
            a.head.rotation.set(-0.08 + 0.04 * Math.sin(t * 3 + a.phase), 0.08 * Math.sin(t * 1.3 + a.phase), 0);
          } else if (act === "belajar") {
            a.armL.rotation.set(0.92, 0, 0.2);
            a.armR.rotation.set(0.92 + 0.2 * Math.max(0, Math.sin(t * 0.8 + a.phase)), 0, -0.2);
            a.head.rotation.set(-0.32 + 0.04 * Math.sin(t * 1.2 + a.phase), -0.26, 0);
          } else {
            a.armL.rotation.set(0.48, 0, 0.12);
            a.armR.rotation.set(0.48, 0, -0.12);
            a.body.position.y = 0.92 + 0.01 * Math.sin(t * 1.6 + a.phase);
            a.head.rotation.set(0, 0.45 * Math.sin(t * 0.4 + a.phase), 0);
          }
        }
      }
    };

    const draw = (t: number) => {
      placeCamera(t);
      applyState(t);
      renderer.render(scene, camera);
      for (const a of actors) {
        place(anchors.current?.get(a.key), labelAt.set(a.label.x, a.label.y + naik, a.label.z));
      }
      place(boardAnchor.current, boardAt);
      live.current.dirty = false;
    };

    let lastT = 0;
    if (drive) drive.current = (t: number) => draw((lastT = t));
    if (manual) redraw = () => draw(lastT);

    let raf = 0;
    let running = true;
    let visible = true;
    let last = 0;
    const minGap = !highQuality && touch ? 1000 / 30 : 0;
    const start = performance.now();

    const frame = (now: number) => {
      raf = 0;
      if (!running || !visible || document.hidden) return;
      if (now - last >= minGap) {
        last = now;
        draw((now - start) / 1000);
      }
      if (!reduce || performance.now() < userHoldUntil) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!manual && !raf && running) raf = requestAnimationFrame(frame);
    };
    kickFn = kick;

    const poll = reduce ? window.setInterval(() => live.current.dirty && kick(), 250) : 0;
    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      if (visible) kick();
    });
    io.observe(el);

    const onVis = () => !document.hidden && kick();
    document.addEventListener("visibilitychange", onVis);
    const onLost = (e: Event) => {
      e.preventDefault();
      onFail?.();
    };
    dom.addEventListener("webglcontextlost", onLost);

    if (manual) draw(0);
    kick();
    onReady?.();

    return () => {
      running = false;
      syncScreensRef.current = null;
      kickFn = null;
      if (drive) drive.current = null;
      if (raf) cancelAnimationFrame(raf);
      window.clearInterval(poll);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("dblclick", onDblClick);
      dom.removeEventListener("contextmenu", onContextMenu);
      dom.removeEventListener("webglcontextlost", onLost);
      for (const d of disposables) d.dispose();
      K.dispose();
      renderer.dispose();
      dom.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desks.map((d) => d.desk.key).join(","), cinematic, manual, gaya, quality]);

  return <div ref={host} className="ko-canvas" />;
}
