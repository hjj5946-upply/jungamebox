import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { CLEAR_BONUS, COLS, createShot, hpAt, isBrick, MIN_ANGLE, RADIUS, ROWS, STEP, trace, type Cell, type Game, type Shot } from "./engine";

export type BrickStageHandle = { recall: () => void };

type Props = {
  ref: Ref<BrickStageHandle>;
  game: Game;
  onShoot: () => void;
  onSettle: (game: Game) => void;
};

const FOOT = 34 + 48; // 공 개수를 적는 자리 + 파편이 잘리지 않게 안내 줄까지 더 그리는 높이(-bottom-12)
const SLIDE_MS = 300;
const FONT = "Pretendard, sans-serif";
const MAX_SHARDS = 260;

type Shard = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; life: number; color: string };
type Pop = { text: string; x: number; y: number; age: number; life: number; size: number; color: string };
type Bolt = { row: number; col: number; age: number };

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

/** 벽돌, 공, 조준선. 쏘고 나서 공이 모두 떨어질 때까지는 여기서 진행하고 결과만 알린다 */
export default function BrickStage({ ref, game, onShoot, onSettle }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef(game);
  const shotRef = useRef<Shot | null>(null);
  const aimRef = useRef<number | null>(null);
  const boardRef = useRef({ cell: 40, ox: 0, oy: 0 });
  const slideAtRef = useRef(-SLIDE_MS);
  const flownRef = useRef(0);
  const callbacksRef = useRef({ onShoot, onSettle });

  useEffect(() => {
    callbacksRef.current = { onShoot, onSettle };
  });

  useEffect(() => {
    // 새 판이면 첫 줄이 내려오는 모습부터 보여 준다
    if (game !== gameRef.current && game.round === 1) slideAtRef.current = performance.now();
    gameRef.current = game;
  }, [game]);

  useImperativeHandle(ref, () => ({ recall: () => shotRef.current?.recall() }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const frameBox = canvas?.parentElement;
    if (!canvas || !frameBox || !ctx) return;

    const sparks = createSparks();
    const flash = new Float32Array(COLS * ROWS);
    let shards: Shard[] = [];
    let pops: Pop[] = [];
    let bolts: Bolt[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let art = createBrickArt(80);
    let shake = 0;
    let rest = 0;
    let last = performance.now();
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
          shatter(event.index, colorOf({ kind: event.kind, hp: full * 0.7 }, full), event.kind === "brick" ? 9 : 14);
          if (event.kind === "bomb") {
            shake = Math.max(shake, 1);
            sparks.burst(cx, cy, "#ff8a3d", 34, 13, 0.16, 0.7);
            sparks.ring(cx, cy, "#ff8a3d", 7, 0.4);
            sparks.ring(cx, cy, "#ffd36b", 4.5, 0.4);
            vibrate([30, 20, 50]);
          } else if (event.kind === "bolt") {
            shake = Math.max(shake, 0.6);
            bolts.push({ row: cy, col: cx, age: 0 });
            vibrate([15, 15, 15, 15, 30]);
          } else {
            sparks.ring(cx, cy, "#ffffff", 3, 0.22);
            shake = Math.max(shake, 0.16);
            buzz(14, now);
          }
        } else if (event.type === "item") {
          const x = (event.index % COLS) + 0.5;
          const y = Math.floor(event.index / COLS) + 0.5;
          sparks.burst(x, y, "#22c55e", 12, 5, 0.1, 0.5);
          pops.push({ text: "공 +1", x, y, age: 0, life: 0.8, size: 0.34, color: "#16a34a" });
          buzz(10, now);
        } else if (event.type === "split") {
          sparks.ring(event.x, event.y, "#22d3ee", 2.5, 0.25);
        }
      }
      shot.events.length = 0;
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
      const text = `${cell.hp}`;
      const plain = cell.kind === "brick";
      ctx.font = `800 ${s * (plain ? (text.length > 3 ? 0.3 : text.length > 2 ? 0.36 : 0.42) : 0.27)}px ${FONT}`;
      ctx.fillStyle = cell.kind === "bolt" ? "#5b2c00" : "#ffffff";
      if (cell.kind !== "bolt") {
        ctx.strokeStyle = "rgba(20,10,50,0.35)";
        ctx.lineWidth = s * 0.06;
        ctx.strokeText(text, x, y + s * (plain ? 0 : 0.24));
      }
      ctx.fillText(text, x, y + s * (plain ? 0 : 0.24));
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
        rest += dt * rate;
        while (rest >= STEP && !shot.done) {
          shot.step();
          rest -= STEP;
        }
        readEvents(shot, now);
        if (shot.done) {
          const { game: next, cleared } = shot.settle();
          if (cleared) {
            pops.push({ text: `올 클리어! 공 +${CLEAR_BONUS}`, x: COLS / 2, y: 4.2, age: 0, life: 1.6, size: 0.72, color: "#f59e0b" });
            for (let i = 0; i < 5; i++) sparks.burst(1 + i * 1.25, 3.4 + (i % 2), ["#f472b6", "#facc15", "#22d3ee", "#4ade80", "#a78bfa"][i], 26, 9, 0.16, 1);
            vibrate([40, 40, 40, 40, 120]);
          }
          shot = shotRef.current = null;
          gameRef.current = next;
          slideAtRef.current = now;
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

      shake = Math.max(0, shake - dt * 3);
      const jolt = shake * shake * 9;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(ox + (Math.random() - 0.5) * jolt, oy + (Math.random() - 0.5) * jolt);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // 테두리와 바닥선. 다음 줄이 내려오면 끝나는 순간에는 붉게 숨 쉰다
      const danger = !current.over && cells.some((cell, i) => isBrick(cell) && i >= COLS * (ROWS - 2));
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
      if (current.over && !overAt) overAt = now;
      if (!current.over) overAt = 0;
      const slide = Math.min(1, (now - slideAtRef.current) / SLIDE_MS);
      const drop = shot ? 0 : (1 - (1 - slide) ** 3) - 1;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (!cell) continue;
        flash[i] = Math.max(0, flash[i] - dt * 7);
        if (overAt) {
          const due = overAt + 500 + (ROWS - 1 - Math.floor(i / COLS)) * 90 + (i % COLS) * 14;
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

      const ballR = RADIUS * size;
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

      const floor = (ROWS - RADIUS) * size;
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
        ctx.fillText(`×${waiting}`, Math.min(w - 22, Math.max(22, current.x * size)), h + 18);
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
    return !shotRef.current && !current.over && !current.pick && performance.now() - slideAtRef.current >= SLIDE_MS;
  };

  /** 공에서 손가락 쪽으로. 공보다 아래를 가리키면 취소 */
  const aimAt = (event: PointerEvent<HTMLDivElement>) => {
    const { cell, ox, oy } = boardRef.current;
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - box.left - ox - gameRef.current.x * cell;
    const dy = oy + (ROWS - RADIUS) * cell - (event.clientY - box.top);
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
      <span className="pointer-events-none absolute inset-x-0 -bottom-12 top-0 block">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </span>
    </div>
  );
}
