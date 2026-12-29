import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { drawJelly, FOOT, LOOKS, type Mood } from "./jelly";
import type { PadCount } from "./memory";

export type JellyStageHandle = {
  /** 순서를 보여주며 한 마리가 ms 동안 뛰어오른다 */
  sing: (pad: number, ms: number) => void;
  /** 맞게 눌렀다. combo 는 이번 라운드에서 연속으로 맞힌 수, last 는 순서의 마지막 */
  hit: (pad: number, combo: number, last: boolean) => void;
  /** 제한시간 시작. 끝이 가까우면 초조해한다. null 이면 멈춘다 */
  arm: (ms: number | null) => void;
  /** 라운드 성공. big 이면 크게 축하한다 */
  cheer: (big: boolean) => void;
  /** 실패. 모두 녹고 answer 만 손을 든다 */
  melt: (answer: number) => void;
  reset: () => void;
};

type Props = {
  ref?: Ref<JellyStageHandle>;
  /** 바꿀 때는 key 도 바꿔 새로 만든다 */
  count: PadCount;
  active: boolean;
  onPress: (pad: number) => void;
};

type Body = {
  squash: number; squashV: number; // 음수 = 납작
  lean: number; leanV: number;
  hop: { age: number; sec: number; height: number } | null; // age 가 음수면 대기 중
  lit: number; // 노래가 끝날 때까지 남은 시간(초)
  happy: number;
  melt: number;
  blinkAt: number;
};
type Drop = { x: number; y: number; vx: number; vy: number; size: number; life: number; max: number; color: string };
type Pop = { x: number; y: number; age: number; size: number; text: string };
type Layout = { width: number; height: number; r: number; spots: { x: number; y: number }[] };

const FONT = '"Pretendard Variable", Pretendard, sans-serif';
const STEP = 1 / 120;
const STIFF = 420;
const DAMP = 9;
const MAX_DROPS = 260;
const POP_SEC = 0.55;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 젤리가 가장 크게 나오는 열 수를 고른다 */
function arrange(width: number, height: number, count: PadCount): Layout {
  const options = count === 4 ? [2] : count === 6 ? [2, 3] : [2, 4];
  const sizeOf = (cols: number) => Math.min(width / cols, height / (count / cols));
  const cols = options.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
  const rows = count / cols;
  const cellW = Math.min(width / cols, sizeOf(cols) * 1.15);
  const cellH = Math.min(height / rows, sizeOf(cols) * 1.2);
  return {
    width,
    height,
    r: Math.min(sizeOf(cols) * 0.41, 84),
    spots: Array.from({ length: count }, (_, i) => ({
      x: width / 2 + ((i % cols) - (cols - 1) / 2) * cellW,
      y: height / 2 + (Math.floor(i / cols) - (rows - 1) / 2) * cellH,
    })),
  };
}

