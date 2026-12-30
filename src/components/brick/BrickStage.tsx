import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import cyclopsImg from "../../assets/brick/cyclops.webp";
import emberImg from "../../assets/brick/ember.webp";
import frostImg from "../../assets/brick/frost.webp";
import kingImg from "../../assets/brick/king.webp";
import {
  BOSS_SIZE, CLEAR_BONUS, COLS, createShot, hpAt, isBrick, MIN_ANGLE, PATTERNS, radiusOf, ROWS, STEP, trace, TRAITS, wallMax,
  type Attack, type Boss, type Cell, type Game, type Shot, type Trait,
} from "./engine";

export type BrickStageHandle = { recall: () => void; choose: (index: number) => void };
/** 쏘는 동안 바뀌는 값. pick 이 있으면 강화를 고를 차례다 */
export type Progress = { level: number; xp: number; perks: number[]; pick: Shot["pick"] };

type Props = {
  ref: Ref<BrickStageHandle>;
  game: Game;
  onShoot: () => void;
  onProgress: (progress: Progress) => void;
  onSettle: (game: Game) => void;
};

const FOOT = 54 + 56; // 장벽 자리 + 파편이 잘리지 않게 아래 바(3.5rem)까지 더 그리는 높이
const SLIDE_MS = 300;
const FONT = "Pretendard, sans-serif";
const MAX_SHARDS = 260;
const BURN_MS = 420; // 불붙은 벽돌이 타는 모습을 보여 주는 시간
const BOSS_COLORS = ["#f0364a", "#8a4bf0", "#ffa51f", "#2f9bff"];
const BOSS_IMAGES = [emberImg, cyclopsImg, kingImg, frostImg]; // 순서는 engine 의 BOSS_SKINS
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

