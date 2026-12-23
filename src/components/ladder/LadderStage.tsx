import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { createSparks, drawGlow, fitCanvas, NEON_COLORS, strokeNeon, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { tracePath, type PathPoint, type Rung } from "./ladder";

type Props = {
  count: number;
  rungs: Rung[];
  /** 출발한 사람들의 세로줄 번호. 새로 추가된 사람만 출발시킨다. */
  started: number[];
  onArrive: (start: number, end: number) => void;
};

type Runner = {
  start: number;
  end: number;
  color: string;
  points: PathPoint[];
  progress: number; // 0~1
  corner: number; // 마지막으로 지난 꺾임 번호
  arrived: boolean;
};

const PAD_Y = 14; // 위아래 여백(px)
// 캔버스를 사다리보다 이만큼 크게 잡아 빛과 불꽃이 가장자리에서 잘리지 않게 한다 (아래 -inset 클래스와 같은 값)
const BLEED_X = 16;
const BLEED_Y = 40;
const LINE_COLOR = "#6d7bd6";
const RUNG_COLOR = "#8b9bff";
const RUNG_ALPHA = 0.65; // 가로줄의 평소 진하기
const LIGHT_RANGE = 120; // 말의 빛이 닿는 거리(px)

export default function LadderStage({ count, rungs, started, onArrive }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runnersRef = useRef(new Map<number, Runner>());
  const tweensRef = useRef<gsap.core.Tween[]>([]);
  const onArriveRef = useRef(onArrive);

  useEffect(() => {
    onArriveRef.current = onArrive;
  }, [onArrive]);

  // 그리기 루프
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const runners = runnersRef.current;
    const sparks = createSparks();
    const heat = rungs.map(() => ({ value: 0, color: RUNG_COLOR }));
    let width = 0;
    let height = 0;
    let dpr = 1;
    let shake = 0;
    let time = 0;
    let last = performance.now();
    let raf = 0;

    const stopFit = fitCanvas(canvas, wrap, (w, h, d) => {
      width = w - BLEED_X * 2;
      height = h - BLEED_Y * 2;
      dpr = d;
    });

    const xOf = (col: number) => ((col + 0.5) * width) / count;
    const yOf = (y: number) => PAD_Y + y * (height - PAD_Y * 2);

    /** 진행률에 해당하는 위치와, 거기까지 지나온 꺾임 수 */
    const locate = (runner: Runner) => {
      const { points } = runner;
      const lengths: number[] = [];
      let total = 0;
      for (let i = 1; i < points.length; i++) {
        const d = Math.hypot(
          xOf(points[i].col) - xOf(points[i - 1].col),
          yOf(points[i].y) - yOf(points[i - 1].y)
        );
        lengths.push(d);
        total += d;
      }
      let rest = runner.progress * total;
      let seg = 0;
      while (seg < lengths.length - 1 && rest > lengths[seg]) {
        rest -= lengths[seg];
        seg++;
      }
      const a = points[seg];
      const b = points[seg + 1];
      const t = lengths[seg] > 0 ? Math.min(1, rest / lengths[seg]) : 1;
      return {
        seg,
        x: xOf(a.col) + (xOf(b.col) - xOf(a.col)) * t,
        y: yOf(a.y) + (yOf(b.y) - yOf(a.y)) * t,
      };
    };

    const frame = (now: number) => {
      syncNeonTheme();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      sparks.update(dt, 160);
      shake *= Math.pow(0.002, dt);

      const heads = [...runners.values()].map((runner) => ({ runner, at: locate(runner) }));

      for (const { runner, at } of heads) {
        // 꺾일 때마다 번쩍
        while (runner.corner < at.seg) {
          runner.corner++;
          const p = runner.points[runner.corner];
          sparks.burst(xOf(p.col), yOf(p.y), runner.color, 9, 130, 3, 0.5);
          sparks.ring(xOf(p.col), yOf(p.y), runner.color, 70, 0.4);
          if (p.rung !== null) heat[p.rung] = { value: 1, color: runner.color };
          if (runners.size === 1 || runner.corner % 3 === 0) vibrate(8);
        }
        // 달리는 동안 꼬리에서 떨어지는 불티
        if (!runner.arrived && runner.progress > 0 && Math.random() < 0.5) {
          sparks.burst(at.x, at.y, runner.color, 1, 45, 2.4, 0.5);
        }
        if (!runner.arrived && runner.progress >= 1) {
          runner.arrived = true;
          sparks.burst(at.x, at.y, runner.color, 46, 260, 4, 0.9);
          sparks.ring(at.x, at.y, runner.color, 190, 0.6);
          sparks.ring(at.x, at.y, "#ffffff", 110, 0.45);
          shake = 7;
          vibrate([25, 40, 45]);
          onArriveRef.current(runner.start, runner.end);
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width + BLEED_X * 2, height + BLEED_Y * 2);
      ctx.translate(BLEED_X + (Math.random() - 0.5) * shake, BLEED_Y + (Math.random() - 0.5) * shake);

      // 세로줄 — 들어올 때 위에서 아래로 켜진다
      const intro = 1 - Math.pow(1 - Math.min(1, time / 0.9), 3);
      for (let c = 0; c < count; c++) {
        ctx.beginPath();
        ctx.moveTo(xOf(c), yOf(0));
        ctx.lineTo(xOf(c), yOf(intro));
        strokeNeon(ctx, LINE_COLOR, 2, 0.45);
        // 줄을 타고 흐르는 빛
        const flow = (time * 0.22 + c * 0.37) % 1;
        if (intro >= 1) drawGlow(ctx, LINE_COLOR, xOf(c), yOf(flow), 16, 0.55 * Math.sin(flow * Math.PI));
      }

      // 가로줄 — 평소에도 또렷하고, 말이 다가오면 더 밝아진다
      rungs.forEach((rung, i) => {
        const x1 = xOf(rung.col);
        const x2 = xOf(rung.col + 1);
        const y = yOf(rung.y);
        let light = 0;
        for (const { runner, at } of heads) {
          if (runner.arrived || runner.progress <= 0) continue;
          const dx = Math.max(x1 - at.x, 0, at.x - x2);
          light = Math.max(light, 1 - Math.hypot(dx, y - at.y) / LIGHT_RANGE);
        }
        const h = heat[i];
        h.value = Math.max(h.value > 0 ? RUNG_ALPHA : 0, h.value - dt * 0.9);
        const alpha = Math.max(RUNG_ALPHA * intro, light, h.value);
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        strokeNeon(ctx, h.value > 0.05 ? h.color : RUNG_COLOR, 2.8, alpha);
      });

      // 지나온 길
      for (const { runner, at } of heads) {
        if (runner.progress <= 0) continue;
        ctx.beginPath();
        ctx.moveTo(xOf(runner.points[0].col), yOf(0));
        for (let i = 1; i <= at.seg; i++) {
          ctx.lineTo(xOf(runner.points[i].col), yOf(runner.points[i].y));
        }
        ctx.lineTo(at.x, at.y);
        strokeNeon(ctx, runner.color, 3, runner.arrived ? 0.55 : 1);
      }

      // 출발 대기 중인 빛
      for (let c = 0; c < count; c++) {
        if (runners.has(c)) continue;
        const pulse = 0.6 + 0.4 * Math.sin(time * 3 + c);
        drawGlow(ctx, NEON_COLORS[c], xOf(c), yOf(0), 15 + pulse * 6, 0.8);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(xOf(c), yOf(0), 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 말
      for (const { runner, at } of heads) {
        const pulse = 1 + 0.15 * Math.sin(time * 18);
        drawGlow(ctx, runner.color, at.x, at.y, (runner.arrived ? 24 : 44) * pulse, 0.9);
        drawGlow(ctx, runner.color, at.x, at.y, 20, 1);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(at.x, at.y, runner.arrived ? 4 : 6, 0, Math.PI * 2);
        ctx.fill();
      }

      sparks.draw(ctx);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
      tweensRef.current.forEach((t) => t.kill());
      tweensRef.current = [];
      runners.clear();
    };
  }, [count, rungs]);

  // 새로 출발한 사람
  useEffect(() => {
    const runners = runnersRef.current;
    const fresh = started.filter((s) => !runners.has(s));
    fresh.forEach((start, order) => {
      const { end, points } = tracePath(rungs, start);
      const runner: Runner = {
        start, end, points,
        color: NEON_COLORS[start],
        progress: 0, corner: 0, arrived: false,
      };
      runners.set(start, runner);
      tweensRef.current.push(
        gsap.to(runner, {
          progress: 1,
          // 여럿이 달릴 때는 도착 시각이 갈리게 해 결과가 하나씩 열린다
          duration: fresh.length > 1 ? 5 + Math.random() * 3 : 4.6,
          delay: order * 0.12,
          ease: "sine.inOut",
        })
      );
    });
  }, [started, rungs]);

  return (
    <div ref={wrapRef} className="pointer-events-none absolute -inset-x-4 -inset-y-10">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
