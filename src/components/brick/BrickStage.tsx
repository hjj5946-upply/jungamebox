import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import cyclopsImg from "../../assets/brick/cyclops.webp";
import emberImg from "../../assets/brick/ember.webp";
import frostImg from "../../assets/brick/frost.webp";
import kingImg from "../../assets/brick/king.webp";
import {
  BOSS_SIZE, BOSSES, CLEAR_BONUS, COLS, createShot, hpAt, isBrick, MIN_ANGLE, PATTERNS, radiusOf, ROWS, STEP, trace, TRAITS, wallMax,
  type Attack, type Boss, type Brick, type Cell, type Game, type Shot, type Trait,
} from "./engine";
import { ZONES } from "./field";
import { BALL_TONES, ZONE_LOOKS } from "./looks";
import { FAMILIES, familyCount, PERKS, SET_AT, type Family } from "./perks";

export type BrickStageHandle = { recall: () => void; choose: (index: number) => void };
/** 쏘는 동안 바뀌는 값. pick 이 있으면 강화를 고를 차례다 */
export type Progress = { level: number; xp: number; perks: number[]; pick: Shot["pick"]; focus: number };

type Props = {
  ref: Ref<BrickStageHandle>;
  game: Game;
  onShoot: () => void;
  onProgress: (progress: Progress) => void;
  onSettle: (game: Game) => void;
};

const FOOT = 34 + 56; // 장벽 자리 + 파편이 잘리지 않게 아래 바(3.5rem)까지 더 그리는 높이
const SLIDE_MS = 300;
const FONT = "Pretendard, sans-serif";
const MAX_SHARDS = 260;
const BURN_MS = 420; // 불붙은 벽돌이 타는 모습을 보여 주는 시간
const BOSS_COLORS = ["#f0364a", "#8a4bf0", "#ffa51f", "#2f9bff"];
const BOSS_IMAGES = [emberImg, cyclopsImg, kingImg, frostImg]; // 순서는 engine 의 BOSSES
const SHELL_SECONDS = 0.42;
const LEVEL_MS = 380; // "레벨 업!"이 보이고 나서 고르는 창이 뜨기까지

/** 자리가 좁은 벽돌 위의 숫자 */
const short = (hp: number) =>
  hp < 10_000 ? `${hp}` : hp < 1e6 ? `${Math.floor(hp / 1000)}K` : hp < 1e9 ? `${(hp / 1e6).toFixed(hp < 1e7 ? 1 : 0)}M` : `${Math.floor(hp / 1e9)}B`;

type Shard = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; life: number; color: string };
type Pop = { text: string; x: number; y: number; age: number; life: number; size: number; color: string };
type Bolt = { row: number; col: number; age: number };
/** 장벽으로 날아가는 포탄이나 떨어지는 벽돌 */
type Shell = Attack & { age: number };
type Banner = { title: string; hint: string; color: string; at: number };
/** 보스가 그려지는 자리. 실제 자리로 미끄러지듯 따라간다 */
type Actor = { id: number; x: number; y: number; hit: number; block: number };

/** 단단할수록 구역의 두 번째 색에 가까워진다. 그림을 다시 쓰려고 6도 단위로 끊는다 */
const hueOf = (ratio: number, zone: number) => {
  const { hue, span } = ZONE_LOOKS[zone];
  return (Math.round((hue + Math.min(1.5, ratio) * span) / 6) * 6 + 360) % 360;
};

/** 벽돌의 금. 체력이 줄면 앞에서부터 나타난다. 가운데가 0 인 좌표 */
const CRACKS = [
  [[-0.44, -0.2], [-0.24, -0.12], [-0.28, 0.06], [-0.12, 0.2], [-0.16, 0.42]],
  [[0.18, -0.44], [0.1, -0.26], [0.28, -0.14], [0.2, 0.04], [0.44, 0.14]],
  [[0.44, 0.3], [0.24, 0.24], [0.14, 0.34], [0.06, 0.24]],
];
const NOTICE_GOLD = "#f59e0b";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** 유리 벽돌 그림. 색과 종류마다 한 번만 그려 둔다 */
function createBrickArt(px: number) {
  const cache = new Map<string, HTMLCanvasElement>();
  return (kind: "brick" | "bomb" | "bolt" | "chest" | "pouch" | "prism", hue: number) => {
    const key = kind === "brick" ? `${hue}` : kind;
    const cached = cache.get(key);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.ceil(px);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const [top, bottom, edge] =
        kind === "bomb" ? ["#4b5063", "#23252f", "#ff8a3d"]
        : kind === "bolt" ? ["#ffe36b", "#f5a90b", "#fff6c9"]
        : kind === "chest" ? ["#d98a45", "#8a4a1d", "#ffd45c"]
        : kind === "pouch" ? ["#5eead4", "#0d9488", "#ccfbf1"]
        : kind === "prism" ? ["#ffffff", "#e9d5ff", "#ffffff"]
        : [`hsl(${hue} 92% 68%)`, `hsl(${hue + 14} 78% 47%)`, `hsl(${hue} 100% 86%)`];
      const pad = px * 0.035;
      const size = px - pad * 2;
      const r = px * 0.2;
      // 아래로 살짝 보이는 두께
      ctx.fillStyle = kind === "brick" ? `hsl(${hue + 14} 70% 33%)` : kind === "bomb" ? "#111218" : kind === "chest" ? "#5b2d0e" : kind === "pouch" ? "#115e59" : kind === "prism" ? "#7e22ce" : "#b26a00";
      roundRect(ctx, pad, pad + px * 0.03, size, size - px * 0.03, r);
      ctx.fill();
      const fill = ctx.createLinearGradient(0, pad, 0, px - pad);
      fill.addColorStop(0, top);
      fill.addColorStop(1, bottom);
      if (kind === "prism") {
        const rainbow = ctx.createLinearGradient(0, 0, px, px);
        ["#fb7185", "#fbbf24", "#4ade80", "#38bdf8", "#a78bfa"].forEach((color, i) => rainbow.addColorStop(i / 4, color));
        ctx.fillStyle = rainbow;
      } else ctx.fillStyle = fill;
      roundRect(ctx, pad, pad, size, size - px * 0.06, r);
      ctx.fill();
      ctx.save();
      ctx.clip();
      const shine = ctx.createLinearGradient(0, pad, 0, px * 0.5);
      shine.addColorStop(0, "rgba(255,255,255,0.6)");
      shine.addColorStop(1, "rgba(255,255,255,0.04)");
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.ellipse(px * 0.42, px * 0.08, px * 0.62, px * 0.3, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = edge;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = px * 0.03;
      roundRect(ctx, pad + px * 0.02, pad + px * 0.02, size - px * 0.04, size - px * 0.1, r * 0.9);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (kind === "chest") {
        ctx.fillStyle = "#ffc933";
        ctx.fillRect(pad, px * 0.36, size, px * 0.09);
        ctx.fillRect(px * 0.16, pad, px * 0.09, size - px * 0.06);
        ctx.fillRect(px * 0.75, pad, px * 0.09, size - px * 0.06);
        roundRect(ctx, px * 0.39, px * 0.28, px * 0.22, px * 0.26, px * 0.05);
        ctx.fill();
        ctx.fillStyle = "#6b3410";
        ctx.beginPath();
        ctx.arc(px * 0.5, px * 0.38, px * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(px * 0.48, px * 0.38, px * 0.04, px * 0.1);
      } else if (kind === "pouch") {
        for (const [x, y] of [[0.34, 0.3], [0.66, 0.3], [0.5, 0.22]]) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(px * x, px * y, px * 0.11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#0f766e";
          ctx.lineWidth = px * 0.025;
          ctx.stroke();
        }
      } else if (kind === "prism") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const far = px * (i % 2 ? 0.08 : 0.18);
          ctx.lineTo(px * 0.5 + Math.sin((i * Math.PI) / 5) * far, px * 0.29 - Math.cos((i * Math.PI) / 5) * far);
        }
        ctx.fill();
      } else if (kind === "bomb") {
        ctx.fillStyle = "#ff8a3d";
        ctx.beginPath();
        ctx.arc(px * 0.5, px * 0.33, px * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffd9a8";
        ctx.lineWidth = px * 0.045;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px * 0.59, px * 0.23);
        ctx.quadraticCurveTo(px * 0.66, px * 0.12, px * 0.75, px * 0.19);
        ctx.stroke();
      } else if (kind === "bolt") {
        ctx.fillStyle = "#7a3b00";
        ctx.beginPath();
        for (const [x, y] of [[0.56, 0.1], [0.36, 0.34], [0.49, 0.34], [0.43, 0.54], [0.65, 0.27], [0.52, 0.27]]) ctx.lineTo(px * x, px * y);
        ctx.closePath();
        ctx.fill();
      }
    }
    cache.set(key, canvas);
    return canvas;
  };
}