export default function JellyStage({ ref, count, active, onPress }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<JellyStageHandle | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  useImperativeHandle(ref, () => ({
    sing: (pad, ms) => controlRef.current?.sing(pad, ms),
    hit: (pad, combo, last) => controlRef.current?.hit(pad, combo, last),
    arm: (ms) => controlRef.current?.arm(ms),
    cheer: (big) => controlRef.current?.cheer(big),
    melt: (answer) => controlRef.current?.melt(answer),
    reset: () => controlRef.current?.reset(),
  }), []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !root || !ctx) return;

    let view: Layout = { width: 0, height: 0, r: 0, spots: [] };
    let origin = { x: 0, y: 0 }; // 캔버스 안에서 젤리 자리의 왼쪽 위
    let size = { w: 0, h: 0, dpr: 1 };
    let raf = 0;
    let last = performance.now();
    let rest = 0;
    let limit: { at: number; ms: number } | null = null;
    let answer: number | null = null;
    let melted = false;
    let shake = 0;
    let drops: Drop[] = [];
    let pops: Pop[] = [];

    const bodies: Body[] = Array.from({ length: count }, () => ({
      squash: -0.5, squashV: 0, lean: 0, leanV: 0, hop: null, lit: 0, happy: 0, melt: 0,
      blinkAt: performance.now() + rand(800, 4000),
    }));

    const stopFit = fitCanvas(canvas, root, (w, h, dpr) => {
      size = { w, h, dpr };
      const outer = root.getBoundingClientRect();
      const box = wrap.getBoundingClientRect();
      origin = { x: box.left - outer.left, y: box.top - outer.top };
      view = arrange(box.width, box.height, count);
      setLayout(view);
    });

    const splash = (x: number, y: number, color: string, amount: number, power: number) => {
      for (let i = 0; i < amount && drops.length < MAX_DROPS; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = power * rand(0.4, 1);
        const max = rand(0.4, 0.8);
        drops.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - power * 0.45, size: rand(3, 8), life: max, max, color });
      }
    };

    /** 옆 젤리들이 밀려 흔들린다 */
    const nudge = (from: number, power: number) => {
      const a = view.spots[from];
      if (!a) return;
      view.spots.forEach((b, i) => {
        if (i === from) return;
        const dx = b.x - a.x;
        const dist = Math.hypot(dx, b.y - a.y) / Math.max(1, view.r);
        bodies[i].leanV += (Math.sign(dx) * power * 7) / dist;
        bodies[i].squashV -= (power * 5) / dist;
      });
    };

    controlRef.current = {
      sing: (pad, ms) => {
        const b = bodies[pad];
        b.hop = { age: 0, sec: ms / 1000, height: 0.42 };
        b.lit = ms / 1000;
        b.squash = 0.12;
        b.squashV = 2;
      },
      hit: (pad, combo, isLast) => {
        const power = Math.min(1, combo / 12);
        const b = bodies[pad];
        const spot = view.spots[pad];
        b.squash = -0.3 - power * 0.14;
        b.squashV = -3;
        b.happy = 0.35;
        nudge(pad, 0.5 + power * 0.7 + (isLast ? 0.7 : 0));
        if (!spot) return;
        const color = LOOKS[pad].base;
        splash(spot.x, spot.y, color, isLast ? 34 + power * 30 : 6 + power * 14, (isLast ? 430 : 230) + power * 200);
        if (combo > 1) pops.push({ x: spot.x, y: spot.y - view.r * 0.85, age: 0, size: Math.min(view.r * 0.95, 20 + combo * 2) * (isLast ? 1.25 : 1), text: String(combo) });
        if (isLast) shake = 4 + power * 7;
      },
      arm: (ms) => {
        limit = ms === null ? null : { at: performance.now(), ms };
      },
      cheer: (big) => {
        limit = null;
        // 파도타기. 다음 순서가 시작되기 전에 모두 내려앉는다
        bodies.forEach((b, i) => {
          b.hop = { age: -0.05 - (i / count) * 0.24, sec: 0.32, height: big ? 0.75 : 0.45 };
          b.happy = 0.62;
        });
        if (!big) return;
        shake = 12;
        view.spots.forEach((spot, i) => splash(spot.x, spot.y, LOOKS[i].base, Math.floor(180 / count), 620));
      },
      melt: (pad) => {
        limit = null;
        melted = true;
        answer = pad;
        shake = 9;
        bodies.forEach((b, i) => {
          b.hop = null;
          b.lit = 0;
          b.happy = 0;
          if (i !== pad) b.squashV = rand(-7, -4);
        });
        bodies[pad].hop = { age: -0.25, sec: 0.35, height: 0.4 };
      },
      reset: () => {
        limit = null;
        melted = false;
        answer = null;
        drops = [];
        pops = [];
        for (const b of bodies) {
          b.hop = null;
          b.lit = b.happy = 0;
        }
      },
    };

    const tick = (dt: number) => {
      bodies.forEach((b, i) => {
        b.squashV += (-STIFF * b.squash - DAMP * b.squashV) * dt;
        b.squash = Math.max(-0.6, Math.min(0.5, b.squash + b.squashV * dt));
        b.leanV += (-STIFF * 0.6 * b.lean - DAMP * 0.8 * b.leanV) * dt;
        b.lean = Math.max(-0.45, Math.min(0.45, b.lean + b.leanV * dt));
        b.lit = Math.max(0, b.lit - dt);
        b.happy = Math.max(0, b.happy - dt);
        const goal = melted && i !== answer ? 1 : 0;
        b.melt += (goal - b.melt) * (1 - Math.exp(-dt * (goal ? 7 : 16)));
        if (b.hop) {
          b.hop.age += dt;
          if (b.hop.age >= b.hop.sec) {
            b.hop = null;
            b.squashV -= 4; // 내려앉으며 눌린다
          }
        }
      });
      for (const d of drops) {
        d.life -= dt;
        d.vy += 1300 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    };

    const draw = (now: number) => {
      const theme = syncNeonTheme();
      const { r, spots } = view;
      const urgency = limit ? clamp01(((now - limit.at) / limit.ms - 0.45) / 0.5) : 0;
      const singing = bodies.some((b) => b.lit > 0);

      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h); // 투명 — 사이트 배경이 그대로 비친다
      ctx.translate(origin.x + rand(-shake, shake), origin.y + rand(-shake, shake));

      // 방울은 젤리 뒤로 튄다. 다음에 누를 젤리를 가리지 않는다
      for (const d of drops) {
        ctx.globalAlpha = Math.min(1, (d.life / d.max) * 2);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * (0.5 + (d.life / d.max) * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      spots.forEach(({ x, y }, i) => {
        const b = bodies[i];
        const lit = b.lit > 0 ? 1 : 0;
        const hop = b.hop && b.hop.age > 0 ? Math.sin((b.hop.age / b.hop.sec) * Math.PI) * b.hop.height * r : 0;
        const breath = Math.sin(now / 520 + i * 1.3) * 0.018;
        const tall = Math.max(0.2, (1 + b.squash + breath) * (1 - b.melt * 0.62));
        const wide = (1 - b.squash * 0.6 - breath) * (1 + b.melt * 0.2);
        const tremble = urgency > 0 ? Math.sin(now / 14 + i * 2) * urgency * r * 0.045 : 0;
        const ground = y + r * FOOT;

        ctx.fillStyle = `rgba(0, 0, 0, ${theme.dark ? 0.35 : 0.13})`;
        ctx.beginPath();
        ctx.ellipse(x, ground, r * 0.85 * wide * (1 - (hop / r) * 0.35), r * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
        if (lit || i === answer) drawGlow(ctx, LOOKS[i].base, x, y - hop, r * 1.7, lit ? 0.85 : 0.5);

        const mood: Mood = melted
          ? i === answer ? "point" : "melt"
          : lit ? "sing" : b.happy > 0 ? "happy" : urgency > 0.05 ? "worry" : "calm";
        if (now > b.blinkAt + 130) b.blinkAt = now + rand(1500, 5000);

        ctx.save();
        ctx.translate(x + tremble, ground - hop);
        ctx.transform(1, 0, -b.lean, 1, 0, 0); // 발은 바닥에 붙인 채 기운다
        ctx.scale(r * wide, r * tall);
        ctx.translate(0, -FOOT);
        drawJelly(ctx, i, { mood, lit, blink: now > b.blinkAt, time: now / 1000, veil: singing && !lit ? theme.surface : null }); // 노래하는 젤리만 또렷하게
        ctx.restore();
      });

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const p of pops) {
        const t = p.age / POP_SEC;
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        ctx.font = `900 ${p.size * (t < 0.2 ? 0.6 + t * 3 : 1.2 - (t - 0.2) * 0.25)}px ${FONT}`;
        ctx.strokeStyle = theme.outline;
        ctx.lineWidth = 6;
        ctx.strokeText(p.text, p.x, p.y - t * 18);
        ctx.fillStyle = theme.ink;
        ctx.fillText(p.text, p.x, p.y - t * 18);
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = Math.min(Math.max(0, now - last) / 1000, 0.05);
      last = now;
      raf = requestAnimationFrame(frame);
      if (view.r === 0) return;
      for (rest += dt; rest >= STEP; rest -= STEP) tick(STEP);
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.003, dt);
      drops = drops.filter((d) => d.life > 0);
      for (const p of pops) p.age += dt;
      pops = pops.filter((p) => p.age < POP_SEC);
      draw(now);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
      controlRef.current = null;
    };
  }, [count]);

  return (
    <>
      {/* 뛰어오른 젤리와 방울이 잘리지 않게 캔버스는 화면 전체를 덮는다 */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={wrapRef} className="relative min-h-0 flex-1">
        {layout?.spots.map((spot, i) => (
          <button
            key={i}
            // 누르는 순간 반응해야 하므로 onPointerDown 을 쓴다. detail 0 = 키보드 조작
            onPointerDown={(e) => e.button === 0 && onPress(i)}
            onClick={(e) => e.detail === 0 && onPress(i)}
            aria-label={LOOKS[i].name}
            className={`absolute -translate-x-1/2 -translate-y-1/2 touch-none rounded-3xl ${active ? "cursor-pointer" : "cursor-default"}`}
            style={{ left: spot.x, top: spot.y, width: layout.r * 2.3, height: layout.r * 2.2 }}
          />
        ))}
      </div>
    </>
  );
}
