import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import { drawGlow, fitCanvas } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { FORMS } from "./factory";
import { drawHero, drawSprite, sprite } from "./sprites";

export type FactoryStageHandle = {
  /** 산 기계가 튀어 오르며 나타난다 */
  bought: (index: number) => void;
  /** 가운데에 크게 알린다 */
  announce: (text: string) => void;
  /** 동전이 쏟아진다 */
  shower: () => void;
  /** 빛나며 부풀다가 새 모습으로 바뀐다. 먼저 form 을 바꾼 뒤 부른다 */
  evolve: () => void;
};

type Props = {
  ref?: Ref<FactoryStageHandle>;
  counts: number[];
  form: number;
  island: number;
  fever: boolean;
  golden: boolean;
  /** 황금 젤리가 나오는 간격의 배율 */
  pace: number;
  /** 젤리를 눌렀다. 화면에 띄울 금액을 돌려준다 */
  onTap: () => { text: string; crit: boolean };
  /** 황금 젤리를 잡았다. 받은 것을 돌려준다 */
  onGolden: () => string;
};

type Drop = { x: number; y: number; vx: number; vy: number; size: number; life: number; max: number; turn: number; kind: "coin" | "drop0" | "drop1" | "drop2" | "drop3" | "candy" };
type Pop = { x: number; y: number; age: number; text: string; size: number; color: string; sec: number };
type Ring = { x: number; y: number; age: number; color: string; reach: number };

const FONT = '"Pretendard Variable", Pretendard, sans-serif';
const STEP = 1 / 120;
const MAX_DROPS = 150;
const MAX_POPS = 16;
const GOLDEN_SEC = 9; // 황금 젤리가 화면을 가로지르는 시간
const GOLDEN_HIT = 48;
const EVOLVE_SEC = 1.9; // 새 모습이 드러나기까지
const HEADROOM = 88; // 빛과 동전이 잘리지 않게 무대 위로 더 그리는 높이(px). 아래 -top-[5.5rem] 과 같다
const TILT = 0.2; // 바닥 원이 납작해 보이는 비율(렌더링 카메라 각도)
const DROPS = ["drop0", "drop1", "drop2", "drop3"] as const;

