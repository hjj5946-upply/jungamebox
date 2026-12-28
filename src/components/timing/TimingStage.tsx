import { useEffect, useRef } from "react";
import { fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { barPositionAt, HOLD, TARGET_SECONDS, type Mode, type Outcome, type Run } from "./timing";

type Props = {
  mode: Mode;
  /** 진행 중이거나 방금 끝난 판 */
  run: Run | null;
  outcome: Outcome | null;
};

type Shard = { x: number; y: number; vx: number; vy: number; spin: number; angle: number; size: number; life: number; max: number; color: string };
type Wave = { age: number; delay: number; speed: number; width: number; color: string };

const RED = "#ef4444";
const GOLD = "#facc15";
const BLAST_COLORS = ["#facc15", "#fb923c", "#ef4444", "#ec4899", "#8b5cf6", "#3b82f6", "#22c55e"];
// 조여 오는 색. 다크에서는 검정이 배경에 묻히므로 붉은 기운으로 조인다
const CLOSING = { light: "9, 10, 20", dark: "127, 14, 30" };
// 위쪽 모드 탭과 아래쪽 점수·버튼이 차지하는 높이(px). 그 사이 한가운데에 그린다
const TOP_AREA = 84;
const BOTTOM_AREA = 246;
const FONT = '"Pretendard Variable", Pretendard, sans-serif';
const BAR_TENSE_SEC = 7; // 막대 모드에서 화면이 다 조여 오기까지

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 10초에 가까울수록 심장이 빨리 뛴다. 다음 박동까지의 간격(초) */
const beatGap = (seconds: number) => (seconds < 5 ? 1 : seconds < 8 ? 0.5 : seconds < TARGET_SECONDS ? 0.25 : 0.5);

export default function TimingStage({ mode, run, outcome }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef({ mode, run, outcome });

  useEffect(() => {
    viewRef.current = { mode, run, outcome };
  }, [mode, run, outcome]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let theme = syncNeonTheme();
    let runId = 0;
    let nextBeat = 0;
    let beat = 0; // 1 = 방금 뜀
    let blasted = 0; // 폭발을 보여 준 판 번호
    let shake = 0;
    let flash = 0;
    let slump = 0; // 빗나갔을 때 힘없이 처지는 정도
    let shards: Shard[] = [];
    let waves: Wave[] = [];

    const stopFit = fitCanvas(canvas, wrap, (w, h, d) => {
      width = w;
      height = h;
      dpr = d;
    });

    const room = () => Math.max(120, height - TOP_AREA - BOTTOM_AREA);
    const centerY = () => TOP_AREA + room() / 2;
    const radius = () => Math.min(width * 0.34, room() * 0.45);
    const barX = (percent: number) => width * 0.08 + (width * 0.84 * percent) / 100;

    const blast = (tier: number, x: number, y: number) => {
      const count = [0, 26, 70, 190][tier];
      const power = [0, 260, 460, 760][tier];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = power * rand(0.25, 1);
        const max = rand(0.6, 1) * (0.7 + tier * 0.35);
        shards.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          spin: rand(-12, 12), angle: rand(0, 6), size: rand(4, 7 + tier * 3), life: max, max,
          color: tier === 1 ? GOLD : BLAST_COLORS[i % BLAST_COLORS.length],
        });
      }
      for (let i = 0; i < [0, 1, 2, 5][tier]; i++) {
        waves.push({ age: 0, delay: i * 0.09, speed: 500 + tier * 160, width: 4 + tier * 5, color: i === 0 ? "#ffffff" : BLAST_COLORS[i % BLAST_COLORS.length] });
      }
      shake = [3, 6, 13, 26][tier];
      flash = [0, 0.15, 0.4, 1][tier];
      if (tier === 0) slump = 0.001;
      vibrate([[30], [25, 40, 25], [40, 40, 80], [60, 40, 60, 40, 60, 40, 220]][tier]);
    };

    /* ── 그리기 ── */
    /** 숫자마다 칸을 고정해 값이 바뀌어도 흔들리지 않게 한다 */
    const drawDigits = (value: string, x: number, y: number, size: number, color: string) => {
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      const cells = [...value].map((c) => ({ c, w: c === "." ? size * 0.3 : size * 0.62 }));
      let left = x - cells.reduce((sum, cell) => sum + cell.w, 0) / 2;
      for (const { c, w } of cells) {
        ctx.fillText(c, left + w / 2, y);
        left += w;
      }
    };

    const circle = (x: number, y: number, r: number, line: number, color: string, alpha = 1) => {
      if (r <= 0 || alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    /** 가장자리부터 어두워지며 가운데 원만 남는다 */
    const drawDarkness = (x: number, y: number, tense: number, hole: number) => {
      if (tense <= 0) return;
      const color = theme.dark ? CLOSING.dark : CLOSING.light;
      const far = Math.hypot(width, height) / 2;
      const inner = far + (hole - far) * tense;
      const g = ctx.createRadialGradient(x, y, inner, x, y, inner + 40 + (far - hole) * (1 - tense * 0.75));
      g.addColorStop(0, `rgba(${color}, 0)`);
      g.addColorStop(1, `rgba(${color}, ${0.95 * tense})`);
      ctx.fillStyle = g;
      ctx.fillRect(-40, -40, width + 80, height + 80);
    };

    const drawNumber = (seconds: number, playing: boolean, stop: Outcome | null) => {
      const x = width / 2;
      const y = centerY();
      const progress = clamp01(seconds / TARGET_SECONDS);
      const late = seconds > TARGET_SECONDS + 0.005;
      const tense = Math.pow(progress, 2.2);
      const base = radius();
      const r = base * (1 + beat * 0.05 * (0.4 + tense));
      const fade = stop && blasted === runId ? 0 : 1; // 터지고 나면 어둠이 걷힌다

      if (playing || stop) drawDarkness(x, y, tense * fade, base * 1.12);

      // 1초마다 하나씩 조여 와 정각에 원과 겹치는 고리. 마지막 고리는 금색이다
      if ((playing || fade > 0) && seconds > 0) {
        const reach = Math.max(width, height) * 0.62;
        for (let second = Math.floor(seconds) + 1; second <= Math.min(TARGET_SECONDS, Math.floor(seconds) + 2); second++) {
          const away = second - seconds; // 0 이면 정각
          const isLast = second === TARGET_SECONDS;
          const alpha = clamp01(1.7 - away) * (isLast ? 1 : 0.55);
          circle(x, y, base + away * (reach - base) * 0.8, isLast ? 6 : 3, isLast ? GOLD : progress > 0.6 ? "#a1a1aa" : theme.ink, alpha);
        }
      }

      const main = late ? RED : stop?.tier === 3 ? "#d97706" : seconds >= 8 ? "#f97316" : theme.ink;
      circle(x, y, r, 10, theme.ink, 0.12);
      ctx.strokeStyle = main;
      ctx.lineWidth = 10 + beat * 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      if (progress > 0) ctx.stroke();

      const quake = playing ? tense * 3 : 0;
      const size = base * 0.56 * (1 + tense * 0.12 + beat * 0.04);
      const color = stop && stop.tier < 3 && !late ? theme.ink : main;
      ctx.save();
      ctx.translate(x + rand(-quake, quake), y + rand(-quake, quake) + slump * 14);
      ctx.rotate(slump * 0.12);
      drawDigits(seconds.toFixed(2), 0, 0, size, color);
      ctx.restore();
    };

    const drawBar = (elapsedMs: number, playing: boolean, stop: Outcome | null) => {
      const { run: current } = viewRef.current;
      const y = centerY();
      const x = width / 2;
      const half = Math.min(110, room() * 0.38);
      const tense = playing || stop ? Math.pow(clamp01(elapsedMs / 1000 / BAR_TENSE_SEC), 1.5) * 0.9 : 0;
      const fade = stop && blasted === runId ? 0 : 1;
      drawDarkness(x, y, tense * fade * 0.9, width * 0.3);

      // 바닥 선과 눈금. 중앙에 가까울수록 촘촘하고 길다
      ctx.fillStyle = tense * fade > 0.5 ? "#a1a1aa" : theme.ink;
      ctx.globalAlpha = 0.25;
      for (let p = 0; p <= 100; p += 5) {
        const near = 1 - Math.abs(p - 50) / 50;
        const h = 8 + near * near * half * 0.7;
        ctx.fillRect(barX(p) - 1, y - h, 2, h * 2);
      }
      ctx.globalAlpha = 1;
      // 중앙 문
      const pulse = 1 + beat * 0.12;
      ctx.fillStyle = GOLD;
      ctx.fillRect(x - 3, y - half * pulse, 6, half * 2 * pulse);
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const tip = y + side * (half * pulse + 4);
        ctx.moveTo(x, tip);
        ctx.lineTo(x - 10, tip + side * 15);
        ctx.lineTo(x + 10, tip + side * 15);
      }
      ctx.fill();

      const at = (ms: number) => barX(barPositionAt(Math.max(0, ms), current?.phase0 ?? 0));
      const bar = current && (playing || stop) ? at(elapsedMs) : barX(0);
      const color = stop ? (stop.tier >= 2 ? "#22c55e" : RED) : "#3b82f6";
      if (playing) {
        // 지나온 자리에 남는 잔상
        ctx.fillStyle = color;
        for (let k = 8; k >= 1; k--) {
          ctx.globalAlpha = 0.28 * (1 - k / 9);
          ctx.fillRect(at(elapsedMs - k * 11) - 5, y - half * 0.8, 10, half * 1.6);
        }
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(bar, y + slump * 10);
      ctx.rotate(slump * 0.16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-5, -half * 0.8, 10, half * 1.6, 5);
      ctx.fill();
      ctx.restore();
    };

    const drawBlast = (x: number, y: number) => {
      for (const w of waves) {
        const t = w.age - w.delay;
        if (t > 0) circle(x, y, radius() * 0.6 + t * w.speed, w.width * (1 - t / 0.9), w.color === "#ffffff" && !theme.dark ? GOLD : w.color, 1 - t / 0.9);
      }
      for (const s of shards) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (s.life / s.max) * 2);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.8, s.size * 0.7);
        ctx.lineTo(-s.size * 0.8, s.size * 0.5);
        ctx.fill();
        ctx.restore();
      }
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      raf = requestAnimationFrame(frame);
      if (width === 0) return;
      theme = syncNeonTheme();
      const { mode: shownMode, run: current, outcome: stop } = viewRef.current;

      if ((current?.id ?? 0) !== runId) {
        runId = current?.id ?? 0;
        nextBeat = 0;
        blasted = 0;
        slump = 0;
        shards = [];
        waves = [];
      }
      const playing = current !== null && stop === null;
      const elapsed = !current ? 0 : stop ? stop.elapsed : Math.max(0, now - current.startAt);
      const seconds = elapsed / 1000;

      beat *= Math.pow(0.003, dt);
      if (playing && seconds >= nextBeat) {
        beat = 1;
        nextBeat += shownMode === "number" ? beatGap(nextBeat) : 0.6;
        if (seconds > 0.3) vibrate(shownMode === "number" && seconds > 8 ? 14 : 7);
      }

      const cx = shownMode === "bar" && stop && current ? barX(barPositionAt(stop.elapsed, current.phase0)) : width / 2;
      if (stop && blasted !== runId && (now - stop.at) / 1000 > HOLD[stop.tier]) {
        blasted = runId;
        blast(stop.tier, cx, centerY());
      }
      if (slump > 0) slump = Math.min(1, slump + dt * 5);
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.01, dt);
      flash = Math.max(0, flash - dt * 1.8);
      for (const s of shards) {
        s.life -= dt;
        s.vx *= Math.pow(0.25, dt);
        s.vy = s.vy * Math.pow(0.25, dt) + 420 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.angle += s.spin * dt;
      }
      shards = shards.filter((s) => s.life > 0);
      for (const w of waves) w.age += dt;
      waves = waves.filter((w) => w.age - w.delay < 0.9);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
      if (shownMode === "number") drawNumber(seconds, playing, stop);
      else drawBar(elapsed, playing, stop);
      drawBlast(cx, centerY());
      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, flash)})`;
        ctx.fillRect(-40, -40, width + 80, height + 80);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, []);

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
