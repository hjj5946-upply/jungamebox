import { useEffect, useRef } from "react";
import { createSparks, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { drawSky, isNight } from "./sky";
import { heightOf, MILESTONES, offsetAt, type Drop, type Floor, type Tower } from "./tower";

export type Play = {
  id: number;
  tower: Tower;
  /** 지금 층이 움직이기 시작한 시각 */
  startAt: number;
  /** 바로 앞에서 쌓은 결과. 새 판이면 null */
  last: Drop | null;
  hue: number;
};

type Props = { play: Play; best: number };

const FLOOR = 0.235; // 한 층의 높이(첫 층 너비가 1)
const COS = 0.866;
const SIN = 0.47;
const FONT = "Pretendard, sans-serif";

type Piece = Floor & { y: number; vy: number; vx: number; vz: number; hue: number; age: number; tilt: number };
type Wave = { floor: Floor; y: number; age: number; size: number };
type Pop = { text: string; age: number; life: number; size: number; color: string; up: number };

const noise = (n: number) => {
  const v = Math.sin(n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** 탑과 움직이는 층, 하늘. 규칙은 모르고 받은 상태를 그리기만 한다 */
export default function TowerStage({ play, best }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ play, best });

  useEffect(() => {
    propsRef.current = { play, best };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !root || !ctx) return;

    const sparks = createSparks();
    let pieces: Piece[] = [];
    let waves: Wave[] = [];
    let pops: Pop[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let seen = propsRef.current.play.id;
    let eye = heightOf(propsRef.current.play.tower); // 카메라가 보는 층
    let zoom = 1;
    let pull = 0;
    let squash = 0;
    let squashSpeed = 0;
    let landedAt = -1000;
    let last = performance.now();
    let raf = 0;

    const stopFit = fitCanvas(canvas, root, (w, h, ratio) => {
      width = w;
      height = h;
      dpr = ratio;
    });

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { play: { id, tower, startAt, last: drop, hue }, best: record } = propsRef.current;
      syncNeonTheme(); // 불꽃이 쓰는 색
      const { floors } = tower;
      const count = heightOf(tower);
      const night = isNight(count, tower.over);

      const unit = Math.min(width * 0.265, height * 0.2);
      // 끝나면 물러나서 결과 창 위로 탑 전체를 보여 준다
      const wide = tower.over ? Math.min(1, (height * 0.44) / ((count * FLOOR + 0.9) * unit)) : 1;
      const target = tower.over ? (height * 0.03) / (FLOOR * unit * wide) : count;
      const follow = 1 - Math.exp(-dt * (tower.over ? 2.6 : 7));
      eye += (target - eye) * follow;
      zoom += (wide - zoom) * follow;
      pull += (Number(tower.over) - pull) * follow;
      const u = unit * zoom;
      const baseY = height * 0.57 + eye * FLOOR * u;
      const at = (x: number, y: number, z: number): [number, number] => [
        width / 2 + (x - z) * COS * u,
        baseY + (x + z) * SIN * u - y * u,
      ];

      if (id !== seen) {
        seen = id;
        if (!drop) {
          pieces = [];
          waves = [];
          pops = [];
        } else {
          landedAt = now;
          const y = (heightOf(drop.tower) - (drop.result === "miss" ? 0 : 1)) * FLOOR;
          if (drop.piece) {
            const { x, z } = drop.piece;
            const top = floors[floors.length - 1];
            pieces.push({
              ...drop.piece, y, vy: drop.result === "miss" ? 0 : 0.4, age: 0, hue: hue + (count + (drop.result === "miss" ? 1 : 0)) * 7,
              vx: Math.sign(x - top.x) * 0.7 * Number(Math.abs(x - top.x) > 1e-6), vz: Math.sign(z - top.z) * 0.7 * Number(Math.abs(z - top.z) > 1e-6),
              tilt: 0,
            });
          }
          if (drop.result !== "miss") squashSpeed = drop.result === "perfect" ? 2.4 : 1.4;
          if (drop.result === "perfect") {
            const floor = floors[floors.length - 1];
            const { streak } = drop.tower;
            const rings = Math.min(3, 1 + Math.floor(streak / 3));
            for (let i = 0; i < rings; i++) waves.push({ floor, y: y + FLOOR, age: -i * 0.09, size: 0.4 + Math.min(streak, 8) * 0.07 });
            const [sx, sy] = at(floor.x, y + FLOOR, floor.z);
            const spark = [`#facc15`, "#f472b6", "#22d3ee"][streak % 3];
            sparks.burst(sx, sy, spark, 10 + Math.min(streak, 10) * 4, 170 + streak * 16, 6, 0.7);
            pops.push({
              text: streak > 1 ? `완벽 ×${streak}` : "완벽!", age: 0, life: 0.85, up: 0,
              size: 24 + Math.min(streak, 8) * 2, color: streak >= 4 ? "#fbab1f" : "#f0529c",
            });
          }
          const reached = drop.result !== "miss" && MILESTONES.find(([floor]) => floor === count);
          if (reached) {
            pops.push({ text: reached[1], age: 0, life: 2, up: 62, size: 32, color: isNight(count, false) ? "#d3c2ff" : "#7c3aed" });
            for (let i = 0; i < 6; i++) {
              sparks.burst(width * (0.15 + i * 0.14), height * (0.2 + (i % 2) * 0.12), ["#f472b6", "#facc15", "#22d3ee", "#4ade80", "#a78bfa", "#fb923c"][i], 22, 210, 7, 1);
            }
          }
        }
      }

      // 쌓을 때 위쪽 몇 층이 용수철처럼 눌렸다 돌아온다
      squashSpeed += (-squash * 420 - squashSpeed * 17) * dt;
      squash += squashSpeed * dt;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      drawSky(ctx, { width, height, eye, unit: FLOOR * u * 0.75, pull, scale: Math.max(0.28, zoom ** 0.7), count }, now);

      const quad = (points: [number, number][], color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
      };

      /** 건물 한 층. since 는 지어진 뒤 지난 시간(초)으로, 창문에 불이 차례로 켜진다 */
      const slab = ({ x, z, w, d }: Floor, y: number, tone: number, seed: number, since: number, gold = false) => {
        const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
        const top = y + FLOOR;
        const h = ((tone % 360) + 360) % 360;
        quad([at(x0, y, z1), at(x1, y, z1), at(x1, top, z1), at(x0, top, z1)], `hsl(${h} 68% 62%)`);
        quad([at(x1, y, z0), at(x1, y, z1), at(x1, top, z1), at(x1, top, z0)], `hsl(${h + 8} 58% 47%)`);
        quad([at(x0, top, z0), at(x1, top, z0), at(x1, top, z1), at(x0, top, z1)], `hsl(${h} 80% 76%)`);
        if (u > 34) {
          const low = y + FLOOR * 0.26;
          const high = y + FLOOR * 0.74;
          for (const [length, front] of [[w, true], [d, false]] as const) {
            const windows = Math.floor(length / 0.19);
            const step = length / Math.max(1, windows);
            for (let i = 0; i < windows; i++) {
              const pick = noise(seed * 13 + i * 3 + (front ? 0 : 57));
              const on = pick < 0.78 && since > 0.12 + i * 0.05 + (front ? 0 : 0.12);
              const a = (i + 0.24) * step;
              const b = (i + 0.76) * step;
              const color = on ? (front ? "#fff3b8" : "#ffd977") : front ? `hsl(${h} 45% 45%)` : `hsl(${h + 8} 45% 34%)`;
              quad(front
                ? [at(x0 + a, low, z1), at(x0 + b, low, z1), at(x0 + b, high, z1), at(x0 + a, high, z1)]
                : [at(x1, low, z1 - a), at(x1, low, z1 - b), at(x1, high, z1 - b), at(x1, high, z1 - a)], color);
            }
          }
        }
        // 지붕 테두리가 층을 또렷하게 나눈다
        ctx.strokeStyle = gold ? "#fff7cc" : "rgba(255,255,255,0.5)";
        ctx.lineWidth = Math.max(0.6, u * (gold ? 0.022 : 0.013));
        ctx.beginPath();
        ctx.moveTo(...at(x0, top, z1));
        ctx.lineTo(...at(x1, top, z1));
        ctx.lineTo(...at(x1, top, z0));
        ctx.stroke();
      };

      // 떨어지는 조각. 탑 뒤쪽으로 떨어지면 탑보다 먼저 그린다
      for (const piece of pieces) {
        piece.age += dt;
        piece.vy -= 9 * dt;
        piece.y += piece.vy * dt;
        piece.x += piece.vx * dt;
        piece.z += piece.vz * dt;
        piece.tilt += (piece.vx - piece.vz || 0.4) * dt * 1.6;
      }
      pieces = pieces.filter((piece) => piece.age < 1.6);
      const drawPieces = (behind: boolean) => {
        for (const piece of pieces) {
          if ((piece.vx + piece.vz < 0) !== behind) continue;
          const [cx, cy] = at(piece.x, piece.y, piece.z);
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1.6 - piece.age) * 2);
          ctx.translate(cx, cy);
          ctx.rotate(piece.tilt);
          ctx.translate(-cx, -cy);
          slab(piece, piece.y, piece.hue, 1, 0);
          ctx.restore();
        }
      };

      // 땅: 잔디 섬과 나무
      const [, groundY] = at(0, 0, 0);
      if (groundY < height + u * 2.2) {
        const plate = (size: number, y: number, thick: number, a: string, b: string, c: string) => {
          const s = size / 2;
          quad([at(-s, y - thick, s), at(s, y - thick, s), at(s, y, s), at(-s, y, s)], b);
          quad([at(s, y - thick, -s), at(s, y - thick, s), at(s, y, s), at(s, y, -s)], c);
          quad([at(-s, y, -s), at(s, y, -s), at(s, y, s), at(-s, y, s)], a);
        };
        plate(1.72, -0.12, 0.2, "#a9744f", "#8f5f3f", "#754b30");
        plate(1.8, -0.02, 0.12, "#8ede7a", "#63bf59", "#4aa34a");
        plate(1.3, 0, 0.03, "#e8e4da", "#cbc5b6", "#aea795");
        for (const [x, z, s] of [[-0.78, 0.72, 0.8], [0.76, -0.76, 0.9], [0.79, 0.3, 0.65], [-0.45, 0.79, 0.6]]) {
          const [tx, ty] = at(x, 0, z);
          ctx.fillStyle = "#8a5a35";
          ctx.fillRect(tx - u * 0.015, ty - u * 0.1 * s, u * 0.03, u * 0.1 * s);
          for (const [dy, r, color] of [[0.17, 0.1, "#2f9e5b"], [0.24, 0.08, "#43b86c"], [0.3, 0.05, "#6bd38a"]] as const) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(tx, ty - u * dy * s, u * r * s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      drawPieces(true);
      const since = (now - landedAt) / 1000;
      floors.forEach((floor, i) => {
        const y = (i - 1) * FLOOR;
        const [, sy] = at(0, y, 0);
        if (i === 0 || sy < -u * 1.5 || sy > height + u * 1.5) return;
        const depth = count - i;
        const press = depth < 7 ? squash * 0.5 * (1 - depth / 7) : 0;
        const fresh = i === count && drop !== null && drop.result !== "miss";
        slab(floor, y - press, hue + i * 7, i, fresh ? since : 9, fresh && drop.result === "perfect" && since < 0.5);
      });

      for (const wave of waves) {
        wave.age += dt;
        const t = wave.age / 0.55;
        if (t <= 0 || t >= 1) continue;
        const grow = (1 - (1 - t) ** 3) * wave.size;
        const { x, z, w, d } = wave.floor;
        const [a, b] = [w / 2 + grow / 2, d / 2 + grow / 2];
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = night ? "#ffffff" : "#f59e0b";
        ctx.lineWidth = u * 0.05 * (1 - t) + 1;
        ctx.beginPath();
        for (const [px, pz] of [[-a, -b], [a, -b], [a, b], [-a, b]]) ctx.lineTo(...at(x + px, wave.y, z + pz));
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      waves = waves.filter((wave) => wave.age < 0.55);

      // 최고 기록 높이
      if (record > 0 && (record >= count || tower.over)) {
        const [, y] = at(0, record * FLOOR, 0);
        if (y > 0 && y < height) {
          ctx.strokeStyle = ctx.fillStyle = "#ffd34d";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.textAlign = "left";
          ctx.font = `800 12px ${FONT}`;
          ctx.strokeStyle = "rgba(30,18,70,0.75)";
          ctx.lineWidth = 4;
          ctx.strokeText(`최고 ${record}층`, 12, y - 10);
          ctx.fillText(`최고 ${record}층`, 12, y - 10);
          ctx.textAlign = "center";
        }
      }

      if (!tower.over) {
        const top = floors[floors.length - 1];
        const offset = offsetAt(tower, now - startAt);
        const mover = tower.axis === "x" ? { ...top, x: top.x + offset } : { ...top, z: top.z + offset };
        // 지붕에 비치는 그림자로 어긋난 정도를 가늠한다
        const x0 = Math.max(top.x - top.w / 2, mover.x - top.w / 2);
        const x1 = Math.min(top.x + top.w / 2, mover.x + top.w / 2);
        const z0 = Math.max(top.z - top.d / 2, mover.z - top.d / 2);
        const z1 = Math.min(top.z + top.d / 2, mover.z + top.d / 2);
        const roof = count * FLOOR;
        if (x1 > x0 && z1 > z0) quad([at(x0, roof, z0), at(x1, roof, z0), at(x1, roof, z1), at(x0, roof, z1)], "rgba(20,16,60,0.24)");
        slab(mover, roof, hue + (count + 1) * 7, count + 1, 0);
      }
      drawPieces(false);

      sparks.update(dt, 260);
      sparks.draw(ctx);

      for (const pop of pops) {
        pop.age += dt;
        const t = pop.age / pop.life;
        if (t >= 1) continue;
        const grow = Math.min(1, pop.age / 0.13);
        ctx.globalAlpha = Math.min(1, (1 - t) * 3);
        ctx.font = `900 ${pop.size * (0.6 + 0.4 * grow)}px ${FONT}`;
        ctx.lineWidth = 7;
        ctx.strokeStyle = night ? "rgba(16,10,48,0.85)" : "rgba(255,255,255,0.92)";
        const y = height * 0.3 - pop.up - t * 22;
        ctx.strokeText(pop.text, width / 2, y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, width / 2, y);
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

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
