import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import type { Question } from "./math";

export type DojoStageHandle = {
  /** 맞혔다. 기와 tiles 장을 부순다. charged 면 기합이 실린 한 방 */
  smash: (tiles: number, charged: boolean) => void;
  /** 틀렸다. 주먹이 튕겨 나온다 */
  bounce: () => void;
  /** 띠가 바뀌었다 */
  promote: (color: string) => void;
  clear: () => void;
};

type Props = {
  ref?: Ref<DojoStageHandle>;
  question: Question | null;
  /** 지금까지 누른 숫자 */
  input: string;
  /** 틀려서 정답을 보여주는 중 */
  reveal: boolean;
  /** 다음 한 방에 기합이 실린다 */
  charged: boolean;
  beltColor: string;
};

type Half = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; w: number; h: number; side: number; life: number; jag: number[] };
type Chunk = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; size: number; shade: string; rest: boolean };
type Pop = { text: string; age: number; big: boolean };

const FONT = '"Pretendard Variable", Pretendard, sans-serif';
const TILE = { light: "#707b8c", base: "#4d5666", dark: "#333a47", edge: "#262b35" };
const SHADES = [TILE.light, TILE.base, TILE.dark];
const FIRE = ["#f97316", "#facc15", "#ef4444"];
const EDGES = 5; // 맨 위 장 아래로 보이는 기와 수
const RISE_SEC = 0.13;
const HALF_SEC = 0.95;
const POP_SEC = 0.7;
const MAX_CHUNKS = 90;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export default function DojoStage({ ref, question, input, reveal, charged, beltColor }: Props) {
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef({ question, input, reveal, charged, beltColor });
  const controlRef = useRef<DojoStageHandle | null>(null);

  useEffect(() => {
    viewRef.current = { question, input, reveal, charged, beltColor };
  }, [question, input, reveal, charged, beltColor]);

  useImperativeHandle(ref, () => ({
    smash: (tiles, power) => controlRef.current?.smash(tiles, power),
    bounce: () => controlRef.current?.bounce(),
    promote: (color) => controlRef.current?.promote(color),
    clear: () => controlRef.current?.clear(),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = areaRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !area || !root || !ctx) return;

    let size = { w: 0, h: 0, dpr: 1 };
    let box = { top: 0, height: 0 };
    let raf = 0;
    let last = performance.now();
    let theme = syncNeonTheme();
    let punch = 0; // 1 = 내리꽂힘
    let punchDeep = true; // 기와를 뚫었는지, 위에서 튕겼는지
    let rise = 1; // 새 기와가 올라온 정도
    let riseFrom = 0;
    let slow = 0; // 슬로모션이 남은 시간(초)
    let shake = 0;
    let flash = 0;
    let deny = 0;
    let halves: Half[] = [];
    let chunks: Chunk[] = [];
    let pops: Pop[] = [];
    const sparks = createSparks();

    const place = () => {
      const outer = root.getBoundingClientRect();
      const inner = area.getBoundingClientRect();
      box = { top: inner.top - outer.top, height: inner.height };
    };
    const stopFit = fitCanvas(canvas, root, (w, h, dpr) => {
      size = { w, h, dpr };
      place();
    });
    // 숫자판이 결과 화면으로 바뀌면 무대 높이도 달라진다
    const observer = new ResizeObserver(place);
    observer.observe(area);

    /** 기와 더미의 자리와 크기 */
    const layout = () => {
      const w = Math.min(size.w * 0.8, 340);
      const faceH = Math.max(84, Math.min(150, box.height * 0.44));
      const edgeH = Math.max(6, Math.min(15, box.height * 0.045));
      const floor = box.top + box.height - 8;
      const top = floor - 12 - EDGES * edgeH - faceH;
      return { x: size.w / 2, w, faceH, edgeH, floor, top };
    };

    controlRef.current = {
      smash: (tiles, power) => {
        const l = layout();
        const y = l.top + l.faceH / 2;
        const strength = Math.min(1, tiles / 8);
        for (let t = 0; t < Math.min(tiles, 6); t++) {
          const jag = Array.from({ length: 6 }, () => rand(-9, 9));
          const h = t === 0 ? l.faceH : l.edgeH;
          const at = t === 0 ? y : l.top + l.faceH + (t - 0.5) * l.edgeH;
          for (const side of [-1, 1]) {
            halves.push({
              x: l.x + (side * l.w) / 4, y: at, side, jag, w: l.w / 2, h,
              vx: side * rand(180, 330) * (1 + strength * 0.8), vy: rand(-330, -120) * (1 + strength * 0.5),
              angle: 0, spin: side * rand(1.5, 5), life: HALF_SEC,
            });
          }
        }
        for (let i = 0; i < 6 + tiles * 4; i++) {
          chunks.push({
            x: l.x + rand(-0.4, 0.4) * l.w, y: y + rand(-0.3, 0.3) * l.faceH,
            vx: rand(-1, 1) * (260 + strength * 320), vy: rand(-520, -80) * (1 + strength * 0.4),
            angle: rand(0, 6), spin: rand(-12, 12), size: rand(3, 9 + strength * 5), shade: SHADES[i % 3], rest: false,
          });
        }
        chunks = chunks.slice(-MAX_CHUNKS);
        sparks.burst(l.x, y, "#a8a29e", 14 + tiles * 4, 380 + strength * 300, 5, 0.5); // 흙먼지
        sparks.ring(l.x, y, power ? FIRE[0] : "#a8a29e", 500 + strength * 500, 0.35);
        if (power) {
          for (const color of FIRE) sparks.burst(l.x, y, color, 26, 760, 7, 0.8);
          sparks.ring(l.x, y, FIRE[1], 1300, 0.5);
          slow = 0.4;
          flash = 0.55;
        }
        punch = 1;
        punchDeep = true;
        rise = 0;
        riseFrom = Math.min(tiles, EDGES) * l.edgeH + 26;
        shake = 3 + strength * 11 + (power ? 6 : 0);
        pops = [{ text: `${tiles}장!`, age: 0, big: power }];
      },
      bounce: () => {
        const l = layout();
        punch = 1;
        punchDeep = false;
        deny = 1;
        shake = 5;
        sparks.burst(l.x, l.top, "#a8a29e", 8, 260, 4, 0.3);
      },
      promote: (color) => {
        const l = layout();
        const tone = color === "#18181b" ? "#facc15" : color === "#f8fafc" ? "#a8a29e" : color;
        for (let i = 0; i < 3; i++) sparks.ring(l.x, l.top, tone, 520 + i * 330, 0.7);
        sparks.burst(l.x, l.top, tone, 60, 820, 8, 1);
        sparks.burst(l.x, l.top, "#facc15", 30, 620, 6, 1);
      },
      clear: () => {
        halves = [];
        chunks = [];
        pops = [];
        slow = flash = deny = 0;
      },
    };

    /* ── 그리기 ── */
    const drawFist = (now: number) => {
      const { charged: hot, beltColor: belt } = viewRef.current;
      const l = layout();
      const r = Math.max(20, Math.min(38, box.height * 0.11));
      // 기와에서 떨어져 겨누고 있는다. 붙어 있으면 손잡이처럼 보인다
      const hover = Math.max(l.top - r * 2.3, box.top + r * 0.3) + Math.sin(now / 380) * 4;
      const goal = punchDeep ? l.top + l.faceH * 0.5 : l.top - r * 0.5;
      const lift = punchDeep ? 0 : Math.sin(punch * Math.PI) * r * 1.3; // 튕겨 오른다
      const y = hover + (goal - hover) * punch * punch - lift;
      const jitter = hot ? rand(-1.6, 1.6) : 0;

      if (hot) {
        drawGlow(ctx, FIRE[0], l.x, y, r * (2.9 + Math.sin(now / 70) * 0.25), 0.9);
        if (Math.random() < 0.6) sparks.burst(l.x + rand(-r, r), y, FIRE[Math.floor(rand(0, 3))], 1, 130, 6, 0.4);
      }
      ctx.save();
      ctx.translate(l.x + jitter, y);
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#3b2a20";
      // 도복 소매와 띠 색 손목 끈
      ctx.fillStyle = "#f4f4f5";
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 1.05);
      ctx.lineTo(-r * 1.15, -size.h);
      ctx.lineTo(r * 1.15, -size.h);
      ctx.lineTo(r * 0.72, -r * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = belt;
      ctx.beginPath();
      ctx.roundRect(-r * 0.86, -r * 1.35, r * 1.72, r * 0.42, 4);
      ctx.fill();
      ctx.stroke();
      // 주먹
      ctx.fillStyle = "#f2c9a0";
      ctx.beginPath();
      ctx.roundRect(-r, -r * 0.95, r * 2, r * 1.5, r * 0.45);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.roundRect(-r + i * r * 0.5, r * 0.02, r * 0.5, r * 0.72, r * 0.22);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.roundRect(-r * 0.62, -r * 0.28, r * 1.25, r * 0.5, r * 0.25);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const drawStack = () => {
      const { question: q, input: typed, reveal: showing } = viewRef.current;
      const l = layout();
      const ease = 1 - Math.pow(1 - rise, 3);
      const dy = (1 - ease) * riseFrom;
      const dx = Math.sin(deny * 26) * deny * 9;

      // 받침돌
      ctx.fillStyle = theme.dark ? "#57534e" : "#a8a29e";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(l.x + side * l.w * 0.36 - 24, l.floor - 13, 48, 13, 3);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(dx, 0);
      for (let i = EDGES - 1; i >= 0; i--) {
        const y = l.top + l.faceH + i * l.edgeH;
        const inset = (i % 2) * 4 + 3;
        ctx.fillStyle = i % 2 ? TILE.dark : TILE.base;
        ctx.strokeStyle = TILE.edge;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(l.x - l.w / 2 + inset, y - 3, l.w - inset * 2, l.edgeH + 2, 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.globalAlpha = Math.min(1, 0.35 + ease);
      ctx.translate(0, dy);
      const g = ctx.createLinearGradient(0, l.top, 0, l.top + l.faceH);
      g.addColorStop(0, TILE.light);
      g.addColorStop(0.18, TILE.base);
      g.addColorStop(1, TILE.dark);
      ctx.fillStyle = g;
      ctx.strokeStyle = deny > 0 ? "#ef4444" : theme.dark ? "#8b96a8" : TILE.edge;
      ctx.lineWidth = deny > 0 ? 4 : 2;
      ctx.beginPath();
      ctx.roundRect(l.x - l.w / 2, l.top, l.w, l.faceH, 4);
      ctx.fill();
      ctx.stroke();
      // 기와 골
      ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(l.x + side * (l.w / 2 - 13), l.top + 9);
        ctx.lineTo(l.x + side * (l.w / 2 - 13), l.top + l.faceH - 9);
        ctx.stroke();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fffbeb";
      const big = Math.min(l.faceH * 0.44, l.w * 0.17);
      ctx.font = `900 ${big}px ${FONT}`;
      if (!q) {
        ctx.fillText("암산 격파", l.x, l.top + l.faceH / 2 + 2);
      } else {
        ctx.fillText(`${q.a} ${q.op === "-" ? "−" : q.op} ${q.b}`, l.x, l.top + l.faceH * 0.31);
        // 답 칸. 틀리면 정답을 보여준다
        const digits = String(q.answer);
        const cell = l.faceH * 0.34;
        const gap = 6;
        const left = l.x - (digits.length * (cell + gap) - gap) / 2;
        const y = l.top + l.faceH * 0.74;
        ctx.font = `900 ${cell * 0.82}px ${FONT}`;
        for (let i = 0; i < digits.length; i++) {
          const char = showing ? digits[i] : typed[i];
          ctx.fillStyle = showing ? "#b91c1c" : char ? "#fffbeb" : "rgba(0, 0, 0, 0.32)";
          ctx.beginPath();
          ctx.roundRect(left + i * (cell + gap), y - cell / 2, cell, cell, 7);
          ctx.fill();
          if (!char) continue;
          ctx.fillStyle = showing ? "#ffffff" : "#1c1917";
          ctx.fillText(char, left + i * (cell + gap) + cell / 2, y + 1);
        }
      }
      ctx.restore();
    };

    const drawHalves = () => {
      for (const p of halves) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (p.life / HALF_SEC) * 1.6);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.h > 30 ? TILE.base : TILE.dark;
        ctx.strokeStyle = theme.dark ? "#8b96a8" : TILE.edge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const outer = (p.side * p.w) / 2;
        ctx.moveTo(outer, -p.h / 2);
        // 가운데 쪽은 깨진 모양
        p.jag.forEach((j, i) => ctx.lineTo(-outer + j * Math.min(1, p.h / 40 + 0.3), -p.h / 2 + (p.h * i) / (p.jag.length - 1)));
        ctx.lineTo(outer, p.h / 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawChunks = () => {
      for (const c of chunks) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.fillStyle = c.shade;
        ctx.beginPath();
        ctx.moveTo(-c.size, -c.size * 0.4);
        ctx.lineTo(c.size * 0.3, -c.size * 0.8);
        ctx.lineTo(c.size, c.size * 0.3);
        ctx.lineTo(-c.size * 0.4, c.size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    const frame = (now: number) => {
      const real = Math.min(Math.max(0, now - last) / 1000, 0.05);
      last = now;
      raf = requestAnimationFrame(frame);
      if (size.w === 0) return;
      theme = syncNeonTheme();
      const { floor } = layout();

      // 슬로모션은 파편에만 건다. 새 문제는 늦추지 않는다
      const dt = slow > 0 ? real * 0.22 : real;
      slow = Math.max(0, slow - real);
      punch = Math.max(0, punch - real / (punchDeep ? 0.26 : 0.34));
      rise = Math.min(1, rise + real / RISE_SEC);
      deny = Math.max(0, deny - real / 0.45);
      flash = Math.max(0, flash - real * 2.4);
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.002, real);
      sparks.update(dt, 500);
      for (const p of halves) {
        p.life -= dt;
        p.vy += 1500 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
      }
      halves = halves.filter((p) => p.life > 0);
      for (const c of chunks) {
        if (c.rest) {
          c.y = floor - c.size * 0.4; // 무대 높이가 바뀌면 함께 내려온다
          continue;
        }
        c.vy += 1700 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.angle += c.spin * dt;
        if (c.x < 6 || c.x > size.w - 6) c.vx *= -0.5;
        c.x = Math.max(6, Math.min(size.w - 6, c.x));
        if (c.y > floor - c.size * 0.4) {
          c.y = floor - c.size * 0.4;
          c.vy *= -0.32;
          c.vx *= 0.55;
          c.spin *= 0.4;
          if (Math.abs(c.vy) < 70) c.rest = true; // 부순 조각은 바닥에 남는다
        }
      }
      for (const p of pops) p.age += real;
      pops = pops.filter((p) => p.age < POP_SEC);

      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h); // 투명 — 사이트 배경이 그대로 비친다
      ctx.save();
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
      drawChunks();
      drawHalves();
      sparks.draw(ctx);
      drawFist(now);
      drawStack(); // 새 문제가 가장 위에 와서 바로 읽힌다
      const l = layout();
      for (const p of pops) {
        const t = p.age / POP_SEC;
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        ctx.font = `900 ${(p.big ? 44 : 28) * (t < 0.15 ? 0.6 + t * 4 : 1.2 - t * 0.2)}px ${FONT}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = 7;
        ctx.strokeStyle = theme.outline;
        const x = l.x + l.w / 2;
        const y = l.top - 22 - t * 16;
        ctx.strokeText(p.text, x, y);
        ctx.fillStyle = p.big ? FIRE[0] : theme.ink;
        ctx.fillText(p.text, x, y);
      }
      ctx.restore();
      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 237, 213, ${flash})`;
        ctx.fillRect(0, 0, size.w, size.h);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
      observer.disconnect();
      controlRef.current = null;
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={areaRef} className="min-h-0 flex-1" />
    </>
  );
}
