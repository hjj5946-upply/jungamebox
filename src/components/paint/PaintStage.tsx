import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { fitCanvas, syncNeonTheme } from "../../lib/neon";
import { COLORS, type Question } from "./stroop";

export type PaintStageHandle = {
  /** 맞혔다. 지금 글자가 터져 벽에 튄다 */
  burst: (color: string, combo: number, fever: boolean) => void;
  /** 틀렸다. 글자가 흘러내리고 그림 일부가 씻겨 나간다 */
  wash: () => void;
  /** 판이 끝났다. 비워 두었던 가운데까지 칠해 그림을 완성한다 */
  finale: (correct: number) => void;
  clear: () => void;
};

type Props = {
  ref?: Ref<PaintStageHandle>;
  question: Question | null;
  /** 판이 끝나 그림을 감상하는 중 */
  finished: boolean;
};

type Blob = { x: number; y: number; fromX: number; fromY: number; age: number; sec: number; r: number; color: string };
type Streak = { x: number; y: number; width: number; speed: number };
type Speck = { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string };

const FONT = '"Pretendard Variable", Pretendard, sans-serif';
// 위쪽 점수판과 아래쪽 버튼이 차지하는 높이(px)
const TOP_AREA = 84;
const BOTTOM_AREA = 168;
const RAINBOW = COLORS.slice(0, 5).map((c) => c.hex);
const MAX_SPECKS = 240;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** 가장자리가 울퉁불퉁한 페인트 얼룩을 찍는다 */
function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rim: string) {
  const points = 22;
  const edge = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const d = r * (Math.random() < 0.22 ? rand(1.1, 1.45) : rand(0.76, 0.96));
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
  });
  ctx.fillStyle = color;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.5;

  // 흘러내린 자국
  if (r > 26) {
    for (let i = 0; i < 2; i++) {
      const w = r * rand(0.1, 0.17);
      ctx.beginPath();
      ctx.roundRect(x + rand(-0.55, 0.55) * r, y, w, r * rand(1, 1.9), w / 2);
      ctx.fill();
    }
  }
  ctx.beginPath();
  for (let i = 0; i < points; i++) {
    const p = edge[i];
    const q = edge[(i + 1) % points];
    if (i === 0) ctx.moveTo((edge[points - 1].x + p.x) / 2, (edge[points - 1].y + p.y) / 2);
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 튄 방울
  for (let i = 0; i < 9; i++) {
    const a = rand(0, Math.PI * 2);
    const d = r * rand(1.15, 1.9);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * rand(0.03, 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  // 젖은 윤기
  ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.38, r * 0.2, r * 0.09, -0.7, 0, Math.PI * 2);
  ctx.fill();
}

export default function PaintStage({ ref, question, finished }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef({ question, finished });
  const controlRef = useRef<PaintStageHandle | null>(null);

  useEffect(() => {
    viewRef.current = { question, finished };
  }, [question, finished]);

  useImperativeHandle(ref, () => ({
    burst: (color, combo, fever) => controlRef.current?.burst(color, combo, fever),
    wash: () => controlRef.current?.wash(),
    finale: (correct) => controlRef.current?.finale(correct),
    clear: () => controlRef.current?.clear(),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    const wall = document.createElement("canvas"); // 튄 페인트가 쌓이는 벽
    const paint = wall.getContext("2d");
    if (!canvas || !root || !ctx || !paint) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let theme = syncNeonTheme();
    let shownId = 0;
    let shownAt = 0;
    let melt = 0; // 틀린 글자가 흘러내린 정도
    let melting = false;
    let clearing = 1; // 글자 둘레를 비워 두는 정도. 끝나면 0 이 되어 그림이 다 보인다
    let shake = 0;
    let blobs: Blob[] = [];
    let streaks: Streak[] = [];
    let specks: Speck[] = [];

    const stopFit = fitCanvas(canvas, root, (w, h, d) => {
      // 크기가 바뀌어도 그려 둔 그림은 늘려서 이어 간다
      const old = wall.width > 0 && width > 0 ? document.createElement("canvas") : null;
      if (old) {
        old.width = wall.width;
        old.height = wall.height;
        old.getContext("2d")?.drawImage(wall, 0, 0);
      }
      width = w;
      height = h;
      dpr = d;
      wall.width = canvas.width;
      wall.height = canvas.height;
      if (old) paint.drawImage(old, 0, 0, wall.width, wall.height);
      paint.setTransform(dpr, 0, 0, dpr, 0, 0);
    });

    const center = () => ({ x: width / 2, y: TOP_AREA + (height - TOP_AREA - BOTTOM_AREA) / 2 });
    const fontSize = () => Math.min(width * 0.3, (height - TOP_AREA - BOTTOM_AREA) * 0.34);

    /** 글자를 피해 위쪽이나 아래쪽에 튄다 */
    const target = () => {
      const c = center();
      const gap = fontSize() * 0.75;
      const up = Math.random() < 0.5;
      const room = up ? c.y - gap - TOP_AREA * 0.6 : height - BOTTOM_AREA * 0.8 - c.y - gap;
      return { x: rand(0.03, 0.97) * width, y: c.y + (up ? -1 : 1) * (gap + Math.max(20, room) * Math.random()) };
    };

    controlRef.current = {
      burst: (color, combo, fever) => {
        const c = center();
        const power = Math.min(1, combo / 15);
        const count = 2 + Math.floor(power * 2) + (fever ? 3 : 0);
        for (let i = 0; i < count; i++) {
          const t = target();
          const main = i === 0;
          blobs.push({
            ...t, fromX: c.x, fromY: c.y, age: 0, sec: rand(0.1, 0.2),
            r: (main ? 30 + power * 34 : rand(9, 20 + power * 12)) * (width / 390),
            color: fever ? RAINBOW[Math.floor(Math.random() * RAINBOW.length)] : color,
          });
        }
        for (let i = 0; i < 12 + power * 20 + (fever ? 14 : 0) && specks.length < MAX_SPECKS; i++) {
          const a = rand(0, Math.PI * 2);
          const speed = rand(180, 420 + power * 300);
          specks.push({
            x: c.x, y: c.y, vx: Math.cos(a) * speed * 1.2, vy: Math.sin(a) * speed - 90,
            r: rand(2, 6 + power * 3), life: rand(0.25, 0.5),
            color: fever ? RAINBOW[i % RAINBOW.length] : color,
          });
        }
        shake = 2 + power * 5 + (fever ? 3 : 0);
      },
      wash: () => {
        melting = true;
        melt = 0;
        shake = 7;
        streaks = Array.from({ length: 7 }, (_, i) => ({
          x: ((i + rand(0.1, 0.7)) / 7) * width, y: rand(-120, 0), width: width * rand(0.025, 0.065), speed: height * rand(1.6, 2.6),
        }));
      },
      finale: (correct) => {
        const c = center();
        const count = Math.min(16, Math.ceil(correct / 2));
        for (let i = 0; i < count; i++) {
          blobs.push({
            x: rand(0.06, 0.94) * width, y: c.y + rand(-0.95, 0.95) * fontSize(), fromX: c.x, fromY: height, age: -i * 0.035, sec: 0.16,
            r: rand(26, 58) * (width / 390), color: RAINBOW[i % RAINBOW.length],
          });
        }
        if (count > 0) shake = 10;
      },
      clear: () => {
        paint.clearRect(0, 0, width, height);
        blobs = [];
        streaks = [];
        specks = [];
      },
    };

    const drawWord = (q: Question, now: number) => {
      const c = center();
      const age = (now - shownAt) / 1000;
      const splat = age < 0.1 ? 1.45 - age * 4.5 : 1; // 철퍽 찍히는 느낌
      const sway = Math.sin(now / 210) * q.sway;
      ctx.save();
      ctx.translate(c.x, c.y + sway * 8 + melt * melt * height * 0.25);
      ctx.rotate(q.tilt + sway * 0.06);
      ctx.scale(q.scale * splat, q.scale * splat * (1 + melt * 0.7));
      ctx.globalAlpha = 1 - melt;
      ctx.font = `900 ${fontSize()}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      // 바탕색 테두리로 페인트와 떼어 놓고, 가는 선으로 검정과 하양도 보이게 한다. 모든 색에 똑같이 둘러 힌트가 되지 않는다
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 26;
      ctx.strokeText(q.text, 0, 0);
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 7;
      ctx.strokeText(q.text, 0, 0);
      ctx.fillStyle = q.color.hex;
      ctx.fillText(q.text, 0, 0);
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(Math.max(0, now - last) / 1000, 0.05);
      last = now;
      raf = requestAnimationFrame(frame);
      if (width === 0) return;
      theme = syncNeonTheme();
      const { question: q, finished: done } = viewRef.current;
      if ((q?.id ?? 0) !== shownId) {
        shownId = q?.id ?? 0;
        shownAt = now;
        melt = 0;
        melting = false;
      }
      if (melting) melt = Math.min(1, melt + dt / 0.45);
      clearing += ((done ? 0 : 1) - clearing) * (1 - Math.exp(-dt * 6));
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.002, dt);

      for (const b of blobs) {
        b.age += dt;
        if (b.age >= b.sec) stamp(paint, b.x, b.y, b.r, b.color, theme.dark ? "rgba(255, 255, 255, 0.16)" : "rgba(0, 0, 0, 0.14)");
      }
      blobs = blobs.filter((b) => b.age < b.sec);
      if (streaks.length > 0) {
        paint.save();
        paint.globalCompositeOperation = "destination-out";
        paint.fillStyle = "#000000"; // 불투명해야 깨끗이 지워진다
        for (const s of streaks) {
          const from = s.y;
          s.y += s.speed * dt;
          paint.beginPath();
          paint.roundRect(s.x, from - s.width, s.width, s.y - from + s.width, s.width / 2);
          paint.fill();
        }
        paint.restore();
        streaks = streaks.filter((s) => s.y < height + s.width);
      }
      for (const s of specks) {
        s.life -= dt;
        s.vy += 900 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      specks = specks.filter((s) => s.life > 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다
      ctx.save();
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
      ctx.drawImage(wall, 0, 0, width, height);
      if (clearing > 0.01) {
        // 글자 둘레의 페인트를 걷어 색을 헷갈리지 않게 한다
        const c = center();
        const rx = width * 0.56;
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.translate(c.x, c.y);
        ctx.scale(1, (fontSize() * 1.15) / rx);
        const g = ctx.createRadialGradient(0, 0, rx * 0.5, 0, 0, rx);
        g.addColorStop(0, `rgba(0, 0, 0, ${0.94 * clearing})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        ctx.restore();
      }
      for (const b of blobs) {
        if (b.age < 0) continue; // 아직 차례가 아니다
        const t = b.age / b.sec;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.fromX + (b.x - b.fromX) * t, b.fromY + (b.y - b.fromY) * t, b.r * (0.35 + t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      for (const s of specks) {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * Math.min(1, s.life * 5), 0, Math.PI * 2);
        ctx.fill();
      }
      if (q && !done) drawWord(q, now);
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
      controlRef.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />;
}