/** 보스 그림과, 맞았을 때 겹치는 하얀 그림자 */
function createBossArt() {
  const load = (src: string) => {
    const image = new Image();
    const white = document.createElement("canvas");
    image.onload = () => {
      white.width = image.width;
      white.height = image.height;
      const ctx = white.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, white.width, white.height);
    };
    image.src = src;
    return { image, white };
  };
  const art = BOSS_IMAGES.map(load);
  return (boss: Boss) => art[boss.skin];
}

const zoneBanner = (zone: number): Banner => ({ title: ZONES[zone].name, hint: ZONES[zone].hint, color: ZONE_LOOKS[zone].glow, at: performance.now() });

/** 벽돌, 보스, 공, 조준선. 쏘고 나서 공이 모두 떨어질 때까지는 여기서 진행하고 결과만 알린다 */
export default function BrickStage({ ref, game, onShoot, onProgress, onSettle }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef(game);
  const shotRef = useRef<Shot | null>(null);
  const aimRef = useRef<number | null>(null);
  const boardRef = useRef({ cell: 40, ox: 0, oy: 0 });
  const slideAtRef = useRef(-SLIDE_MS);
  const flownRef = useRef(0);
  const bannerRef = useRef<Banner | null>(null);
  const callbacksRef = useRef({ onShoot, onProgress, onSettle });

  useEffect(() => {
    callbacksRef.current = { onShoot, onProgress, onSettle };
  });

  useEffect(() => {
    // 새 판이면 첫 줄이 내려오는 모습부터 보여 준다
    if (game !== gameRef.current && game.round === 1) slideAtRef.current = performance.now();
    if (game.round === 1) bannerRef.current = zoneBanner(game.zone);
    gameRef.current = game;
  }, [game]);

  useImperativeHandle(ref, () => ({
    recall: () => shotRef.current?.recall(),
    choose: (index) => shotRef.current?.choose(index),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const frameBox = canvas?.parentElement;
    if (!canvas || !frameBox || !ctx) return;

    const sparks = createSparks();
    const bossArt = createBossArt();
    let actor: Actor | null = null;
    const flash = new Float32Array(COLS * ROWS);
    let slowUntil = 0;
    let burnUntil = 0;
    /** 폭주가 켜진 정도. 0 에서 1 로 서서히 달아오른다 */
    let heat = 0;
    let bossShown = 1; // 위쪽 막대에 보이는 보스 체력. 맞은 만큼 뒤늦게 줄어든다
    let shells: Shell[] = [];
    let orbs: { x: number; y: number; age: number }[] = [];
    // 화면에 보이는 장벽 체력. 포탄이 닿을 때마다 줄어든다
    let wallShown = gameRef.current.wall;
    let wallHit = 0;
    // 페이지에 마지막으로 알린 값
    let told = { level: 0, xp: -1, perks: gameRef.current.perks, pick: null as Shot["pick"], focus: -1 };
    let pickAt = 0;
    let shards: Shard[] = [];
    let pops: Pop[] = [];
    let bolts: Bolt[] = [];
    let streaks: { x: number; y: number; age: number; up?: boolean }[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let art = createBrickArt(80);
    let shake = 0;
    let rest = 0;
    let last = performance.now();
    // 이미 끝난 판을 다시 그릴 일은 없으므로 0 에서 시작한다
    let overAt = 0;
    let buzzedAt = 0;
    let raf = 0;

    const stopFit = fitCanvas(canvas, frameBox, (w, h, ratio) => {
      width = w;
      height = h;
      dpr = ratio;
      const cell = Math.min(w / COLS, (h - FOOT - 6) / ROWS);
      boardRef.current = { cell, ox: (w - cell * COLS) / 2, oy: h - FOOT - cell * ROWS };
      art = createBrickArt(cell * ratio);
    });

    const colorOf = (cell: NonNullable<Cell>, full: number) =>
      cell.kind === "bomb" ? "#ff8a3d" : cell.kind === "bolt" || cell.kind === "chest" ? "#ffc933" : `hsl(${hueOf(cell.hp / full, gameRef.current.zone)} 88% 62%)`;

    const shatter = (index: number, color: string, count: number) => {
      const cx = (index % COLS) + 0.5;
      const cy = Math.floor(index / COLS) + 0.5;
      for (let i = 0; i < count && shards.length < MAX_SHARDS; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 5;
        shards.push({
          x: cx + (Math.random() - 0.5) * 0.7, y: cy + (Math.random() - 0.5) * 0.7,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2.5,
          turn: angle, spin: (Math.random() - 0.5) * 16, size: 0.1 + Math.random() * 0.17, life: 1, color,
        });
      }
    };

    const buzz = (ms: number, now: number) => {
      if (now - buzzedAt < 45) return;
      buzzedAt = now;
      vibrate(ms);
    };

    const readEvents = (shot: Shot, now: number) => {
      const full = hpAt(gameRef.current.round);
      for (const event of shot.events) {
        if (event.type === "hit") {
          flash[event.index] = 1;
          if (event.crit) {
            sparks.burst(event.x, event.y, "#ffc933", 5, 6, 0.1, 0.4);
            sparks.ring(event.x, event.y, "#ffc933", 3, 0.25);
          }
          buzz(event.crit ? 12 : 4, now);
        } else if (event.type === "break") {
          const cx = (event.index % COLS) + 0.5;
          const cy = Math.floor(event.index / COLS) + 0.5;
          shatter(event.index, colorOf({ kind: event.kind, hp: full * 0.7 }, full), event.kind === "brick" ? 8 : 13);
          if (event.kind === "chest") {
            sparks.burst(cx, cy, "#ffc933", 40, 10, 0.18, 1);
            sparks.ring(cx, cy, "#ffc933", 9, 0.5);
            pops.push({ text: "보물 상자!", x: Math.min(COLS - 1.4, Math.max(1.4, cx)), y: cy, age: 0, life: 1.2, size: 0.55, color: NOTICE_GOLD });
            vibrate([30, 30, 80]);
          }
          if (event.frost) sparks.burst(cx, cy, "#7dd3fc", 12, 6, 0.12, 0.5);
          sparks.ring(cx, cy, "#ffffff", 3, 0.22);
          if (orbs.length < 40) orbs.push({ x: cx, y: cy, age: 0 });
          shake = Math.max(shake, 0.16);
          buzz(14, now);
        } else if (event.type === "blast" || event.type === "meteor") {
          const color = event.type === "blast" ? "#ff8a3d" : "#ff5a5a";
          shake = Math.max(shake, 0.9);
          sparks.burst(event.x, event.y, color, 26, 13, 0.16, 0.7);
          sparks.ring(event.x, event.y, color, event.type === "blast" && event.big ? 13 : 7, 0.4);
          sparks.ring(event.x, event.y, "#ffd36b", 4.5, 0.4);
          if (event.type === "meteor") streaks.push({ x: event.x, y: event.y, age: 0 });
          buzz(45, now);
        } else if (event.type === "bolt") {
          shake = Math.max(shake, 0.5);
          if (bolts.length < 8) bolts.push({ row: event.y, col: event.x, age: 0 });
          buzz(30, now);
        } else if (event.type === "burn") {
          const cx = (event.index % COLS) + 0.5;
          const cy = Math.floor(event.index / COLS) + 0.5;
          flash[event.index] = 1;
          sparks.burst(cx, cy, "#ff7a1a", 12, 5, 0.14, 0.5);
        } else if (event.type === "bossHit") {
          if (actor && event.blocked) actor.block = 1;
          else if (actor) actor.hit = 1;
          sparks.burst(event.x, event.y, event.blocked ? "#93c5fd" : event.crit ? "#ffc933" : "#ffffff", event.crit ? 8 : 3, 6, 0.1, 0.35);
          if (event.crit) sparks.ring(event.x, event.y, "#ffc933", 3, 0.25);
          buzz(event.crit ? 14 : 5, now);
        } else if (event.type === "bossBurn") {
          const { boss } = event;
          if (actor) actor.hit = 1;
          for (let i = 0; i < 3; i++) sparks.burst(boss.x + 0.4 + i * 0.6, boss.y + 0.6 + (i % 2) * 0.7, "#ff7a1a", 14, 7, 0.17, 0.6);
          shake = Math.max(shake, 0.4);
        } else if (event.type === "bossBreak") {
          const { boss } = event;
          const cx = boss.x + 1;
          const cy = boss.y + 1;
          shake = 1.5;
          for (let i = 0; i < BOSS_SIZE ** 2; i++) shatter((boss.y + (i % 2)) * COLS + boss.x + (i >> 1), BOSS_COLORS[boss.skin], 26);
          ["#facc15", "#f472b6", "#22d3ee", "#ffffff", "#a78bfa", "#fb923c"].forEach((color, i) => {
            sparks.burst(cx + (Math.random() - 0.5) * 2, cy + (Math.random() - 0.5) * 2, color, 26, 14, 0.2, 1.1);
            sparks.ring(cx, cy, color, 6 + i * 3, 0.7);
          });
          slowUntil = now + 900;
          pops.push({ text: "보스 격파!", x: COLS / 2, y: Math.max(3.4, cy), age: 0, life: 1.9, size: 0.95, color: "#f59e0b" });
          vibrate([80, 40, 80, 40, 260]);
        } else if (event.type === "level") {
          pops.push({ text: "레벨 업!", x: COLS / 2, y: 5.4, age: 0, life: 0.9, size: 0.8, color: "#ec4899" });
          sparks.ring(COLS / 2, 5.4, "#ec4899", 14, 0.5);
          vibrate([30, 30, 60]);
        } else if (event.type === "fever") {
          pops.push({ text: "폭주!", x: COLS / 2, y: 6.4, age: 0, life: 1.1, size: 1.1, color: "#f97316" });
          sparks.ring(COLS / 2, 6.4, "#f97316", 18, 0.6);
          shake = Math.max(shake, 0.8);
          vibrate([40, 30, 90]);
        } else if (event.type === "focus") {
          for (const speed of [4, 8, 13]) sparks.ring(event.x, event.y, "#f59e0b", speed, 0.45);
          sparks.burst(event.x, event.y, "#ffd36b", 24, 9, 0.14, 0.5);
          pops.push({ text: "집중!", x: Math.min(COLS - 1, Math.max(1, event.x)), y: event.y - 0.7, age: 0, life: 0.8, size: 0.6, color: NOTICE_GOLD });
          slowUntil = Math.max(slowUntil, now + 160); // 모이는 순간을 잠깐 붙잡는다
          vibrate([20, 20, 60]);
        } else if (event.type === "bump") {
          flash[event.index] = 1;
          sparks.ring((event.index % COLS) + 0.5, Math.floor(event.index / COLS) + 0.5, "#f472b6", 4, 0.2);
          buzz(8, now);
        } else if (event.type === "gate" || event.type === "gateEnd") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          flash[event.index] = 1;
          sparks.ring(x, y, "#a855f7", event.type === "gate" ? 3 : 7, 0.3);
          if (event.type === "gateEnd") sparks.burst(x, y, "#a855f7", 20, 7, 0.13, 0.6);
        } else if (event.type === "evolve") {
          const { name, family } = PERKS[event.index];
          pops.push({ text: "진화!", x: COLS / 2, y: 4.4, age: 0, life: 1.8, size: 0.8, color: "#d946ef" });
          pops.push({ text: name, x: COLS / 2, y: 5.7, age: 0, life: 1.8, size: 1.3, color: "#d946ef" });
          for (let i = 0; i < 4; i++) sparks.ring(COLS / 2, 5.4, i % 2 ? "#d946ef" : BALL_TONES[family][2], 7 + i * 5, 0.8);
          for (let i = 0; i < 6; i++) sparks.burst(0.8 + i * 1.1, 5.4, i % 2 ? "#d946ef" : BALL_TONES[family][2], 20, 11, 0.18, 1);
          shake = 1.2;
          slowUntil = now + 500;
          vibrate([60, 40, 60, 40, 200]);
        } else if (event.type === "rage") {
          const { boss } = event;
          pops.push({ text: "분노!", x: boss.x + 1, y: Math.max(1.8, boss.y - 0.1), age: 0, life: 1.6, size: 0.9, color: "#e11d48" });
          for (const speed of [6, 11, 17]) sparks.ring(boss.x + 1, boss.y + 1, "#f43f5e", speed, 0.6);
          sparks.burst(boss.x + 1, boss.y + 1, "#f43f5e", 50, 13, 0.18, 0.9);
          shake = 1.3;
          slowUntil = now + 450;
          vibrate([100, 50, 180]);
        } else if (event.type === "rocket") {
          streaks.push({ x: event.x, y: event.y, age: 0, up: true });
          sparks.burst(event.x, event.y, "#818cf8", 16, 9, 0.14, 0.5);
          sparks.ring(event.x, event.y, "#818cf8", 6, 0.3);
          shake = Math.max(shake, 0.4);
          buzz(20, now);
        } else if (event.type === "arrow" || event.type === "warp") {
          flash[event.index] = 1;
          sparks.ring((event.index % COLS) + 0.5, Math.floor(event.index / COLS) + 0.5, event.type === "arrow" ? "#22c55e" : "#0ea5e9", 3, 0.2);
        } else if (event.type === "heart") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          sparks.burst(x, y, "#fb7185", 18, 6, 0.13, 0.6);
          pops.push({ text: "장벽 회복", x: Math.min(COLS - 1, Math.max(1, x)), y, age: 0, life: 1, size: 0.4, color: "#e11d48" });
          buzz(20, now);
        } else if (event.type === "pouch") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          sparks.burst(x, y, "#2dd4bf", 24, 9, 0.14, 0.7);
          sparks.ring(x, y, "#2dd4bf", 8, 0.4);
          buzz(30, now);
        } else if (event.type === "prism") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          ["#fb7185", "#fbbf24", "#4ade80", "#38bdf8", "#a78bfa"].forEach((color, i) => {
            sparks.ring(x, y, color, 8 + i * 4, 0.6);
            sparks.burst(x, y, color, 12, 12, 0.15, 0.8);
          });
          flash.fill(1);
          shake = Math.max(shake, 0.9);
          vibrate([30, 20, 60]);
        } else if (event.type === "swept") {
          shatter(event.index, "#818cf8", 8);
        } else if (event.type === "spawn" || event.type === "freeze") {
          const color = event.type === "spawn" ? "#f472b6" : "#7dd3fc";
          sparks.ring((event.index % COLS) + 0.5, Math.floor(event.index / COLS) + 0.5, color, 3, 0.3);
        } else if (event.type === "item") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          sparks.burst(x, y, "#22c55e", 12, 5, 0.1, 0.5);
          pops.push({ text: "공 +1", x, y, age: 0, life: 0.8, size: 0.34, color: "#16a34a" });
          buzz(10, now);
        } else if (event.type === "split" || event.type === "rebound") {
          sparks.ring(event.x, event.y, event.type === "split" ? "#22d3ee" : "#22c55e", 2.5, 0.25);
        }
      }
      shot.events.length = 0;
    };

    /** 장벽이 맞는 순간 */
    const land = (shell: Shell) => {
      const x = shell.x;
      const y = ROWS + 0.25;
      if (shell.blocked) {
        sparks.ring(x, ROWS - 0.6, "#93c5fd", 4, 0.3);
        pops.push({ text: "막음!", x, y: ROWS - 0.7, age: 0, life: 0.7, size: 0.34, color: "#3b82f6" });
        return;
      }
      const heavy = shell.type !== "shell";
      wallShown = Math.max(0, wallShown - shell.damage);
      wallHit = 1;
      shake = Math.max(shake, heavy ? 1 : 0.55);
      sparks.burst(x, y, heavy ? "#ff5a5a" : "#ff9a3d", heavy ? 26 : 12, heavy ? 11 : 7, 0.15, 0.6);
      sparks.ring(x, y, "#ff5a5a", heavy ? 7 : 4, 0.35);
      if (heavy) shatter((ROWS - 1) * COLS + Math.min(COLS - 1, Math.floor(x)), "#f472b6", shell.type === "ram" ? 24 : 12);
      pops.push({ text: `-${shell.damage}`, x: Math.min(COLS - 0.5, Math.max(0.5, x)), y: ROWS - 0.5, age: 0, life: 0.9, size: heavy ? 0.55 : 0.4, color: "#ef4444" });
      vibrate(heavy ? 70 : 25);
    };

    /** 장벽이 곧 체력 막대다. 열 토막이 오른쪽부터 무너진다 */
    const drawWall = (perks: number[], dark: boolean, dt: number, fallen: boolean) => {
      wallHit = Math.max(0, wallHit - dt * 4);
      if (fallen) return;
      const size = boardRef.current.cell;
      const w = COLS * size;
      const top = ROWS * size + 3;
      const max = wallMax(perks);
      const left = Math.max(0, Math.min(1, wallShown / max));
      const hue = left > 0.5 ? 232 : left > 0.25 ? 32 : 350;
      const count = 10;
      const wide = w / count;
      const tall = 24;
      for (let i = 0; i < count; i++) {
        const fill = Math.max(0, Math.min(1, left * count - i));
        const x = i * wide + 1;
        ctx.fillStyle = dark ? "rgba(148,163,255,0.14)" : "rgba(71,85,160,0.14)";
        roundRect(ctx, x, top, wide - 2, tall, 5);
        ctx.fill();
        if (fill <= 0) continue;
        ctx.save();
        ctx.clip();
        ctx.fillStyle = `hsl(${hue} 62% ${dark ? 34 : 42}%)`;
        ctx.fillRect(x, top, (wide - 2) * fill, tall);
        ctx.fillStyle = `hsl(${hue} 80% ${(dark ? 55 : 62) + wallHit * 25}%)`;
        ctx.fillRect(x, top, (wide - 2) * fill, tall - 4);
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(x, top, (wide - 2) * fill, 5);
        ctx.restore();
      }
      const text = `장벽 ${Math.round(wallShown)} / ${max}`;
      ctx.font = `800 13px ${FONT}`;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(20,16,50,0.7)";
      ctx.lineWidth = 3.5;
      ctx.strokeText(text, w / 2, top + tall / 2);
      ctx.fillText(text, w / 2, top + tall / 2);
    };

    /** 특성마다 다른 무늬. 숫자보다 먼저 그린다 */
    const drawTrait = (trait: Trait, x: number, y: number, s: number, now: number) => {
      ctx.lineCap = "round";
      if (trait === "turret") {
        ctx.fillStyle = "#1e1b2e";
        roundRect(ctx, x - s * 0.24, y + s * 0.17, s * 0.48, s * 0.2, s * 0.08);
        ctx.fill();
        roundRect(ctx, x - s * 0.12, y + s * 0.26, s * 0.24, s * 0.28, s * 0.05);
        ctx.fill();
        ctx.fillStyle = "#ff5a3d";
        ctx.beginPath();
        ctx.arc(x, y + s * 0.47, s * (0.055 + Math.abs(Math.sin(now / 260)) * 0.025), 0, Math.PI * 2);
        ctx.fill();
      } else if (trait === "regen") {
        ctx.strokeStyle = `rgba(74,222,128,${0.65 + Math.sin(now / 240) * 0.35})`;
        ctx.lineWidth = s * 0.07;
        roundRect(ctx, x - s * 0.44, y - s * 0.44, s * 0.88, s * 0.86, s * 0.18);
        ctx.stroke();
        ctx.fillStyle = "#16a34a";
        ctx.beginPath();
        ctx.arc(x + s * 0.32, y - s * 0.32, s * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + s * 0.23, y - s * 0.35, s * 0.18, s * 0.06);
        ctx.fillRect(x + s * 0.29, y - s * 0.41, s * 0.06, s * 0.18);
      } else if (trait === "armor") {
        for (const [wide, color] of [[0.15, "#64748b"], [0.08, "#cbd5e1"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s * wide;
          roundRect(ctx, x - s * 0.41, y - s * 0.41, s * 0.82, s * 0.8, s * 0.14);
          ctx.stroke();
        }
        ctx.fillStyle = "#475569";
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.arc(x + dx * s * 0.37, y - s * 0.01 + dy * s * 0.36, s * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (trait === "runner") {
        const push = ((now / 500) % 1) * s * 0.07;
        for (const [wide, color] of [[0.13, "rgba(30,10,50,0.55)"], [0.07, "#fde047"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s * wide;
          for (const dy of [0.17, 0.29]) {
            ctx.beginPath();
            ctx.moveTo(x - s * 0.2, y + s * dy + push - s * 0.04);
            ctx.lineTo(x, y + s * dy + push + s * 0.06);
            ctx.lineTo(x + s * 0.2, y + s * dy + push - s * 0.04);
            ctx.stroke();
          }
        }
      } else {
        for (const [wide, color] of [[0.12, "rgba(30,10,50,0.5)"], [0.05, "#ffffff"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s * wide;
          ctx.beginPath();
          for (const [dx, dy] of [[0.06, -0.44], [-0.08, -0.28], [0.07, -0.12], [-0.07, 0.1], [0.08, 0.26], [-0.04, 0.4]]) ctx.lineTo(x + dx * s, y + dy * s);
          ctx.stroke();
        }
      }
    };

    /** 불붙은 벽돌과 보스 머리 위의 불꽃 */
    const drawFlames = (x: number, y: number, s: number, seed: number) => {
      const now = performance.now();
      for (let i = 0; i < 3; i++) {
        const lick = 0.2 + Math.abs(Math.sin(now / 130 + seed * 2 + i * 1.9)) * 0.16;
        const fx = x + (i - 1) * s * 0.27;
        for (const [scale, color] of [[1, "#ff6a1a"], [0.55, "#ffd84d"]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(fx - s * 0.12 * scale, y + s * 0.05);
          ctx.quadraticCurveTo(fx - s * 0.1 * scale, y - s * lick * 0.5 * scale, fx, y - s * lick * scale);
          ctx.quadraticCurveTo(fx + s * 0.1 * scale, y - s * lick * 0.5 * scale, fx + s * 0.12 * scale, y + s * 0.05);
          ctx.fill();
        }
      }
    };

    const drawBrick = (cell: Brick, index: number, full: number, drop: number) => {
      const size = boardRef.current.cell;
      const x = ((index % COLS) + 0.5) * size;
      const y = (Math.floor(index / COLS) + 0.5 + drop) * size;
      const lit = flash[index];
      const scale = 1 - lit * 0.07;
      const s = size * scale;
      ctx.drawImage(art(cell.kind, hueOf(cell.hp / full, gameRef.current.zone)), x - s / 2, y - s / 2, s, s);
      const left = cell.hp / (cell.max ?? cell.hp);
      const cracks = left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
      if (cracks) {
        ctx.lineCap = "round";
        for (const [shift, color] of [[0.02, "rgba(255,255,255,0.45)"], [0, "rgba(25,12,45,0.5)"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s * 0.035;
          ctx.beginPath();
          for (const line of CRACKS.slice(0, cracks)) line.forEach(([dx, dy], i) => (i ? ctx.lineTo(x + (dx + shift) * s, y + (dy + shift) * s) : ctx.moveTo(x + (dx + shift) * s, y + (dy + shift) * s)));
          ctx.stroke();
        }
      }
      if (lit > 0.05) {
        ctx.globalAlpha = lit * 0.55;
        ctx.fillStyle = "#ffffff";
        roundRect(ctx, x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.9, s * 0.2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (cell.frost) {
        ctx.fillStyle = "rgba(186,230,253,0.55)";
        roundRect(ctx, x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.9, s * 0.2);
        ctx.fill();
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = s * 0.05;
        ctx.stroke();
      }
      if (cell.burn) drawFlames(x, y - s * 0.36, s, index);
      if (cell.trait) drawTrait(cell.trait, x, y, s, performance.now());
      const text = short(cell.hp);
      const plain = cell.kind === "brick";
      const lift = plain ? (cell.trait === "turret" || cell.trait === "runner" ? -0.1 : 0) : 0.24;
      ctx.font = `800 ${s * (plain ? (text.length > 3 ? 0.3 : text.length > 2 ? 0.36 : 0.42) : 0.27)}px ${FONT}`;
      ctx.fillStyle = cell.kind === "bolt" ? "#5b2c00" : "#ffffff";
      if (cell.kind !== "bolt") {
        ctx.strokeStyle = "rgba(20,10,50,0.35)";
        ctx.lineWidth = s * 0.06;
        ctx.strokeText(text, x, y + s * lift);
      }
      ctx.fillText(text, x, y + s * lift);
    };

    const drawBoss = (boss: Boss, now: number, dt: number) => {
      const size = boardRef.current.cell;
      if (actor?.id !== boss.id) actor = { id: boss.id, x: boss.x, y: boss.y - 5, hit: 0, block: 0 };
      const follow = 1 - Math.exp(-dt * 10);
      actor.x += (boss.x - actor.x) * follow;
      actor.y += (boss.y - actor.y) * follow;
      actor.hit = Math.max(0, actor.hit - dt * 7);
      actor.block = Math.max(0, actor.block - dt * 5);
      const w = BOSS_SIZE * size;
      const h = BOSS_SIZE * size;
      const x = actor.x * size;
      const y = actor.y * size;
      const breathe = Math.sin(now / 380 + boss.id) * 0.018;
      const jolt = actor.hit * size * 0.05;
      const { image, white } = bossArt(boss);
      ctx.save();
      ctx.translate(x + w / 2 + (Math.random() - 0.5) * jolt, y + h);
      ctx.scale(1 - breathe + actor.hit * 0.02, 1 + breathe - actor.hit * 0.03);
      if (image.complete && image.naturalWidth) {
        ctx.drawImage(image, -w / 2, -h, w, h);
        if (actor.hit > 0.05 && white.width) {
          ctx.globalAlpha = actor.hit * 0.5;
          ctx.drawImage(white, -w / 2, -h, w, h);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();

      // 분노하면 붉은 기운이 맴돈다
      if (boss.rage) drawGlow(ctx, "#f43f5e", x + w / 2, y + h / 2, w * (0.85 + Math.sin(now / 110) * 0.06), 0.45);
      if (boss.burn) drawFlames(x + w / 2, y + h * 0.04, w * 0.8, 0);

      if (boss.shield) {
        const inset = size * 0.12;
        const from = boss.shield === "right" ? [x + w, y + inset] : [x, boss.shield === "left" ? y + inset : y + h];
        const to = boss.shield === "left" ? [x, y + h - inset] : boss.shield === "right" ? [x + w, y + h - inset] : [x + w, y + h];
        for (const [width2, color] of [[0.34, "rgba(96,165,250,0.35)"], [0.2, "#3b82f6"], [0.09, actor.block > 0.1 ? "#ffffff" : "#bfdbfe"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineCap = "round";
          ctx.lineWidth = size * width2 * (1 + actor.block * 0.5);
          ctx.beginPath();
          ctx.moveTo(from[0], from[1]);
          ctx.lineTo(to[0], to[1]);
          ctx.stroke();
        }
      }
    };

    /** 공을 둘로 늘리는 문. 남은 횟수만큼 테두리가 이어진다 */
    const drawGate = (cell: NonNullable<Cell>, x: number, y: number, s: number, now: number, lit: number) => {
      const r = s * (0.38 + lit * 0.05);
      drawGlow(ctx, "#a855f7", x, y, s * 0.75, 0.45 + lit * 0.4);
      ctx.fillStyle = "#7c3aed";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = "round";
      ctx.lineWidth = s * 0.07;
      ctx.strokeStyle = "#e9d5ff";
      const from = now / 700;
      ctx.beginPath();
      ctx.arc(x, y, r, from, from + Math.PI * 2 * Math.min(1, cell.hp / (cell.max ?? cell.hp)));
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${s * 0.36}px ${FONT}`;
      ctx.fillText("×2", x, y + s * 0.02);
    };

    const drawBumper = (x: number, y: number, s: number, lit: number) => {
      const r = s * (0.36 + lit * 0.07);
      for (const [scale, color] of [[1, "#be185d"], [0.86, "#f472b6"], [0.58, "#ffffff"], [0.4, lit > 0.1 ? "#facc15" : "#ec4899"]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    /** 맨 윗줄은 벽돌이 오지 않으므로 보스의 다음 공격과 체력을 크게 적는다 */
    const drawBossBar = (boss: Boss, dark: boolean, dt: number) => {
      const size = boardRef.current.cell;
      const w = COLS * size;
      const left = Math.max(0, boss.hp / boss.max);
      bossShown = left > bossShown ? left : bossShown + (left - bossShown) * (1 - Math.exp(-dt * 3));
      const bh = size * 0.4;
      const by = size * 0.5;
      ctx.fillStyle = dark ? "#2a2342" : "#3b2f55";
      roundRect(ctx, 0, by, w, bh, bh / 2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#fde68a";
      ctx.fillRect(0, by, w * bossShown, bh);
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(0, by, w * left, bh);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(0, by, w * left, bh * 0.4);
      ctx.restore();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(30,10,40,0.6)";
      ctx.lineWidth = 3;
      ctx.font = `800 ${Math.max(11, size * 0.27)}px ${FONT}`;
      for (const [align, x, text] of [["left", size * 0.22, BOSSES[boss.skin].name], ["right", w - size * 0.22, short(Math.max(0, boss.hp))]] as const) {
        ctx.textAlign = align;
        ctx.strokeText(text, x, by + bh * 0.54);
        ctx.fillText(text, x, by + bh * 0.54);
      }
      ctx.textAlign = "center";
      if (!boss.plan.length) return;
      const names = boss.plan.map((name) => PATTERNS[name].name).join(", ");
      const text = `다음 공격: ${names}${boss.plan.length === 1 ? ` - ${PATTERNS[boss.plan[0]].hint}` : ""}`;
      ctx.fillStyle = dark ? "#fda4af" : "#be123c";
      ctx.fillText(text, w / 2, size * 0.24, w);
    };

    /** 화살표, 순간이동 문, 하트 */
    const drawGadget = (kind: "arrow" | "portal" | "heart", x: number, y: number, s: number, now: number, lit: number) => {
      if (kind === "heart") {
        const r = s * (0.27 + Math.sin(now / 190) * 0.02);
        ctx.fillStyle = "#f43f5e";
        ctx.beginPath();
        ctx.moveTo(x, y + r);
        ctx.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.5, x, y - r * 0.45);
        ctx.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.9, y - r * 0.2, x, y + r);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.beginPath();
        ctx.arc(x - r * 0.5, y - r * 0.45, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (kind === "portal") {
        drawGlow(ctx, "#0ea5e9", x, y, s * 0.7, 0.5 + lit * 0.4);
        ctx.lineCap = "round";
        for (const [r, turn, color] of [[0.38, 1, "#0284c7"], [0.27, -1.6, "#38bdf8"], [0.15, 2.4, "#7dd3fc"]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = s * 0.085;
          ctx.beginPath();
          ctx.arc(x, y, s * r, (now / 500) * turn, (now / 500) * turn + 4.6);
          ctx.stroke();
        }
        return;
      }
      ctx.fillStyle = "#16a34a";
      roundRect(ctx, x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, s * 0.2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineCap = "round";
      ctx.lineWidth = s * (0.09 + lit * 0.04);
      const push = ((now / 600) % 1) * s * 0.08;
      for (const dy of [0.02, 0.22]) {
        ctx.beginPath();
        ctx.moveTo(x - s * 0.17, y + s * dy - push);
        ctx.lineTo(x, y + s * (dy - 0.17) - push);
        ctx.lineTo(x + s * 0.17, y + s * dy - push);
        ctx.stroke();
      }
    };

    /** 세 번 이상 걸은 길 가운데 가장 깊은 길. 공이 그 색으로 물든다 */
    let tone: Family | null = null;
    let tonePerks: number[] | null = null;
    const syncTone = (perks: number[]) => {
      if (perks === tonePerks) return;
      tonePerks = perks;
      let best = SET_AT - 1;
      tone = null;
      for (const family of Object.keys(FAMILIES) as Family[]) {
        const count = familyCount(perks, family);
        if (count > best) [best, tone] = [count, family];
      }
    };

    const drawBall = (x: number, y: number, r: number, dark: boolean, hot = false) => {
      const [light, deep, glow] = tone ? BALL_TONES[tone] : ["#2563eb", "#ffffff", dark ? "#22d3ee" : "#3b82f6"];
      drawGlow(ctx, hot ? "#f97316" : glow, x, y, r * (hot ? 3.6 : 2.8), dark || hot ? 0.6 : 0.4);
      ctx.fillStyle = hot ? "#fb5607" : dark ? deep : light;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (!dark) {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath();
        ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      let shot = shotRef.current;
      if (shot) {
        flownRef.current += dt;
        // 오래 걸리는 판은 점점 빨리 돌린다
        const flown = flownRef.current;
        const rate = flown < 2.5 ? 1 : flown < 5 ? 1.6 : flown < 9 ? 2.6 : 4;
        rest += dt * rate * (now < slowUntil ? 0.22 : 1);
        while (rest >= STEP && !shot.done && !shot.pick) {
          shot.step();
          rest -= STEP;
        }
        readEvents(shot, now);
        const { level, xp, perks, pick } = shot;
        const focus = Math.floor(shot.focus);
        if (pick) rest = 0;
        // 레벨 업 글자나 보스가 터지는 모습을 보여 준 뒤에 창을 띄운다
        if (pick && pick !== told.pick && !pickAt) pickAt = Math.max(slowUntil, now + (told.pick ? 0 : LEVEL_MS));
        const shown = pick && pickAt && now < pickAt ? null : pick;
        if (level !== told.level || xp !== told.xp || perks !== told.perks || shown !== told.pick || focus !== told.focus) {
          told = { level, xp, perks, pick: shown, focus };
          if (shown) pickAt = 0;
          callbacksRef.current.onProgress(told);
        }
        if (shot.done && !burnUntil) {
          // 다 떨어지면 불붙은 벽돌이 한 번 타고 나서 다음 라운드로 간다
          burnUntil = now + (shot.burn() ? BURN_MS : 1);
          readEvents(shot, now);
        } else if (shot.done && now >= burnUntil && now >= slowUntil) {
          burnUntil = 0;
          const { game: next, cleared, held, arrived, attacks, fresh, entered, surge } = shot.settle();
          // 하나씩 차례로 날아가게 조금씩 늦춘다
          shells = attacks.map((attack, i) => ({ ...attack, age: -Math.min(i, 12) * 0.07 }));
          if (held) pops.push({ text: "얼음 땡! 안 내려왔어요", x: COLS / 2, y: 5.2, age: 0, life: 1.5, size: 0.62, color: "#0ea5e9" });
          if (arrived) {
            bossShown = 1;
            bannerRef.current = { title: `${BOSSES[next.boss?.skin ?? 0].name} 등장!`, hint: "맨 위에 다음 공격이 나와요", color: "#f43f5e", at: now };
            shake = 1;
            vibrate([120, 60, 120, 60, 200]);
          } else if (fresh) {
            bannerRef.current = { title: `${TRAITS[fresh].name} 벽돌`, hint: TRAITS[fresh].hint, color: "#a855f7", at: now };
          } else if (surge) {
            bannerRef.current = { title: surge.name, hint: surge.hint, color: "#f59e0b", at: now };
            shake = 0.9;
            vibrate([40, 30, 40, 30, 80]);
          } else if (entered) {
            bannerRef.current = zoneBanner(next.zone);
          }
          if (cleared) {
            pops.push({ text: `올 클리어! 공 +${CLEAR_BONUS}`, x: COLS / 2, y: 4.2, age: 0, life: 1.6, size: 0.72, color: "#f59e0b" });
            for (let i = 0; i < 5; i++) sparks.burst(1 + i * 1.25, 3.4 + (i % 2), ["#f472b6", "#facc15", "#22d3ee", "#4ade80", "#a78bfa"][i], 26, 9, 0.16, 1);
            vibrate([40, 40, 40, 40, 120]);
          }
          shot = shotRef.current = null;
          gameRef.current = next;
          if (!held) slideAtRef.current = now;
          rest = 0;
          flash.fill(0);
          callbacksRef.current.onSettle(next);
        }
      }

      const current = gameRef.current;
      const { cell: size, ox, oy } = boardRef.current;
      const { dark, ink, outline } = syncNeonTheme();
      const cells = shot?.cells ?? current.cells;
      const full = hpAt(current.round);
      const boss = shot ? shot.boss : current.boss;
      const perks = shot?.perks ?? current.perks;
      const radius = radiusOf(perks);
      syncTone(perks);

      for (const shell of shells) {
        const before = shell.age;
        shell.age += dt;
        const due = shell.type === "shell" ? SHELL_SECONDS : 0.12;
        if (before < due && shell.age >= due) land(shell);
      }
      shells = shells.filter((shell) => shell.age < (shell.type === "shell" ? SHELL_SECONDS : 0.12));
      if (!shells.length) {
        const wall = shot?.wall ?? current.wall;
        wallShown += (wall - wallShown) * (1 - Math.exp(-dt * 8));
        if (Math.abs(wall - wallShown) < 0.5) wallShown = wall;
      }

      shake = Math.max(0, shake - dt * 3);
      const jolt = shake * shake * 9;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(ox + (Math.random() - 0.5) * jolt, oy + (Math.random() - 0.5) * jolt);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // 테두리와 바닥선. 벽돌이 다음 턴에 장벽을 들이받을 때는 붉게 숨 쉰다
      const danger = !current.over && (cells.some((cell, i) => isBrick(cell) && i >= COLS * (ROWS - 2)) || (boss !== null && boss.y + BOSS_SIZE >= ROWS - 1));
      const w = COLS * size;
      const h = ROWS * size;
      const look = ZONE_LOOKS[current.zone];
      heat += ((shot?.fever ? 1 : 0) - heat) * (1 - Math.exp(-dt * 6));
      drawGlow(ctx, look.glow, w / 2, 0, w * 0.75, dark ? 0.2 : 0.16);
      // 구역마다 다른 것이 떠다닌다. 시간으로 자리를 정하므로 따로 기억할 것이 없다
      ctx.fillStyle = look.mote;
      for (let i = 0; i < 16; i++) {
        const t = (((now / 9000) * look.rise * (0.6 + (i % 5) * 0.2) + i * 0.377) % 1 + 1) % 1;
        const r = size * (0.035 + (i % 4) * 0.015);
        ctx.globalAlpha = Math.sin(t * Math.PI) * (dark ? 0.5 : 0.6);
        ctx.beginPath();
        ctx.arc(((i * 0.618) % 1) * w + Math.sin(now / 1100 + i * 2) * size * 0.3, t * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (heat > 0.02) {
        for (const x of [0, w]) drawGlow(ctx, "#f97316", x, h * 0.6, size * 3.4, heat * (0.35 + Math.sin(now / 90) * 0.1));
      }
      // 공이 튕기는 벽
      ctx.lineCap = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = heat > 0.3 ? "#f97316" : look.glow;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(1, h);
      ctx.arcTo(1, 1, size, 1, size * 0.35);
      ctx.arcTo(w - 1, 1, w - 1, size, size * 0.35);
      ctx.lineTo(w - 1, h);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (boss && !overAt) drawBossBar(boss, dark, dt);
      if (danger) {
        const pulse = 0.55 + Math.sin(now / 130) * 0.45;
        const red = ctx.createLinearGradient(0, h - size * 1.6, 0, h);
        red.addColorStop(0, "rgba(244,63,94,0)");
        red.addColorStop(1, `rgba(244,63,94,${0.32 * pulse})`);
        ctx.fillStyle = red;
        ctx.fillRect(0, h - size * 1.6, w, size * 1.6);
      }

      if (shot && shot.hits >= 10) {
        ctx.globalAlpha = (dark ? 0.2 : 0.14) + heat * 0.25;
        ctx.fillStyle = shot.fever ? "#f97316" : ink;
        ctx.font = `900 ${size * 1.9}px ${FONT}`;
        ctx.fillText(`${shot.hits}`, w / 2, h * 0.7);
        ctx.font = `900 ${size * 0.5}px ${FONT}`;
        ctx.fillText("HIT", w / 2, h * 0.7 + size * 1.2);
        ctx.globalAlpha = 1;
      }

      if (!shot && current.round < 3 && aimRef.current === null && !(bannerRef.current && now - bannerRef.current.at < 2000)) {
        ctx.globalAlpha = 0.6 + Math.sin(now / 300) * 0.25;
        ctx.fillStyle = ink;
        ctx.font = `800 ${size * 0.36}px ${FONT}`;
        ctx.fillText(current.round === 1 ? "누른 채 방향을 정하고" : "공이 날 때 벽돌을 누르면", w / 2, h * 0.73);
        ctx.fillText(current.round === 1 ? "손을 떼면 발사!" : "그곳으로 집중 사격!", w / 2, h * 0.73 + size * 0.5);
        ctx.globalAlpha = 1;
      }

      // 끝나면 아래 줄부터 와르르 무너진다
      if (current.over && !overAt && !shells.length) {
        overAt = now;
        shake = 1.6;
        for (let i = 0; i < COLS * 2; i++) shatter((ROWS - 1) * COLS + (i % COLS), "#818cf8", 8);
        sparks.ring(COLS / 2, ROWS, "#f43f5e", 18, 0.8);
      }
      if (!current.over) overAt = 0;
      const slide = Math.min(1, (now - slideAtRef.current) / SLIDE_MS);
      const drop = shot ? 0 : (1 - (1 - slide) ** 3) - 1;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (!cell) continue;
        flash[i] = Math.max(0, flash[i] - dt * 7);
        if (overAt) {
          const due = overAt + 300 + (ROWS - 1 - Math.floor(i / COLS)) * 90 + (i % COLS) * 14;
          if (now >= due) {
            if (now - dt * 1000 < due) shatter(i, isBrick(cell) ? colorOf(cell, full) : "#22c55e", 7);
            continue;
          }
        }
        if (isBrick(cell)) {
          drawBrick(cell, i, full, drop);
          continue;
        }
        const x = ((i % COLS) + 0.5) * size;
        const y = (Math.floor(i / COLS) + 0.5 + drop) * size;
        if (cell.kind === "gate") {
          drawGate(cell, x, y, size, now, flash[i]);
          continue;
        }
        if (cell.kind === "arrow" || cell.kind === "portal" || cell.kind === "heart") {
          drawGadget(cell.kind, x, y, size, now, flash[i]);
          continue;
        }
        if (cell.kind === "bumper") {
          drawBumper(x, y, size, flash[i]);
          continue;
        }
        // 주우면 늘어나는 공
        const r = size * 0.23 * (1 + Math.sin(now / 210 + i) * 0.07);
        drawGlow(ctx, "#3b82f6", x, y, r * 2, 0.35);
        ctx.fillStyle = dark ? "#ffffff" : "#2563eb";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dark ? "#1d4ed8" : "#ffffff";
        ctx.font = `900 ${size * 0.23}px ${FONT}`;
        ctx.fillText("+1", x, y + size * 0.015);
      }

      if (!boss) actor = null;
      else if (!overAt || now < overAt + 500) drawBoss(boss, now, dt);
      drawWall(perks, dark, dt, overAt > 0);

      const ballR = radius * size;
      const aim = aimRef.current;
      if (aim !== null && !shot) {
        const { points, hit, target } = trace(current, aim);
        // 처음 맞힐 벽돌
        if (target >= 0 && target < cells.length) {
          ctx.strokeStyle = dark ? "#ffffff" : "#1d4ed8";
          ctx.lineWidth = size * 0.06;
          roundRect(ctx, (target % COLS) * size, Math.floor(target / COLS) * size, size, size, size * 0.22);
          ctx.stroke();
        }
        ctx.strokeStyle = dark ? "#a5f3fc" : "#2563eb";
        ctx.lineCap = "round";
        ctx.lineWidth = size * 0.075;
        ctx.setLineDash([0.01, size * 0.26]);
        ctx.lineDashOffset = -((now / 22) % (size * 0.26));
        ctx.beginPath();
        for (const point of points) ctx.lineTo(point.x * size, point.y * size);
        ctx.stroke();
        ctx.setLineDash([]);
        if (hit) {
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hit.x * size, hit.y * size, ballR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const floor = (ROWS - radius) * size;
      if (shot) {
        ctx.strokeStyle = shot.fever ? "rgba(251,146,60,0.55)" : tone ? `${BALL_TONES[tone][2]}88` : dark ? "rgba(103,232,249,0.4)" : "rgba(59,130,246,0.28)";
        ctx.lineCap = "round";
        ctx.lineWidth = ballR * 1.3;
        ctx.beginPath();
        for (const ball of shot.balls) {
          ctx.moveTo(ball.x * size, ball.y * size);
          ctx.lineTo((ball.x - ball.vx * 0.03) * size, (ball.y - ball.vy * 0.03) * size);
        }
        ctx.stroke();
        for (const ball of shot.balls) drawBall(ball.x * size, ball.y * size, ballR * (ball.comet ? 1.9 : 1), dark, shot.fever || ball.boost);
        if (shot.landing !== null) drawBall(shot.landing * size, floor, ballR, dark);
      }
      const waiting = shot ? shot.queue : current.balls;
      if (waiting > 0 && !current.over) {
        drawBall(current.x * size, floor, ballR, dark);
        ctx.fillStyle = ink;
        ctx.font = `800 15px ${FONT}`;
        // 공 옆에 남은 개수. 오른쪽 끝에서는 왼쪽에 적는다
        const side = current.x > COLS - 1 ? -1 : 1;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4;
        ctx.strokeText(`×${waiting}`, current.x * size + side * (ballR + 20), floor - 3);
        ctx.fillText(`×${waiting}`, current.x * size + side * (ballR + 20), floor - 3);
      }

      for (const bolt of bolts) {
        bolt.age += dt;
        const fade = 1 - bolt.age / 0.32;
        if (fade <= 0) continue;
        for (const across of [true, false]) {
          ctx.beginPath();
          const long = across ? COLS : ROWS;
          for (let i = 0; i <= long * 2; i++) {
            const wobble = (Math.random() - 0.5) * 0.35;
            if (across) ctx.lineTo((i / 2) * size, (bolt.row + wobble) * size);
            else ctx.lineTo((bolt.col + wobble) * size, (i / 2) * size);
          }
          ctx.globalAlpha = fade * 0.4;
          ctx.strokeStyle = "#ffc933";
          ctx.lineWidth = size * 0.3;
          ctx.stroke();
          ctx.globalAlpha = fade;
          ctx.strokeStyle = dark ? "#fffbe6" : "#f59e0b";
          ctx.lineWidth = size * 0.08;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      bolts = bolts.filter((bolt) => bolt.age < 0.32);

      for (const streak of streaks) {
        streak.age += dt;
        const fade = 1 - streak.age / 0.3;
        if (fade <= 0) continue;
        // 유성은 위에서, 성의 대포는 장벽에서 날아온다
        const fromX = streak.up ? COLS / 2 : streak.x + 2.6;
        const fromY = streak.up ? ROWS : streak.y - 5;
        const tail = ctx.createLinearGradient(streak.x * size, streak.y * size, fromX * size, fromY * size);
        tail.addColorStop(0, streak.up ? "#e0e7ff" : "#fff1b8");
        tail.addColorStop(0.25, streak.up ? "#818cf8" : "#ff7a3d");
        tail.addColorStop(1, streak.up ? "rgba(99,102,241,0)" : "rgba(255,70,70,0)");
        ctx.globalAlpha = fade;
        ctx.strokeStyle = tail;
        ctx.lineCap = "round";
        ctx.lineWidth = size * 0.4 * fade;
        ctx.beginPath();
        ctx.moveTo(streak.x * size, streak.y * size);
        ctx.lineTo(fromX * size, fromY * size);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      streaks = streaks.filter((streak) => streak.age < 0.3);

      for (const shell of shells) {
        if (shell.type !== "shell" || shell.age < 0) continue;
        const t = shell.age / SHELL_SECONDS;
        const goal = shell.blocked ? ROWS - 0.6 : ROWS + 0.1;
        const y = shell.y + (goal - shell.y) * t * t;
        drawGlow(ctx, "#ff5a3d", shell.x * size, y * size, size * 0.42, 0.8);
        ctx.strokeStyle = "rgba(255,138,61,0.6)";
        ctx.lineCap = "round";
        ctx.lineWidth = size * 0.16;
        ctx.beginPath();
        ctx.moveTo(shell.x * size, Math.max(shell.y, y - 0.9 * t) * size);
        ctx.lineTo(shell.x * size, y * size);
        ctx.stroke();
        ctx.fillStyle = "#3b1020";
        ctx.beginPath();
        ctx.arc(shell.x * size, y * size, size * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffd36b";
        ctx.beginPath();
        ctx.arc(shell.x * size, y * size, size * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }

      // 깬 벽돌에서 나온 경험치가 위쪽 막대로 빨려 간다
      for (const orb of orbs) {
        orb.age += dt;
        const t = Math.min(1, orb.age / 0.5) ** 2;
        ctx.fillStyle = "#ec4899";
        ctx.beginPath();
        ctx.arc((orb.x + (COLS / 2 - orb.x) * t * 0.6) * size, (orb.y + (-0.3 - orb.y) * t) * size, size * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      orbs = orbs.filter((orb) => orb.age < 0.5);

      for (const shard of shards) {
        shard.life -= dt * 1.5;
        shard.vy += 22 * dt;
        shard.x += shard.vx * dt;
        shard.y += shard.vy * dt;
        shard.turn += shard.spin * dt;
        if (shard.life <= 0) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, shard.life * 1.6);
        ctx.translate(shard.x * size, shard.y * size);
        ctx.rotate(shard.turn);
        ctx.fillStyle = shard.color;
        const s = shard.size * size;
        ctx.fillRect(-s / 2, -s / 2, s, s * 0.7);
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fillRect(-s / 2, -s / 2, s, s * 0.2);
        ctx.restore();
      }
      shards = shards.filter((shard) => shard.life > 0);

      ctx.save();
      ctx.scale(size, size);
      sparks.update(dt, 6);
      sparks.draw(ctx);
      ctx.restore();

      // 보스 등장과 새 벽돌 알림
      const banner = bannerRef.current;
      const since = banner ? (now - banner.at) / 1000 : 9;
      if (banner && since < 2) {
        const show = Math.min(1, since / 0.15) * Math.min(1, (2 - since) * 3);
        ctx.globalAlpha = show * (0.1 + 0.1 * Math.abs(Math.sin(since * 9)));
        ctx.fillStyle = banner.color;
        ctx.fillRect(-ox, -oy, width, height);
        ctx.globalAlpha = show * 0.92;
        const band = size * 1.7;
        const top = h * 0.55;
        ctx.fillStyle = "#1b1030";
        ctx.fillRect(-ox, top, width, band);
        ctx.fillStyle = banner.color;
        ctx.fillRect(-ox, top, width, 3);
        ctx.fillRect(-ox, top + band - 3, width, 3);
        ctx.globalAlpha = show;
        const enter = (1 - Math.min(1, since / 0.25)) ** 2 * size * 3;
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${size * 0.68}px ${FONT}`;
        ctx.fillText(banner.title, w / 2 - enter, top + band * 0.36);
        ctx.fillStyle = "#e9d5ff";
        ctx.font = `700 ${size * 0.33}px ${FONT}`;
        ctx.fillText(banner.hint, w / 2 + enter, top + band * 0.75);
        ctx.globalAlpha = 1;
      }

      for (const pop of pops) {
        pop.age += dt;
        const t = pop.age / pop.life;
        if (t >= 1) continue;
        const grow = Math.min(1, pop.age / 0.12);
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        ctx.font = `900 ${pop.size * size * (0.5 + grow * 0.5)}px ${FONT}`;
        ctx.strokeStyle = outline;
        ctx.lineWidth = size * 0.12;
        const y = (pop.y - t * 0.7) * size;
        ctx.strokeText(pop.text, pop.x * size, y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x * size, y);
      }
      ctx.globalAlpha = 1;
      pops = pops.filter((pop) => pop.age < pop.life);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, []);

  const ready = () => {
    const current = gameRef.current;
    return !shotRef.current && !current.over && performance.now() - slideAtRef.current >= SLIDE_MS;
  };

  /** 공에서 손가락 쪽으로. 공보다 아래를 가리키면 취소 */
  const aimAt = (event: PointerEvent<HTMLDivElement>) => {
    const { cell, ox, oy } = boardRef.current;
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - box.left - ox - gameRef.current.x * cell;
    const dy = oy + (ROWS - radiusOf(gameRef.current.perks)) * cell - (event.clientY - box.top);
    aimRef.current = dy < cell * 0.35 ? null : Math.min(Math.PI - MIN_ANGLE, Math.max(MIN_ANGLE, Math.atan2(dy, dx)));
  };

  return (
    <div
      onPointerDown={(event) => {
        if (!event.isPrimary) return;
        if (shotRef.current) {
          // 공이 나는 동안 누르면 그곳으로 집중 사격
          const { cell, ox, oy } = boardRef.current;
          const box = event.currentTarget.getBoundingClientRect();
          const x = (event.clientX - box.left - ox) / cell;
          const y = (event.clientY - box.top - oy) / cell;
          if (x > 0 && x < COLS && y > 0 && y < ROWS) shotRef.current.focusOn(x, y);
          return;
        }
        if (!ready()) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        aimAt(event);
      }}
      onPointerMove={(event) => {
        if (event.isPrimary && event.currentTarget.hasPointerCapture(event.pointerId)) aimAt(event);
      }}
      onPointerUp={(event) => {
        const angle = aimRef.current;
        if (!event.isPrimary || angle === null) return;
        aimRef.current = null;
        if (!ready()) return;
        shotRef.current = createShot(gameRef.current, angle);
        flownRef.current = 0;
        vibrate(20);
        onShoot();
      }}
      onPointerCancel={() => {
        aimRef.current = null;
      }}
      className="relative min-h-0 flex-1 cursor-crosshair touch-none select-none"
    >
      <span className="pointer-events-none absolute inset-x-0 -bottom-14 top-0 block">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </span>
    </div>
  );
}