/** 단단할수록 하늘색 → 보라 → 분홍 → 주황 */
const hueOf = (ratio: number) => Math.round((190 + Math.min(1.5, ratio) * 135) / 8) * 8;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** 유리 벽돌 그림. 색과 종류마다 한 번만 그려 둔다 */
function createBrickArt(px: number) {
  const cache = new Map<string, HTMLCanvasElement>();
  return (kind: "brick" | "bomb" | "bolt", hue: number) => {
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
        : [`hsl(${hue} 92% 68%)`, `hsl(${hue + 14} 78% 47%)`, `hsl(${hue} 100% 86%)`];
      const pad = px * 0.035;
      const size = px - pad * 2;
      const r = px * 0.2;
      // 아래로 살짝 보이는 두께
      ctx.fillStyle = kind === "brick" ? `hsl(${hue + 14} 70% 33%)` : kind === "bomb" ? "#111218" : "#b26a00";
      roundRect(ctx, pad, pad + px * 0.03, size, size - px * 0.03, r);
      ctx.fill();
      const fill = ctx.createLinearGradient(0, pad, 0, px - pad);
      fill.addColorStop(0, top);
      fill.addColorStop(1, bottom);
      ctx.fillStyle = fill;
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
      if (kind === "bomb") {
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

/** 벽돌, 보스, 공, 조준선. 쏘고 나서 공이 모두 떨어질 때까지는 여기서 진행하고 결과만 알린다 */
export default function BrickStage({ ref, game, onShoot, onProgress, onSettle }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef(game);
  const shotRef = useRef<Shot | null>(null);
  const aimRef = useRef<number | null>(null);
  const boardRef = useRef({ cell: 40, ox: 0, oy: 0 });
  const slideAtRef = useRef(-SLIDE_MS);
  const flownRef = useRef(0);
  const callbacksRef = useRef({ onShoot, onProgress, onSettle });

  useEffect(() => {
    callbacksRef.current = { onShoot, onProgress, onSettle };
  });

  useEffect(() => {
    // 새 판이면 첫 줄이 내려오는 모습부터 보여 준다
    if (game !== gameRef.current && game.round === 1) slideAtRef.current = performance.now();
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
    let banner: Banner | null = null;
    let shells: Shell[] = [];
    let orbs: { x: number; y: number; age: number }[] = [];
    // 화면에 보이는 장벽 체력. 포탄이 닿을 때마다 줄어든다
    let wallShown = gameRef.current.wall;
    let wallHit = 0;
    // 페이지에 마지막으로 알린 값
    let told = { level: 0, xp: -1, perks: gameRef.current.perks, pick: null as Shot["pick"] };
    let pickAt = 0;
    let shards: Shard[] = [];
    let pops: Pop[] = [];
    let bolts: Bolt[] = [];
    let streaks: { x: number; y: number; age: number }[] = [];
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
      cell.kind === "bomb" ? "#ff8a3d" : cell.kind === "bolt" ? "#ffc933" : `hsl(${hueOf(cell.hp / full)} 88% 62%)`;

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

    const drawWall = (perks: number[], dark: boolean, dt: number, fallen: boolean) => {
      const size = boardRef.current.cell;
      const w = COLS * size;
      const top = ROWS * size + 3;
      const max = wallMax(perks);
      const left = Math.max(0, Math.min(1, wallShown / max));
      wallHit = Math.max(0, wallHit - dt * 4);
      if (!fallen) {
        const hue = left > 0.5 ? 232 : left > 0.25 ? 32 : 350;
        const rowH = 13;
        for (let row = 0; row < 2; row++) {
          const wide = w / 8;
          for (let i = 0; i <= 8; i++) {
            // 체력이 줄수록 군데군데 벽돌이 빠진다
            if (((i * 7 + row * 5) % 17) / 17 > left + 0.12) continue;
            const from = Math.max(0, (i - row / 2) * wide);
            const to = Math.min(w, (i + 1 - row / 2) * wide);
            if (to - from < 4) continue;
            const y = top + row * rowH;
            ctx.fillStyle = `hsl(${hue} 60% ${dark ? 30 : 42}%)`;
            roundRect(ctx, from + 1, y + 1, to - from - 2, rowH - 1, 4);
            ctx.fill();
            ctx.fillStyle = `hsl(${hue} 78% ${(dark ? 52 : 64) + wallHit * 25}%)`;
            roundRect(ctx, from + 1, y + 1, to - from - 2, rowH - 4, 4);
            ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.35)";
            roundRect(ctx, from + 4, y + 2.5, to - from - 8, 2.5, 1.2);
            ctx.fill();
          }
        }
      }
      const by = top + 30;
      ctx.fillStyle = dark ? "rgba(148,163,255,0.22)" : "rgba(30,27,75,0.75)";
      roundRect(ctx, 4, by, w - 8, 15, 7.5);
      ctx.fill();
      if (left > 0) {
        ctx.fillStyle = left > 0.5 ? "#22c55e" : left > 0.25 ? "#f59e0b" : "#f43f5e";
        roundRect(ctx, 6, by + 2, Math.max(11, (w - 12) * left), 11, 5.5);
        ctx.fill();
      }
      ctx.font = `800 11px ${FONT}`;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(20,16,50,0.55)";
      ctx.lineWidth = 3;
      ctx.strokeText(`장벽 ${Math.round(wallShown)} / ${max}`, w / 2, by + 8);
      ctx.fillText(`장벽 ${Math.round(wallShown)} / ${max}`, w / 2, by + 8);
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

    const drawBrick = (cell: NonNullable<Cell>, index: number, full: number, drop: number) => {
      const size = boardRef.current.cell;
      const x = ((index % COLS) + 0.5) * size;
      const y = (Math.floor(index / COLS) + 0.5 + drop) * size;
      const lit = flash[index];
      const scale = 1 - lit * 0.07;
      const s = size * scale;
      if (cell.kind === "ball") return;
      ctx.drawImage(art(cell.kind, hueOf(cell.hp / full)), x - s / 2, y - s / 2, s, s);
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

      // 다음에 할 일을 미리 알려 준다
      if (boss.plan.length) {
        const text = boss.plan.map((name) => PATTERNS[name].name).join(" · ");
        ctx.font = `800 ${size * 0.25}px ${FONT}`;
        const fit = Math.min(1, (w * 0.86) / ctx.measureText(text).width);
        const wide = Math.min(w * 0.94, ctx.measureText(text).width + size * 0.3);
        ctx.fillStyle = "rgba(244,63,94,0.95)";
        roundRect(ctx, x + (w - wide) / 2, y - size * 0.02, wide, size * 0.36, size * 0.18);
        ctx.fill();
        ctx.font = `800 ${size * 0.25 * fit}px ${FONT}`;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, x + w / 2, y + size * 0.17);
      }

      // 체력
      const bar = w * 0.86;
      const bx = x + (w - bar) / 2;
      const by = y + h - size * 0.42; // 윗줄 숫자를 가리지 않게 몸 안쪽 아래
      ctx.fillStyle = "rgba(15,12,40,0.75)";
      roundRect(ctx, bx, by, bar, size * 0.24, size * 0.12);
      ctx.fill();
      const left = Math.max(0, boss.hp / boss.max);
      ctx.fillStyle = left > 0.5 ? "#22c55e" : left > 0.22 ? "#f59e0b" : "#f43f5e";
      roundRect(ctx, bx + 2, by + 2, Math.max(size * 0.2, (bar - 4) * left), size * 0.24 - 4, size * 0.1);
      ctx.fill();
      ctx.font = `800 ${size * 0.2}px ${FONT}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(short(Math.max(0, boss.hp)), x + w / 2, by + size * 0.125);
    };

    const drawBall = (x: number, y: number, r: number, dark: boolean) => {
      drawGlow(ctx, dark ? "#22d3ee" : "#3b82f6", x, y, r * 2.8, dark ? 0.6 : 0.4);
      ctx.fillStyle = dark ? "#ffffff" : "#2563eb";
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
        if (pick) rest = 0;
        // 레벨 업 글자나 보스가 터지는 모습을 보여 준 뒤에 창을 띄운다
        if (pick && pick !== told.pick && !pickAt) pickAt = Math.max(slowUntil, now + (told.pick ? 0 : LEVEL_MS));
        const shown = pick && pickAt && now < pickAt ? null : pick;
        if (level !== told.level || xp !== told.xp || perks !== told.perks || shown !== told.pick) {
          told = { level, xp, perks, pick: shown };
          if (shown) pickAt = 0;
          callbacksRef.current.onProgress(told);
        }
        if (shot.done && !burnUntil) {
          // 다 떨어지면 불붙은 벽돌이 한 번 타고 나서 다음 라운드로 간다
          burnUntil = now + (shot.burn() ? BURN_MS : 1);
          readEvents(shot, now);
        } else if (shot.done && now >= burnUntil && now >= slowUntil) {
          burnUntil = 0;
          const { game: next, cleared, held, arrived, attacks, fresh } = shot.settle();
          // 하나씩 차례로 날아가게 조금씩 늦춘다
          shells = attacks.map((attack, i) => ({ ...attack, age: -Math.min(i, 12) * 0.07 }));
          if (held) pops.push({ text: "얼음 땡! 안 내려왔어요", x: COLS / 2, y: 5.2, age: 0, life: 1.5, size: 0.62, color: "#0ea5e9" });
          if (arrived) {
            banner = { title: "보스 등장!", hint: "빨간 이름표가 다음 공격이에요", color: "#f43f5e", at: now };
            shake = 1;
            vibrate([120, 60, 120, 60, 200]);
          } else if (fresh) {
            banner = { title: `${TRAITS[fresh].name} 벽돌`, hint: TRAITS[fresh].hint, color: "#a855f7", at: now };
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
      ctx.lineWidth = 2;
      ctx.strokeStyle = dark ? "rgba(148,163,255,0.28)" : "rgba(71,85,160,0.22)";
      ctx.beginPath();
      ctx.moveTo(1, h);
      ctx.lineTo(1, 1);
      ctx.lineTo(w - 1, 1);
      ctx.lineTo(w - 1, h);
      ctx.stroke();
      if (danger) {
        const pulse = 0.55 + Math.sin(now / 130) * 0.45;
        const red = ctx.createLinearGradient(0, h - size * 1.6, 0, h);
        red.addColorStop(0, "rgba(244,63,94,0)");
        red.addColorStop(1, `rgba(244,63,94,${0.32 * pulse})`);
        ctx.fillStyle = red;
        ctx.fillRect(0, h - size * 1.6, w, size * 1.6);
      }
      ctx.strokeStyle = danger ? "#f43f5e" : dark ? "#7c8cff" : "#6474e5";
      ctx.beginPath();
      ctx.moveTo(0, h + 1);
      ctx.lineTo(w, h + 1);
      ctx.stroke();

      if (shot && shot.hits >= 10) {
        ctx.globalAlpha = dark ? 0.2 : 0.14;
        ctx.fillStyle = ink;
        ctx.font = `900 ${size * 1.9}px ${FONT}`;
        ctx.fillText(`${shot.hits}`, w / 2, h * 0.7);
        ctx.font = `900 ${size * 0.5}px ${FONT}`;
        ctx.fillText("HIT", w / 2, h * 0.7 + size * 1.2);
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
        const beat = 1 + Math.sin(now / 210 + i) * 0.08;
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = size * 0.05;
        ctx.beginPath();
        ctx.arc(x, y, size * 0.27 * beat, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = dark ? "#4ade80" : "#16a34a";
        ctx.font = `900 ${size * 0.27}px ${FONT}`;
        ctx.fillText("+1", x, y);
      }

      if (!boss) actor = null;
      else if (!overAt || now < overAt + 500) drawBoss(boss, now, dt);
      drawWall(perks, dark, dt, overAt > 0);

      const ballR = radius * size;
      const aim = aimRef.current;
      if (aim !== null && !shot) {
        const { points, hit } = trace(current, aim);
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
        ctx.strokeStyle = dark ? "rgba(103,232,249,0.4)" : "rgba(59,130,246,0.28)";
        ctx.lineCap = "round";
        ctx.lineWidth = ballR * 1.3;
        ctx.beginPath();
        for (const ball of shot.balls) {
          ctx.moveTo(ball.x * size, ball.y * size);
          ctx.lineTo((ball.x - ball.vx * 0.03) * size, (ball.y - ball.vy * 0.03) * size);
        }
        ctx.stroke();
        for (const ball of shot.balls) drawBall(ball.x * size, ball.y * size, ballR, dark);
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
        const tail = ctx.createLinearGradient(streak.x * size, streak.y * size, (streak.x + 2.6) * size, (streak.y - 5) * size);
        tail.addColorStop(0, "#fff1b8");
        tail.addColorStop(0.25, "#ff7a3d");
        tail.addColorStop(1, "rgba(255,70,70,0)");
        ctx.globalAlpha = fade;
        ctx.strokeStyle = tail;
        ctx.lineCap = "round";
        ctx.lineWidth = size * 0.4 * fade;
        ctx.beginPath();
        ctx.moveTo(streak.x * size, streak.y * size);
        ctx.lineTo((streak.x + 2.6) * size, (streak.y - 5) * size);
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
        if (!event.isPrimary || !ready()) return;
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