/** 케이크 위의 자리(3D 단위). z 가 클수록 앞. unit 은 케이크 대비 크기 */
const SPOTS: Record<number, { x: number; z: number; unit: number }> = {
  1: { x: -1.72, z: 0.75, unit: 0.46 },
  2: { x: -1.62, z: -1.35, unit: 0.52 },
  3: { x: 1.72, z: 0.95, unit: 0.46 },
  5: { x: 1.62, z: -1.35, unit: 0.54 },
};
const SKY = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const PRELOAD = ["golden", "candy", ...DROPS, ...Array.from({ length: 6 }, (_, i) => `coin${i}`)];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export default function FactoryStage({ ref, counts, form, island, fever, golden: rich, pace, onTap, onGolden }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pressRef = useRef<((clientX: number, clientY: number) => void) | null>(null);
  const controlRef = useRef<FactoryStageHandle | null>(null);
  const propsRef = useRef({ counts, form, island, fever, rich, pace, onTap, onGolden });

  useEffect(() => {
    propsRef.current = { counts, form, island, fever, rich, pace, onTap, onGolden };
  });

  useImperativeHandle(ref, () => ({
    bought: (index) => controlRef.current?.bought(index),
    announce: (text) => controlRef.current?.announce(text),
    shower: () => controlRef.current?.shower(),
    evolve: () => controlRef.current?.evolve(),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !root || !ctx) return;
    PRELOAD.forEach(sprite);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let rest = 0;
    let time = 0;
    let shake = 0;
    let blinkAt = 2;
    let happyUntil = 0;
    let wave = 0.4; // 물결의 세기. 누르면 커졌다가 잦아든다
    let flash = 0;
    let shownForm = propsRef.current.form;
    let evolving: number | null = null; // 진화를 시작한 뒤 흐른 시간(초)
    let goldenIn = rand(25, 45); // 다음 황금 젤리까지 남은 시간(초)
    let golden: { age: number; dir: 1 | -1; lane: number } | null = null;
    let drops: Drop[] = [];
    let pops: Pop[] = [];
    let rings: Ring[] = [];
    const body = { squash: -0.3, squashV: 0, lean: 0, leanV: 0 };
    const jump = propsRef.current.counts.map(() => 0); // 방금 산 기계가 튀는 정도(1 → 0)

    const stopFit = fitCanvas(canvas, root, (w, h, d) => {
      width = w;
      height = h;
      dpr = d;
    });

    /** 케이크 크기(1단위 px)와 윗면 가운데 */
    const cake = () => {
      const unit = Math.min(width / 5.75, (height - HEADROOM) * 0.2);
      return { unit, x: width / 2, y: height - unit * 1.42 };
    };
    const hero = () => {
      const c = cake();
      return { x: c.x, y: c.y + c.unit * 0.06, unit: Math.min(c.unit * 1.42, (c.y - HEADROOM - 8) / 2.45) };
    };
    const goldenSpot = () => {
      if (!golden) return null;
      const p = golden.age / GOLDEN_SEC;
      const across = golden.dir === 1 ? p : 1 - p;
      return { x: -40 + across * (width + 80), y: HEADROOM + (height - HEADROOM) * (golden.lane + Math.sin(golden.age * 2.6) * 0.08) };
    };

    const throwDrops = (x: number, y: number, amount: number, power: number, kinds: readonly Drop["kind"][]) => {
      for (let i = 0; i < amount && drops.length < MAX_DROPS; i++) {
        const angle = rand(-Math.PI, 0);
        const speed = power * rand(0.4, 1);
        const max = rand(0.7, 1.2);
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        drops.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - power * 0.3,
          size: kind === "coin" ? rand(8, 12) : kind === "candy" ? rand(11, 14) : rand(3, 7),
          life: max, max, turn: rand(0, 6), kind,
        });
      }
    };
    const pop = (text: string, x: number, y: number, size: number, color: string, sec = 0.8) => {
      if (pops.length >= MAX_POPS) pops.shift();
      pops.push({ text, x, y, size, color, sec, age: 0 });
    };

    pressRef.current = (clientX, clientY) => {
      const outer = canvas.getBoundingClientRect();
      const x = clientX - outer.left;
      const y = clientY - outer.top;
      const spot = goldenSpot();
      if (spot && Math.hypot(spot.x - x, spot.y - y) < GOLDEN_HIT) {
        golden = null;
        goldenIn = rand(70, 150) * propsRef.current.pace;
        shake = 10;
        happyUntil = time + 1.5;
        throwDrops(spot.x, spot.y, 36, 440, ["coin"]);
        throwDrops(spot.x, spot.y, 8, 380, ["candy"]);
        rings.push({ x: spot.x, y: spot.y, age: 0, color: "#fbbf24", reach: 170 });
        pop(propsRef.current.onGolden(), width / 2, HEADROOM + 80, 27, "#d97706", 1.8);
        return;
      }
      const { text, crit } = propsRef.current.onTap();
      const wild = propsRef.current.fever;
      const h = hero();
      body.squash = Math.max(-0.36, body.squash - (crit ? 0.26 : 0.17));
      body.squashV = -2.2;
      body.leanV += Math.max(-1, Math.min(1, (h.x - x) / (h.unit * 1.8))) * 4.5; // 누른 반대쪽으로 밀린다
      wave = Math.min(1.5, wave + 0.35);
      throwDrops(x, y, crit ? 12 : wild ? 3 : 1, crit ? 460 : 320, ["coin"]);
      throwDrops(x, y, wild ? 6 : 3, 270, wild ? DROPS : [DROPS[0], DROPS[2]]);
      rings.push({ x, y, age: 0, color: crit ? "#fbbf24" : "#fb7185", reach: crit ? 120 : 46 });
      if (wild || crit) shake = Math.max(shake, crit ? 7 : 3);
      pop(crit ? `대박! ${text}` : text, x + rand(-14, 14), y - 18, crit ? 31 : wild ? 25 : 20, crit ? "#d97706" : wild ? "#c026d3" : "#db2777");
    };

    controlRef.current = {
      bought: (index) => {
        jump[index] = 1;
        happyUntil = time + 0.7;
        wave = Math.min(1.5, wave + 0.3);
      },
      announce: (text) => {
        pop(text, width / 2, HEADROOM + 95, 24, "#7c3aed", 1.5);
        shake = Math.max(shake, 5);
        const h = hero();
        throwDrops(h.x, h.y - h.unit, 24, 460, DROPS);
      },
      evolve: () => {
        evolving = 0;
      },
      shower: () => {
        happyUntil = time + 2.5;
        wave = 1.5;
        shake = 6;
        for (let i = 0; i < 80 && drops.length < MAX_DROPS; i++) {
          drops.push({ x: rand(0, width), y: rand(-height * 0.9, -10), vx: rand(-30, 30), vy: rand(0, 120), size: rand(9, 14), life: 2.4, max: 2.4, turn: rand(0, 6), kind: "coin" });
        }
      },
    };

    const tick = (dt: number) => {
      body.squashV += (-420 * body.squash - 8 * body.squashV) * dt;
      body.squash = Math.max(-0.42, Math.min(0.32, body.squash + body.squashV * dt));
      body.leanV += (-240 * body.lean - 6 * body.leanV) * dt;
      body.lean = Math.max(-0.4, Math.min(0.4, body.lean + body.leanV * dt));
      const ground = cake().y + 14;
      for (const d of drops) {
        d.life -= dt;
        d.vy += 1100 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.turn += dt * 9;
        if (d.kind !== "coin" && d.kind !== "candy") continue;
        if (d.y > ground && d.vy > 0) {
          d.y = ground;
          d.vy *= -0.4;
        }
      }
    };

    /** 막 산 기계는 크게 튀었다가 돌아온다 */
    const bounce = (index: number) => 1 + Math.sin((1 - jump[index]) * Math.PI * 3) * jump[index] * 0.35;

    const drawShadow = (x: number, y: number, r: number) => {
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      fade.addColorStop(0, "rgb(70 20 60 / 0.34)");
      fade.addColorStop(0.6, "rgb(70 20 60 / 0.18)");
      fade.addColorStop(1, "rgb(70 20 60 / 0)");
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.26);
      ctx.fillStyle = fade;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    };

    /** 주인공 뒤에서 도는 빛줄기 */
    const drawRays = (x: number, y: number, radius: number, colors: readonly string[], alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 0.4);
      ctx.globalAlpha = alpha;
      const count = 14;
      for (let i = 0; i < count; i++) {
        const color = colors[i % colors.length];
        const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        fade.addColorStop(0, color);
        fade.addColorStop(1, `${color}00`);
        ctx.fillStyle = fade;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, (i / count) * Math.PI * 2, ((i + 0.5) / count) * Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const draw = () => {
      const { counts: owned, fever: wild, rich: lucky, form: next, island: theme } = propsRef.current;
      const c = cake();
      const h = hero();
      const spotOf = (x: number, z: number) => ({ x: c.x + x * c.unit, y: c.y + z * TILT * c.unit });
      const grow = (index: number) => Math.min(1.22, 1 + Math.log10(Math.max(1, owned[index])) * 0.09);
      const charge = evolving === null ? 0 : evolving / EVOLVE_SEC;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(rand(-shake, shake), rand(-shake, shake));

      const chest = h.y - h.unit * 0.8;
      if (charge > 0) drawRays(h.x, chest, width * 0.75, ["#fde047", "#f9a8d4"], charge);
      else if (wild) drawRays(h.x, chest, width * 0.7, ["#f472b6", "#fbbf24", "#4ade80", "#38bdf8", "#a78bfa"], 0.5);
      else if (lucky) drawRays(h.x, chest, width * 0.7, ["#fbbf24", "#fde68a"], 0.65);
      drawGlow(ctx, lucky ? "#fbbf24" : "#f9a8d4", h.x, chest, h.unit * 1.9, lucky || wild ? 0.7 : 0.35);

      // 하늘: 주인공 뒤를 천천히 도는 우주 기계들. 멀리 있는 것부터 그린다
      const sky = SKY.filter((i) => owned[i] > 0);
      sky
        .map((index, i) => ({ index, angle: time * 0.16 + (i / sky.length) * Math.PI * 2 }))
        .sort((a, b) => Math.sin(a.angle) - Math.sin(b.angle))
        .forEach(({ index, angle }) => {
          const near = Math.sin(angle);
          const unit = c.unit * (0.3 + near * 0.05) * grow(index) * bounce(index);
          const x = h.x + Math.cos(angle) * width * 0.39;
          const y = h.y - h.unit * 1.25 + near * (height - HEADROOM) * 0.09 + Math.sin(time * 1.5 + index) * 3;
          ctx.globalAlpha = 0.86 + near * 0.14;
          drawSprite(ctx, `m${index}`, x, y + unit, unit);
          ctx.globalAlpha = 1;
        });

      drawSprite(ctx, `island${theme}`, c.x, c.y, c.unit);

      // 케이크 위. 뒤에 있는 것부터 그린다
      const things: { z: number; paint: () => void }[] = [];
      for (const [key, spot] of Object.entries(SPOTS)) {
        const index = Number(key);
        if (owned[index] < 1) continue;
        things.push({ z: spot.z, paint: () => {
          const p = spotOf(spot.x, spot.z);
          const unit = c.unit * spot.unit * grow(index);
          drawShadow(p.x, p.y, unit * 1.5);
          // 일하는 박자에 맞춰 살짝 들썩인다
          const beat = 1 + Math.sin(time * 6 + index) * 0.018 * (wild ? 2.5 : 1);
          drawSprite(ctx, `m${index}`, p.x, p.y, unit * beat * bounce(index));
        } });
      }
      if (owned[4] > 0) {
        const angle = time * 0.55;
        const z = Math.sin(angle) * 1.95;
        things.push({ z, paint: () => {
          const p = spotOf(Math.cos(angle) * 2.05, z);
          const unit = c.unit * 0.36 * grow(4) * bounce(4);
          drawShadow(p.x, p.y, unit * 1.5);
          drawSprite(ctx, "m4", p.x, p.y + Math.sin(time * 24) * 0.6, unit, z > 0); // 앞쪽에서는 왼쪽으로 달린다
        } });
      }
      const kids = Math.min(7, owned[0]);
      for (let i = 0; i < kids; i++) {
        // 가운데부터 양옆으로 케이크 앞줄에 늘어선다
        const slot = (i % 2 ? 1 : -1) * Math.ceil(i / 2);
        const z = Math.cos(slot * 0.33) * 2.1;
        const beat = time * (wild ? 9 : 5) + i * 1.7;
        const hop = Math.max(0, Math.sin(beat));
        things.push({ z, paint: () => {
          const p = spotOf(Math.sin(slot * 0.33) * 2.1, z);
          const unit = c.unit * 0.24;
          drawShadow(p.x, p.y, unit * (1.5 - hop * 0.4));
          drawSprite(ctx, i ? `kid${((i - 1) % 5) + 1}` : "m0", p.x, p.y - hop * c.unit * 0.2 - jump[0] * 12, unit * bounce(0));
        } });
      }
      things.push({ z: 0.3, paint: () => {
        const mood = wild ? "dizzy" : time < happyUntil || body.squash < -0.09 ? "happy" : "calm";
        // 뒤로 갈수록 빠르게 예전 모습과 새 모습을 오간다
        const shape = evolving !== null && Math.sin(charge ** 2 * 70) > 0 ? next : shownForm;
        drawShadow(h.x, h.y, h.unit * (1.45 - body.squash * 0.5));
        drawHero(ctx, shape, h.x + rand(-3, 3) * charge, h.y, h.unit * (1 + charge * 0.06), {
          squash: body.squash + Math.sin(time * 2.4) * 0.016, lean: body.lean, wave, time, mood,
          blink: time > blinkAt, shine: charge > 0.12,
        });
      } });
      things.sort((a, b) => a.z - b.z).forEach((thing) => thing.paint());

      for (const r of rings) {
        const t = r.age / 0.4;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 5 * (1 - t);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.reach * (1 - (1 - t) ** 2), 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const d of drops) {
        ctx.globalAlpha = Math.min(1, (d.life / d.max) * 2.5);
        drawSprite(ctx, d.kind === "coin" ? `coin${Math.floor(d.turn * 2) % 6}` : d.kind, d.x, d.y, d.size);
      }
      ctx.globalAlpha = 1;

      const spot = goldenSpot();
      if (spot) {
        drawRays(spot.x, spot.y, 70, ["#fbbf24", "#fef3c7"], 0.8);
        ctx.save();
        ctx.translate(spot.x, spot.y);
        ctx.rotate(Math.sin(time * 5) * 0.12);
        drawSprite(ctx, "golden", 0, 26 + Math.sin(time * 9) * 3, 31);
        ctx.restore();
      }
      if (flash > 0) drawGlow(ctx, "#fef08a", h.x, chest, width * (1.1 - flash * 0.4), flash);

      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      for (const p of pops) {
        const t = p.age / p.sec;
        const scale = t < 0.12 ? 0.5 + (t / 0.12) * 0.65 : Math.max(1, 1.15 - (t - 0.12));
        const size = p.size * scale;
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.4);
        ctx.font = `900 ${size}px ${FONT}`;
        // 끝에서 잘리지 않게 안쪽으로 당긴다
        const half = Math.min(width / 2, ctx.measureText(p.text).width / 2 + 6);
        const px = Math.min(width - half, Math.max(half, p.x));
        const py = Math.max(HEADROOM + size + 4, p.y - (1 - (1 - t) ** 2) * 56);
        ctx.lineWidth = size * 0.26;
        ctx.strokeStyle = p.color;
        ctx.strokeText(p.text, px, py, width - 12);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(p.text, px, py, width - 12);
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      time += dt;
      for (rest += dt; rest >= STEP; rest -= STEP) tick(STEP);
      const { counts: owned, rich: lucky } = propsRef.current;
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.002, dt);
      wave = Math.max(0.12, wave * Math.pow(0.18, dt));
      flash = Math.max(0, flash - dt * 1.6);
      if (time > blinkAt + 0.13) blinkAt = time + rand(1.5, 5);
      jump.forEach((v, i) => (jump[i] = Math.max(0, v - dt * 1.8)));
      drops = drops.filter((d) => d.life > 0);
      for (const p of pops) p.age += dt;
      pops = pops.filter((p) => p.age < p.sec);
      for (const r of rings) r.age += dt;
      rings = rings.filter((r) => r.age < 0.4);

      if (evolving !== null) {
        evolving += dt;
        shake = Math.max(shake, (evolving / EVOLVE_SEC) * 3);
        if (evolving >= EVOLVE_SEC) {
          evolving = null;
          shownForm = propsRef.current.form;
          flash = 1;
          shake = 16;
          wave = 1.5;
          happyUntil = time + 2.5;
          body.squash = 0.3;
          body.squashV = 5;
          const h = hero();
          throwDrops(h.x, h.y - h.unit, 60, 640, DROPS);
          throwDrops(h.x, h.y - h.unit, 26, 540, ["coin", "candy"]);
          rings.push({ x: h.x, y: h.y - h.unit, age: 0, color: "#fbbf24", reach: width * 0.6 });
          vibrate([60, 40, 160]);
        }
      } else {
        shownForm = propsRef.current.form; // 처음부터 하거나 다른 탭에서 진화한 경우
      }

      if (golden) {
        golden.age += dt;
        if (golden.age > GOLDEN_SEC) {
          golden = null;
          goldenIn = rand(60, 120) * propsRef.current.pace;
        }
      } else if (owned[0] > 0 && !lucky) {
        goldenIn -= dt;
        if (goldenIn <= 0) golden = { age: 0, dir: Math.random() < 0.5 ? 1 : -1, lane: rand(0.3, 0.5) };
      }
      sprite(`hero${Math.min(FORMS.length - 1, propsRef.current.form + 1)}`); // 진화하는 순간 바로 보이게 미리 받는다
      // 그림이 오기 전에 그림자만 보이지 않게 기다린다
      if (width > 0 && sprite(`island${propsRef.current.island}`) && sprite(`hero${shownForm}`)) draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      pressRef.current = null;
      controlRef.current = null;
      stopFit();
      cancelAnimationFrame(raf);
    };
  }, []);

  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    pressRef.current?.(event.clientX, event.clientY);
  };

  return (
    <button
      onPointerDown={press}
      onKeyDown={(event) => {
        if (event.repeat || (event.key !== " " && event.key !== "Enter")) return;
        event.preventDefault();
        const area = event.currentTarget.getBoundingClientRect();
        pressRef.current?.(area.left + area.width / 2, area.top + area.height * 0.55);
      }}
      onContextMenu={(event) => event.preventDefault()}
      aria-label="젤리 누르기"
      className="relative block h-full w-full touch-manipulation select-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500"
    >
      <span className="pointer-events-none absolute inset-x-0 -top-[5.5rem] bottom-0 block">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </span>
    </button>
  );
}
